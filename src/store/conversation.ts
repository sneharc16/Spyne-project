"use client";
import { fromZonedTime, formatInTimeZone } from "date-fns-tz";
import { useBaton, nowOf, msgId } from "./useBaton";
import { buyerPool, feedVersionLabel } from "./derived";
import { applyOptOut, check, detectOptOut, personKey, type GuardResult } from "@/lib/guard";
import { classifyReply, type Intent } from "@/lib/classifier";
import { planReply } from "@/lib/replyEngine";
import { candidatesFor, hash32 } from "@/lib/matchEngine";
import { outreachDraft } from "@/lib/outreach";
import { newlyInBudget, priceDropDraft } from "@/lib/priceDrop";
import { mockCrm } from "@/lib/adapters/crm";
import { mockVini } from "@/lib/adapters/vini";
import { mockMessaging } from "@/lib/adapters/messaging";
import { priceToken } from "@/lib/guard";
import { addDays } from "@/lib/time";
import { contactLabel, ymm } from "@/lib/format";
import type { Contact, CrmTask, Message, Thread } from "@/lib/types";

// Conversation actions for /vini and /crm. Every outbound message is the Guard's finalText; the
// Guard's audit entry is always written, whatever the outcome (PRD §11.6: every attempt is logged).

const get = () => useBaton.getState();

function groupSuppressed() {
  const s = get();
  const set = new Set(s.suppressedPeople);
  for (const c of s.contacts) if (c.suppression.status === "opted_out") set.add(personKey(c));
  return set;
}

const RULE_TEXT: Record<string, string> = {
  L1: "no written consent for texts", L2: "service-only consent", L3: "opted out", L4: "quiet hours",
  L5: "frequency cap", L8: "car not available", L9: "payment quote from automation", L11: "media mismatch",
  L13: "personal data in text", NUM: "unsafe numbers in AI text",
};

function systemMsg(text: string, tone: Message["tone"], at: string): Message {
  return { id: msgId(), direction: "system", channel: "sms", text, createdAt: at, tone };
}

async function makeTask(t: Omit<CrmTask, "id" | "createdAt" | "done" | "source">, now: Date) {
  await mockCrm.createTask({ ...t, id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, createdAt: now.toISOString(), done: false, source: "baton" });
}

/** Turn a Guard result into thread messages + audit + side effects. */
async function applyResult(threadId: string, r: GuardResult, now: Date) {
  const s = get();
  const t = s.threads.find((x) => x.id === threadId)!;
  const contact = s.contacts.find((c) => c.id === t.contactId)!;
  const at = now.toISOString();
  const add: Message[] = [];
  let featuredVin = t.vin;

  if (r.action === "block") {
    const failed = r.checks.find((c) => !c.pass);
    add.push(systemMsg(`Blocked (${failed?.rule}): ${failed?.detail ?? "Guard check failed"}. Nothing was sent.`, "block", at));
  } else {
    if (r.rewrite?.reason === "vin_unavailable") {
      const f = r.checks.find((c) => c.rule === "L8" && !c.pass);
      add.push(systemMsg(`Blocked: ${f?.detail ?? "VIN unavailable"}. Draft rewritten to the next best match.`, "block", at));
      featuredVin = r.rewrite.toVin ?? featuredVin;
    }
    if (r.rewrite?.reason === "payment_terms") {
      add.push(systemMsg("Blocked (L9): the draft quoted a monthly payment. Rewritten to the F&I handoff.", "block", at));
    }
    const sendAt = (r.scheduledFor ?? now).toISOString();
    add.push({ id: msgId(), direction: "outbound", channel: r.channel, text: r.finalText!, createdAt: sendAt, guardCheckId: r.log.id, scheduledFor: r.scheduledFor?.toISOString() });
    if (r.scheduledFor) add.push(systemMsg(`Quiet hours: scheduled for ${formatInTimeZone(r.scheduledFor, contact.timezone, "h:mm a")} shopper time (${formatInTimeZone(r.scheduledFor, contact.timezone, "EEE MMM d")}).`, "queue", at));
    await mockMessaging.send({ contactId: contact.id, channel: r.channel, text: r.finalText!, guardCheckId: r.log.id, scheduledFor: r.scheduledFor?.toISOString() });
  }

  get().set((st) => ({
    threads: st.threads.map((x) =>
      x.id === threadId
        ? { ...x, vin: featuredVin, messages: [...x.messages, ...add], pricedVins: r.effects.pricedVin && !x.pricedVins.includes(r.effects.pricedVin) ? [...x.pricedVins, r.effects.pricedVin] : x.pricedVins }
        : x,
    ),
    audit: [r.log, ...st.audit],
  }));
  if (r.effects.crmTask) await makeTask(r.effects.crmTask, now);
}

function guardCtx(thread: Thread, contact: Contact, now: Date) {
  const s = get();
  const rooftop = s.rooftops.find((r) => r.id === contact.rooftopId)!;
  const feed = new Map(s.units.map((u) => [u.vin, u]));
  return {
    contact, rooftop, channel: thread.channel, now, thread,
    inventoryFeed: (v: string) => feed.get(v),
    feedVersion: feedVersionLabel(s.feedVersionAt, rooftop.timezone),
    alternates: candidatesFor(contact, s.units, now, undefined, thread.vin).map((a) => a.vin),
    groupSuppressed: groupSuppressed(),
    optOutConfirmed: thread.messages.some((m) => m.direction === "outbound" && /unsubscribed/i.test(m.text)),
  };
}

/** Shopper → Vini: classify (rules first), plan a reply, run it through the Guard. */
export async function shopperSays(threadId: string, text: string, opts: { simulateUnsafeDraft?: boolean } = {}): Promise<Intent> {
  const s = get();
  const now = nowOf(s.clock);
  const thread = s.threads.find((t) => t.id === threadId)!;
  let contact = s.contacts.find((c) => c.id === thread.contactId)!;
  const rooftop = s.rooftops.find((r) => r.id === contact.rooftopId)!;

  get().set((st) => ({
    threads: st.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, { id: msgId(), direction: "inbound", channel: t.channel, text, createdAt: now.toISOString() }] } : t)),
    engagements: st.engagements.some((e) => e.contactId === contact.id && e.vin === thread.vin && e.state !== "contacted")
      ? st.engagements
      : [...st.engagements, { contactId: contact.id, vin: thread.vin, state: "engaged", at: now.toISOString() }],
  }));

  // L3: opt-out applies instantly, group-wide, before anything else.
  const kw = detectOptOut(text);
  if (kw) {
    contact = applyOptOut(contact, kw, now);
    get().set((st) => ({
      contacts: st.contacts.map((c) => (c.id === contact.id ? contact : c)),
      suppressedPeople: [...new Set([...st.suppressedPeople, personKey(contact)])],
    }));
  }

  const { intent } = kw ? { intent: "stop" as Intent } : await classifyReply(text);
  const fresh = get();
  const t2 = fresh.threads.find((t) => t.id === threadId)!;
  const unit = fresh.units.find((u) => u.vin === t2.vin)!;
  const plan = planReply({ intent, contact, unit, rooftop, now, simulateUnsafeDraft: opts.simulateUnsafeDraft });
  const r = check(plan.draft, guardCtx(t2, contact, now));
  await applyResult(threadId, r, now);

  if (r.allowed && plan.crmTask) {
    await makeTask({ leadId: contact.id, kind: plan.crmTask.kind, title: plan.crmTask.title, note: `${plan.crmTask.note}\n\nLast shopper message: "${text}"`, vin: unit.vin, dueAt: addDays(now, 1).toISOString(), assignee: plan.crmTask.assignee }, now);
  }
  if (r.allowed && plan.suppressSales) {
    get().set((st) => ({ contacts: st.contacts.map((c) => (c.id === contact.id ? { ...c, suppression: { ...c.suppression, salesSuppressed: true } } : c)) }));
  }
  if (r.rewrite?.reason === "payment_terms") {
    // Attach the transcript to the F&I task the Guard just created (PRD §11.5 Demo B).
    const transcript = get().threads.find((t) => t.id === threadId)!.messages.filter((m) => m.direction !== "system").map((m) => `${m.direction === "inbound" ? "Shopper" : "Vini"}: ${m.text}`).join("\n");
    await mockCrm.writeNote(contact.id, `Transcript:\n${transcript}`);
  }
  return intent;
}

/** Demo control: the car sells mid-conversation (live feed changes; the Guard re-reads it at send). */
export function markSold(vin: string) {
  const now = nowOf(get().clock);
  get().set((st) => ({
    units: st.units.map((u) => (u.vin === vin ? { ...u, status: "sold", statusChangedAt: now.toISOString() } : u)),
    feedVersionAt: now.toISOString(),
  }));
  const u = get().units.find((x) => x.vin === vin)!;
  get().toast(`${ymm(u, false)} marked SOLD in the inventory feed`, "default");
}

/** Demo control: set the store clock to 9:30 PM in the shopper's timezone, today. */
export function jumpToEvening(tz: string) {
  const now = nowOf(get().clock);
  const day = formatInTimeZone(now, tz, "yyyy-MM-dd");
  get().setClock({ mode: "fixed", at: fromZonedTime(`${day}T21:30:00`, tz).toISOString() });
}

// ---------- CRM panel ----------

export function featuredMatch(contactId: string) {
  const s = get();
  const now = nowOf(s.clock);
  const pool = buyerPool(s.matchRun.matches, s.engagements, s.contacts, s.units, now);
  const skip = new Set(s.notAFit.filter((n) => n.contactId === contactId).map((n) => n.vin));
  const own = pool.filter((m) => m.contactId === contactId);
  const first = own.find((m) => !skip.has(m.vin));
  if (first) return first;
  // All featured cars were rejected: fall back to the next candidate the engine would pick.
  const contact = s.contacts.find((c) => c.id === contactId);
  if (!contact) return undefined;
  const alt = candidatesFor(contact, s.units, now).find((c) => !skip.has(c.vin));
  return alt && own[0] ? { ...own[0], ...alt, alternates: [] } : undefined;
}

/** Dry-run the outreach draft through the Guard (no log, nothing sent) for the read-only preview. */
export function previewOutreach(contactId: string, vin: string) {
  const s = get();
  const now = nowOf(s.clock);
  const contact = s.contacts.find((c) => c.id === contactId)!;
  const unit = s.units.find((u) => u.vin === vin)!;
  const thread = s.threads.find((t) => t.contactId === contactId && t.vin === vin) ?? { id: "preview", contactId, rooftopId: contact.rooftopId, vin, channel: "sms" as const, messages: [], pricedVins: [] };
  return check(thread.messages.length ? planReply({ intent: "interested", contact, unit, rooftop: s.rooftops.find((r) => r.id === contact.rooftopId)!, now }).draft : outreachDraft(unit, contact), guardCtx(thread, contact, now));
}

export async function acceptMatch(contactId: string, vin: string, why: string) {
  const s = get();
  const now = nowOf(s.clock);
  const c = s.contacts.find((x) => x.id === contactId)!;
  const u = s.units.find((x) => x.vin === vin)!;
  await makeTask({
    leadId: contactId, kind: "follow_up", vin,
    title: `Call ${contactLabel(c)} about the ${ymm(u, false)}`,
    note: `Baton match: ${why} Use the Guard-approved draft or call. Total price only; no payment quotes.`,
    dueAt: addDays(now, 1).toISOString(), assignee: "BDC",
  }, now);
}

export async function sendViaVini(contactId: string, vin: string) {
  const s = get();
  const now = nowOf(s.clock);
  const contact = s.contacts.find((c) => c.id === contactId)!;
  const unit = s.units.find((u) => u.vin === vin)!;
  let thread = s.threads.find((t) => t.contactId === contactId && t.vin === vin);
  const draft = thread?.messages.length
    ? planReply({ intent: "interested", contact, unit, rooftop: s.rooftops.find((r) => r.id === contact.rooftopId)!, now }).draft
    : outreachDraft(unit, contact);
  const probe = thread ?? { id: "new", contactId, rooftopId: contact.rooftopId, vin, channel: "sms" as const, messages: [], pricedVins: [] };
  const r = check(draft, guardCtx(probe, contact, now));
  if (!r.allowed) {
    get().set((st) => ({ audit: [r.log, ...st.audit] }));
    const f = r.checks.find((c) => !c.pass);
    get().toast(`Guard blocked the send (${f?.rule}: ${RULE_TEXT[f?.rule ?? ""] ?? f?.detail}). Logged.`, "danger");
    return r;
  }
  if (!thread) {
    const { threadId } = await mockVini.sendBrief({
      contactId, vin, reasons: featuredMatch(contactId)?.reasons ?? [], vinFacts: unit.vinFacts,
      mediaUrls: unit.media.map((m) => m.url), priceToken: priceToken(vin), guardCheckId: r.log.id,
    });
    thread = { id: `${threadId}-${hash32(now.toISOString()).toString(36)}`, contactId, rooftopId: contact.rooftopId, vin, channel: r.channel, messages: [], pricedVins: [] };
    const t = thread;
    get().set((st) => ({ threads: [t, ...st.threads] }));
  }
  await applyResult(thread.id, r, now);
  get().set((st) => ({
    contacts: st.contacts.map((c) => (c.id === contactId ? { ...c, lastMarketingAt: (r.scheduledFor ?? now).toISOString(), lastFeaturedVin: vin } : c)),
    engagements: st.engagements.some((e) => e.contactId === contactId && e.vin === vin) ? st.engagements : [...st.engagements, { contactId, vin, state: "contacted", at: now.toISOString() }],
  }));
  get().toast(r.action === "queue" ? "Queued for Vini: quiet hours, sends at 9:00 AM shopper time" : "Sent via Vini (mock)", "success");
  return r;
}

export function notAFit(contactId: string, vin: string) {
  const now = nowOf(get().clock);
  get().set((st) => ({ notAFit: [...st.notAFit, { contactId, vin, at: now.toISOString() }] }));
  get().toast("Feedback saved. Baton won't suggest this car to this buyer again.", "default");
}

// ---------- Price-drop alerts (Build 1) ----------

/** Buyers the latest cut brought into budget, and whether the alert has gone out. */
export function priceDropStatus(vin: string) {
  const s = get();
  const now = nowOf(s.clock);
  const unit = s.units.find((u) => u.vin === vin);
  const cut = [...s.decisions].reverse().find((d) => d.vin === vin && d.action === "cut" && d.fromPrice !== undefined);
  if (!unit || !cut || unit.status !== "available") return null;
  return { cut, candidates: newlyInBudget(unit, cut.fromPrice!, s.contacts, now) };
}

export async function sendPriceDropAlerts(vin: string) {
  const st = priceDropStatus(vin);
  if (!st) return null;
  const s = get();
  const now = nowOf(s.clock);
  const unit = s.units.find((u) => u.vin === vin)!;
  const tally = { sent: 0, replies: 0, queued: 0, blocked: 0, comparisonRemoved: 0 };
  for (const contact of st.candidates) {
    const existing = get().threads.find((t) => t.contactId === contact.id && t.vin === vin);
    const draft = priceDropDraft(unit, contact, !!existing);
    const thread = existing ?? { id: `th-drop-${contact.id}-${vin.slice(-6)}`, contactId: contact.id, rooftopId: contact.rooftopId, vin, channel: "sms" as const, messages: [], pricedVins: [] };
    const r = check(draft, guardCtx(thread, contact, now));
    if (r.checks.some((c) => c.rule === "L14" && !c.pass)) tally.comparisonRemoved++;
    if (!r.allowed) {
      tally.blocked++;
      get().set((x) => ({ audit: [r.log, ...x.audit] }));
      continue;
    }
    if (!existing) get().set((x) => ({ threads: [{ ...thread, channel: r.channel }, ...x.threads] }));
    await applyResult(thread.id, r, now);
    if (r.action === "queue") tally.queued++;
    else if (existing) tally.replies++;
    else tally.sent++;
    if (!existing) {
      get().set((x) => ({
        contacts: x.contacts.map((c) => (c.id === contact.id ? { ...c, lastMarketingAt: (r.scheduledFor ?? now).toISOString(), lastFeaturedVin: vin } : c)),
        engagements: x.engagements.some((e) => e.contactId === contact.id && e.vin === vin) ? x.engagements : [...x.engagements, { contactId: contact.id, vin, state: "contacted", at: now.toISOString() }],
      }));
    }
  }
  get().set((x) => ({ decisions: x.decisions.map((d) => (d === st.cut ? { ...d, alertsSentAt: now.toISOString() } : d)) }));
  const parts = [`${tally.sent} alerts sent`];
  if (tally.replies) parts.push(`${tally.replies} as replies in live chats`);
  if (tally.queued) parts.push(`${tally.queued} queued for quiet hours`);
  if (tally.blocked) parts.push(`${tally.blocked} blocked by the Guard`);
  if (tally.comparisonRemoved) parts.push(`"was" price removed in ${tally.comparisonRemoved} (L14)`);
  get().toast(parts.join(", "), "success");
  return tally;
}
