import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type {
  AuditEntry, Channel, Contact, CrmTask, GuardAction, GuardCheck, Rooftop, RuleId, Thread, Unit,
} from "./types";
import { DEFAULT_POLICY, FORMER_PRICE, PRICE_SUFFIX, QUIET_HOURS, RETENTION_YEARS, STOP_FOOTER } from "./policy";
import { formerPrice, totalPrice } from "./pricing";
import { isFederalHoliday } from "./holidays";
import { addYears, daysBetween } from "./time";
import { channelEligibility } from "./matchEngine";
import { contactLabel, money, ymm } from "./format";

// Compliance Guard (PRD §8, §12.3). Every outbound message passes through `check`.
// Pure: no I/O. Side effects (CRM task, suppression, priced-VIN memory) come back in `effects`.
//
// Order: L3 suppression → L1/L2 consent → L4 quiet hours (queue) → L5 frequency → L8 live VIN →
// L9 payment terms → free-number scan → L6/L7 price token → L10 disclosure → STOP footer → audit.

// ---------- Drafts ----------

export type DraftKind = "outreach" | "reply" | "opt_out_confirmation";

/** A message is built from parts. Only template parts are written by us; LLM parts are untrusted. */
export interface DraftPart {
  text: string;
  source: "template" | "llm";
}

export interface Draft {
  kind: DraftKind;
  vin?: string; // the vehicle this message is about
  parts: DraftPart[];
  media?: { vin: string; label?: string }[];
}

export const tpl = (text: string): DraftPart => ({ text, source: "template" });
export const llm = (text: string): DraftPart => ({ text, source: "llm" });
export const priceToken = (vin: string) => `{{TOTAL_PRICE:${vin}}}`;
/** Optional ", down from $X" clause. The Guard resolves it only for a bona fide former price (L14). */
export const wasClauseToken = (vin: string) => `{{WAS_CLAUSE:${vin}}}`;
const WAS_RE = /\{\{WAS_CLAUSE:([A-HJ-NPR-Z0-9]{17})\}\}/g;
const TOKEN_RE = /\{\{TOTAL_PRICE:([A-HJ-NPR-Z0-9]{17})\}\}/g;

export interface GuardContext {
  contact: Contact;
  rooftop: Rooftop;
  channel: Channel;
  now: Date;
  thread?: Pick<Thread, "id" | "messages" | "pricedVins">;
  /** Re-read at check time (L8). Returns the live record for a VIN. */
  inventoryFeed: (vin: string) => Unit | undefined;
  /** Inventory feed version label shown in the audit log, e.g. "Inventory feed v. 10:42 AM". */
  feedVersion?: string;
  /** Next-best matched units for this contact, best first (used for the sold-VIN pivot). */
  alternates?: string[];
  /** Person keys suppressed anywhere in the rooftop group (L3 group-wide). */
  groupSuppressed?: Set<string>;
  /** Opt-out confirmation already sent in this thread (one only). */
  optOutConfirmed?: boolean;
  idSeed?: string;
}

export interface GuardEffects {
  crmTask?: Omit<CrmTask, "id" | "createdAt" | "done">;
  pricedVin?: string;
  suppressSales?: boolean;
}

export interface GuardResult {
  allowed: boolean;
  action: GuardAction;
  channel: Channel;
  checks: GuardCheck[];
  finalText?: string;
  scheduledFor?: Date;
  /** For rewrites: the unit the message now features (sold pivot) or "fni" handoff. */
  rewrite?: { reason: "vin_unavailable" | "payment_terms"; toVin?: string; blockedText: string };
  effects: GuardEffects;
  log: AuditEntry;
}

// ---------- Rule helpers (exported for tests and the UI) ----------

/** Stable identity of a person across rooftops of a group. NOTE: production would use a phone hash. */
export function personKey(c: Pick<Contact, "firstName" | "lastNameInitial" | "phoneMasked">): string {
  return `${c.firstName}|${c.lastNameInitial}|${c.phoneMasked}`;
}

const OPT_OUT_RE = /^\s*(stop|quit|end|revoke|opt[\s-]?out|cancel|unsubscribe)\b/i;

/**
 * L3 (FCC revoke-all, effective Nov 25 2026): keyword as the whole message or at its start,
 * case-insensitive. NOTE: start-of-message matching can over-trigger ("End of month works");
 * over-suppressing is the safe failure mode for consent, so we accept it.
 */
export function detectOptOut(text: string): string | null {
  const m = OPT_OUT_RE.exec(text);
  return m ? m[1]!.toUpperCase().replace(/[\s-]+/, " ") : null;
}

// L9: payment / finance triggering terms (CA CARS Act; TILA/Reg Z).
const PAYMENT_RE =
  /\$\s?\d[\d,]*(?:\.\d+)?\s*(?:\/\s?mo\b|\/\s?month|per\s+month|a\s+month)|\bper\s+month\b|\bmonthly\b|\bAPR\b|\bdown\s+payment\b|\bfinancing\s+at\b|\bapproved\b|\bguaranteed\b/i;
export function findPaymentTerms(text: string): string | null {
  const m = PAYMENT_RE.exec(text.replace(TOKEN_RE, ""));
  return m ? m[0] : null;
}

// Magnitude and money words that signal a spelled-out amount. NOTE: small number words ("one",
// "two") are allowed so phrases like "the one you looked at" or "one-owner" pass.
const NUMBER_WORDS = /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|grand|bucks)\b/i;
/** Free-number scan: LLM spans may not contain `$`, digits or number words outside price tokens. */
export function findFreeNumber(part: DraftPart): string | null {
  const t = part.text.replace(TOKEN_RE, "");
  if (part.source === "llm") {
    const m = /\$|\d/.exec(t) ?? NUMBER_WORDS.exec(t);
    return m ? m[0] : null;
  }
  // Templates may contain times and counts, but never a raw dollar amount.
  const m = /\$/.exec(t);
  return m ? m[0] : null;
}

const PII_RE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/** L3: suppress a contact for all marketing, everywhere in the group. Returns a new record. */
export function applyOptOut(contact: Contact, keyword: string, now: Date): Contact {
  return { ...contact, suppression: { status: "opted_out", at: now.toISOString(), keyword } };
}

export function localParts(now: Date, tz: string) {
  return {
    ymd: formatInTimeZone(now, tz, "yyyy-MM-dd"),
    hour: Number(formatInTimeZone(now, tz, "H")),
    dow: Number(formatInTimeZone(now, tz, "i")) % 7, // ISO 1=Mon..7=Sun → 0=Sun
  };
}

function allowedDay(ymd: string): boolean {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w !== 0 && !isFederalHoliday(ymd);
}

/** L4: Mon–Sat 09:00–20:00 contact-local, not on federal holidays. */
export function isQuietTime(now: Date, tz: string): { quiet: boolean; why?: string } {
  const p = localParts(now, tz);
  if (p.dow === 0) return { quiet: true, why: "Sunday" };
  if (isFederalHoliday(p.ymd)) return { quiet: true, why: "US federal holiday" };
  if (p.hour < QUIET_HOURS.startHour || p.hour >= QUIET_HOURS.endHour)
    return { quiet: true, why: `${formatInTimeZone(now, tz, "h:mm a")} shopper time` };
  return { quiet: false };
}

/** Next 9:00 AM contact-local on an allowed day (today if it is still before 9:00 on an allowed day). */
export function nextAllowedSend(now: Date, tz: string): Date {
  const p = localParts(now, tz);
  let [y, m, d] = p.ymd.split("-").map(Number) as [number, number, number];
  const startToday = p.hour < QUIET_HOURS.startHour && allowedDay(p.ymd);
  if (!startToday) [y, m, d] = step(y, m, d);
  for (let i = 0; i < 14; i++) {
    const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (allowedDay(s)) return fromZonedTime(`${s}T${String(QUIET_HOURS.startHour).padStart(2, "0")}:00:00`, tz);
    [y, m, d] = step(y, m, d);
  }
  throw new Error("No allowed send day within 14 days");
}
function step(y: number, m: number, d: number): [number, number, number] {
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}

function possessive(name: string) {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}
export function disclosureLine(rooftop: Pick<Rooftop, "name">) {
  return `This is ${possessive(rooftop.name)} automated assistant.`;
}

export const FNI_HANDOFF_TEXT =
  "Happy to help with payment options. A finance specialist will reach out with exact figures and all the terms.";
export const OPT_OUT_CONFIRMATION_TEXT = (rooftop: Pick<Rooftop, "name">) =>
  `You're unsubscribed from ${rooftop.name} marketing messages. No more marketing texts will be sent.`;

function statusAge(unit: Unit, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(unit.statusChangedAt)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${daysBetween(unit.statusChangedAt, now)} days ago`;
}

const STATUS_WORD: Record<Unit["status"], string> = { available: "available", sold: "sold", pending: "pending", in_transit: "in transit" };

// ---------- The Guard ----------

let counter = 0;
const newId = (seed?: string) => `g-${seed ?? ""}${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function check(draft: Draft, ctx: GuardContext): GuardResult {
  return run(draft, ctx, 0);
}

function run(draft: Draft, ctx: GuardContext, depth: number): GuardResult {
  const { contact, rooftop, now } = ctx;
  const checks: GuardCheck[] = [];
  const effects: GuardEffects = {};
  let channel: Channel = ctx.channel;
  let action: GuardAction = "send";
  let scheduledFor: Date | undefined;
  const pass = (rule: RuleId, detail: string) => checks.push({ rule, pass: true, detail });
  const fail = (rule: RuleId, detail: string) => checks.push({ rule, pass: false, detail });
  const unit = draft.vin ? ctx.inventoryFeed(draft.vin) : undefined;
  const isConfirmation = draft.kind === "opt_out_confirmation";

  const done = (a: GuardAction, finalText?: string, extra?: Partial<GuardResult>): GuardResult => {
    const failedRules = checks.filter((c) => !c.pass).map((c) => c.rule);
    const priced = finalText && unit ? (finalText.includes(money(totalPrice(unit, rooftop))) ? totalPrice(unit, rooftop) : null) : null;
    const sentAt = scheduledFor ?? now;
    const log: AuditEntry = {
      id: newId(ctx.idSeed),
      at: now.toISOString(),
      contactId: contact.id,
      contactMasked: `${contactLabel(contact)} · ${channel === "sms" ? contact.phoneMasked : contact.emailMasked}`,
      rooftopId: rooftop.id,
      vin: draft.vin ?? "",
      channel,
      result: a === "send" ? "sent" : a === "block" ? "blocked" : a === "queue" ? "queued" : "rewritten",
      failedRules,
      checks,
      priceShown: priced,
      priceSource: priced !== null ? ctx.feedVersion ?? `Inventory feed v. ${formatInTimeZone(now, rooftop.timezone, "h:mm a")}` : null,
      finalText: a === "block" ? null : finalText ?? null,
      scheduledFor: scheduledFor?.toISOString(),
      retainUntil: addYears(sentAt, RETENTION_YEARS).toISOString(),
    };
    return { allowed: a !== "block", action: a, channel, checks, finalText: a === "block" ? undefined : finalText, scheduledFor, effects, log, ...extra };
  };

  // ---- L3: suppression (global, group-wide) ----
  const groupHit = ctx.groupSuppressed?.has(personKey(contact)) ?? false;
  if (contact.suppression.status === "opted_out" || groupHit) {
    if (isConfirmation && !ctx.optOutConfirmed) {
      pass("L3", `Opted out${contact.suppression.keyword ? ` via "${contact.suppression.keyword}"` : ""}; sending the one confirmation message`);
      const text = draft.parts.map((p) => p.text).join(" ");
      return done("send", text);
    }
    fail("L3", isConfirmation ? "Confirmation already sent; no further messages" : `Opted out${contact.suppression.at ? ` on ${formatInTimeZone(new Date(contact.suppression.at), contact.timezone, "MMM d")}` : ""}: suppressed across all ${rooftop.name} rooftops`);
    return done("block");
  }
  if (contact.suppression.salesSuppressed) {
    fail("L3", "Contact asked not to get sales messages (bought elsewhere / wrong person)");
    return done("block");
  }
  pass("L3", "Not opted out anywhere in the group");

  // ---- L1 / L2: consent ----
  if (contact.consent.type === "service_only") {
    fail("L2", "Service-only consent: no sales outreach on any channel");
    return done("block");
  }
  pass("L2", "Consent covers sales messages");
  const elig = channelEligibility(contact);
  if (channel === "sms" && !elig.sms) {
    if (elig.email) {
      channel = "email";
      pass("L1", `No complete written consent for texts: sending by email instead`);
    } else {
      fail("L1", elig.reason ?? "No prior express written consent for marketing texts");
      return done("block");
    }
  } else if (channel === "email" && !elig.email) {
    fail("L1", elig.reason ?? "Email unsubscribed");
    return done("block");
  } else {
    pass("L1", channel === "sms"
      ? `Written consent on file: ${contact.consent.source}, ${formatInTimeZone(new Date(contact.consent.timestamp!), contact.timezone, "MMM d, yyyy")}`
      : "Email allowed (not unsubscribed)");
  }

  // ---- L4: quiet hours (queue, not block) ----
  const q = isQuietTime(now, contact.timezone);
  if (q.quiet) {
    scheduledFor = nextAllowedSend(now, contact.timezone);
    action = "queue";
    fail("L4", `Quiet hours (${q.why}). Scheduled for ${formatInTimeZone(scheduledFor, contact.timezone, "EEE h:mm a")} shopper time`);
  } else {
    pass("L4", `${formatInTimeZone(now, contact.timezone, "EEE h:mm a")} shopper time is inside 9 AM–8 PM, Mon–Sat`);
  }

  // ---- L5: frequency (new outreach only; replies inside a live thread are not new outreach) ----
  if (draft.kind === "outreach") {
    const since = contact.lastMarketingAt ? daysBetween(contact.lastMarketingAt, now) : null;
    if (since !== null && since < DEFAULT_POLICY.contactCooldownDays) {
      fail("L5", `Last marketing message ${since} days ago; max 1 per ${DEFAULT_POLICY.contactCooldownDays} days`);
      return done("block");
    }
    pass("L5", since === null ? "No marketing message on record" : `Last marketing message ${since} days ago`);
  } else {
    pass("L5", "Reply inside an active conversation, not new outreach");
  }

  // ---- L8: live VIN status, re-read from the feed now ----
  if (draft.vin) {
    if (!unit) {
      fail("L8", "VIN not found in the live inventory feed");
      return done("block");
    }
    if (unit.status !== "available") {
      fail("L8", `VIN ${STATUS_WORD[unit.status]} ${statusAge(unit, now)}`);
      const blockedText = draft.parts.map((p) => p.text).join(" ");
      if (unit.status === "sold" && depth === 0) {
        const alt = (ctx.alternates ?? []).map((v) => ctx.inventoryFeed(v)).find((u) => u?.status === "available");
        if (alt) {
          const pivot: Draft = {
            kind: "reply",
            vin: alt.vin,
            parts: [tpl(`Quick update: the ${ymm(unit, false)} just sold. A close match is available: the ${ymm(alt)} at ${priceToken(alt.vin)}. Want me to hold a test drive for you?`)],
          };
          const re = run(pivot, ctx, depth + 1);
          if (!re.allowed) return re;
          const merged = [checks[checks.length - 1]!, ...re.checks];
          return {
            ...re,
            action: re.action === "queue" ? "queue" : "rewrite",
            checks: merged,
            rewrite: { reason: "vin_unavailable", toVin: alt.vin, blockedText },
            log: { ...re.log, result: re.action === "queue" ? "queued" : "rewritten", failedRules: ["L8", ...re.log.failedRules], checks: merged },
          };
        }
      }
      return done("block");
    }
    pass("L8", `Live feed: available (checked ${formatInTimeZone(now, rooftop.timezone, "h:mm:ss a")})`);
  }

  // ---- L11: honest media ----
  if (draft.media?.length) {
    const foreign = draft.media.find((m) => m.vin !== draft.vin);
    if (foreign) {
      fail("L11", "Media belongs to a different VIN");
      return done("block");
    }
    if (unit?.status === "in_transit" && draft.media.some((m) => m.label !== "Placeholder image")) {
      fail("L11", "In-transit unit must label media as placeholder");
      return done("block");
    }
    pass("L11", "Media is of this exact VIN");
  }

  // ---- L9: payment / finance terms ----
  const allText = draft.parts.map((p) => p.text).join(" ");
  const pay = findPaymentTerms(allText);
  if (pay) {
    fail("L9", `Payment/finance term "${pay}" cannot come from automation`);
    if (depth === 0 && !isConfirmation) {
      const handoff: Draft = { kind: "reply", vin: draft.vin, parts: [tpl(FNI_HANDOFF_TEXT)] };
      const re = run(handoff, ctx, depth + 1);
      if (!re.allowed) return re;
      const merged = [checks[checks.length - 1]!, ...re.checks];
      return {
        ...re,
        action: re.action === "queue" ? "queue" : "rewrite",
        checks: merged,
        rewrite: { reason: "payment_terms", blockedText: allText },
        effects: {
          ...re.effects,
          crmTask: {
            leadId: contact.id,
            kind: "fni_handoff",
            title: `F&I: payment question from ${contactLabel(contact)}`,
            note: `Shopper asked about payments${unit ? ` on the ${ymm(unit)} (${unit.vin})` : ""}. Automation did not quote terms. Call back with exact figures and full disclosures.`,
            vin: draft.vin,
            dueAt: (scheduledFor ?? now).toISOString(),
            assignee: "F&I desk",
            source: "baton",
          },
        },
        log: { ...re.log, result: re.action === "queue" ? "queued" : "rewritten", failedRules: ["L9", ...re.log.failedRules], checks: merged },
      };
    }
    return done("block");
  }
  pass("L9", "No payment, APR or approval language");

  // ---- Free-number scan ----
  for (const p of draft.parts) {
    const hit = findFreeNumber(p);
    if (hit) {
      fail("NUM", p.source === "llm" ? `AI-written text contains "${hit}"; numbers may only come from price tokens` : "Raw dollar amount outside a price token");
      return done("block");
    }
  }
  pass("NUM", "No free-typed numbers in AI-written text");

  // ---- L6 / L7: total price via token; first message about a VIN must carry it ----
  let text = draft.parts.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
  if (unit && !isConfirmation) {
    const firstAboutVin = !(ctx.thread?.pricedVins ?? []).includes(unit.vin);
    const hasToken = text.includes(priceToken(unit.vin));
    if (firstAboutVin && !hasToken) {
      text += ` Total price: ${priceToken(unit.vin)}.`;
      pass("L7", `First written message about this car: total price inserted; kept until ${formatInTimeZone(addYears(scheduledFor ?? now, RETENTION_YEARS), rooftop.timezone, "MMM d, yyyy")}`);
    } else if (firstAboutVin) {
      pass("L7", `First written message about this car includes the total price; kept 2 years`);
    } else {
      pass("L7", "Total price already given in this thread");
    }
    if (firstAboutVin || hasToken) effects.pricedVin = unit.vin;
  }
  // ---- L14: former-price ("was / now") claims ----
  if (WAS_RE.test(text)) {
    WAS_RE.lastIndex = 0;
    text = text.replace(WAS_RE, (_m, vin: string) => {
      const u = ctx.inventoryFeed(vin);
      const fp = u ? formerPrice(u) : null;
      const fees = rooftop.docFeeMax + rooftop.mandatoryAddOns.reduce((s, a) => s + a.price, 0);
      if (!fp) {
        fail("L14", "No earlier price on record: comparison removed");
      } else if (fp.stoodDays < FORMER_PRICE.minDays) {
        fail("L14", `Former price stood ${fp.stoodDays} days (< ${FORMER_PRICE.minDays}); "was" comparison removed`);
      } else if (rooftop.state === "CA" && daysBetween(fp.endedAt, now) > FORMER_PRICE.caRecencyDays) {
        fail("L14", `CA §17501: former price ended ${daysBetween(fp.endedAt, now)} days ago (> ${FORMER_PRICE.caRecencyDays}); comparison removed`);
      } else {
        pass("L14", `Former total ${money(fp.price + fees)} stood ${fp.stoodDays} days${rooftop.state === "CA" ? ", within the last 90 days (CA §17501)" : ""}`);
        return `, down from ${money(fp.price + fees)}`;
      }
      if (action === "send") action = "rewrite";
      return "";
    });
  }

  let priceDetail: string | null = null;
  text = text.replace(TOKEN_RE, (_m, vin: string) => {
    const u = ctx.inventoryFeed(vin);
    if (!u) return "";
    const total = totalPrice(u, rooftop);
    const addOns = rooftop.mandatoryAddOns.map((a) => ` + ${a.name.toLowerCase()} ${money(a.price)}`).join("");
    const rebates = u.rebates.length ? `; ${u.rebates.map((r) => r.name.toLowerCase()).join(", ")} rebate not subtracted` : "";
    priceDetail = `${money(total)} = list ${money(u.listPrice)} + doc fee ${money(rooftop.docFeeMax)}${addOns}${rebates}`;
    return `${money(total)} ${PRICE_SUFFIX}`;
  });
  if (priceDetail) pass("L6", priceDetail);

  // ---- L10: bot disclosure on the first outbound message of the thread ----
  const firstOutbound = !(ctx.thread?.messages ?? []).some((m) => m.direction === "outbound");
  if (firstOutbound && !isConfirmation) {
    text = `${disclosureLine(rooftop)} ${text}`;
    pass("L10", "First message discloses the automated assistant");
  }

  // ---- STOP footer on marketing SMS ----
  if (channel === "sms" && (draft.kind === "outreach" || firstOutbound) && !isConfirmation) {
    text = `${text} ${STOP_FOOTER}`;
  }

  // ---- L13: no unmasked personal data in the outbound text ----
  if (PII_RE.test(text)) {
    fail("L13", "Message contains a phone number or email address");
    return done("block");
  }

  return done(action, text);
}
