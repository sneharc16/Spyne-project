import type { Contact, Match, Rooftop, Thread, Unit } from "./types";
import { check, priceToken, tpl, type GuardContext, type GuardResult } from "./guard";
import { ymm } from "./format";

// Launch outreach for one VIN (PRD §11.3): every non-holdout matched buyer goes through the Guard.
// Pure: returns the plan; the store applies the effects (threads, audit, tasks, toasts).

export interface OutreachItem {
  match: Match;
  contact: Contact;
  result: GuardResult;
}

export interface OutreachSummary {
  queuedForVini: number; // sent by SMS now
  emailOnly: number;
  scheduled: number; // quiet hours: queued for the next allowed window
  blocked: { reason: string; count: number }[];
  holdout: number;
  inConversation: number; // already in a thread about this car: Vini keeps that conversation going
}

/** Outreach copy is template-only: no AI text, and the price arrives only as a token. */
export function outreachDraft(unit: Unit, contact: Contact) {
  const viewed = contact.interest.lastVehicleViewed;
  return {
    kind: "outreach" as const,
    vin: unit.vin,
    parts: [
      tpl(`Hi ${contact.firstName}, you looked at a ${viewed} with us. A close match is on the lot now: the ${ymm(unit)}, ${priceToken(unit.vin)}. Want to see it this week?`),
    ],
    media: unit.media.map((m) => ({ vin: m.vin, label: m.label })),
  };
}

export function planOutreach(args: {
  unit: Unit;
  rooftop: Rooftop;
  matches: Match[]; // matches for this VIN
  contacts: Map<string, Contact>;
  threads: Thread[];
  now: Date;
  inventoryFeed: GuardContext["inventoryFeed"];
  groupSuppressed: Set<string>;
  feedVersion: string;
}): { items: OutreachItem[]; summary: OutreachSummary } {
  const { unit, rooftop, matches, contacts, now } = args;
  const items: OutreachItem[] = [];
  const blocked = new Map<string, number>();
  const summary: OutreachSummary = { queuedForVini: 0, emailOnly: 0, scheduled: 0, blocked: [], holdout: 0, inConversation: 0 };

  for (const m of matches) {
    if (m.holdout) {
      summary.holdout++;
      continue;
    }
    const contact = contacts.get(m.contactId);
    if (!contact) continue;
    if (args.threads.some((t) => t.contactId === contact.id && t.vin === unit.vin)) {
      summary.inConversation++;
      continue;
    }
    const result = check(outreachDraft(unit, contact), {
      contact,
      rooftop,
      channel: "sms",
      now,
      thread: { id: "new", messages: [], pricedVins: [] },
      inventoryFeed: args.inventoryFeed,
      groupSuppressed: args.groupSuppressed,
      feedVersion: args.feedVersion,
      alternates: m.alternates.map((a) => a.vin),
    });
    items.push({ match: m, contact, result });
    if (result.action === "block") {
      const failed = result.checks.find((c) => !c.pass);
      const reason = failed ? BLOCK_REASON[failed.rule] ?? failed.detail : "blocked";
      blocked.set(reason, (blocked.get(reason) ?? 0) + 1);
    } else if (result.action === "queue") summary.scheduled++;
    else if (result.channel === "email") summary.emailOnly++;
    else summary.queuedForVini++;
  }
  summary.blocked = [...blocked.entries()].map(([reason, count]) => ({ reason, count }));
  return { items, summary };
}

const BLOCK_REASON: Partial<Record<string, string>> = {
  L1: "no texting consent",
  L2: "service-only consent",
  L3: "opted out",
  L5: "contacted in last 14 days",
  L8: "car not available",
  L9: "payment terms",
  NUM: "unsafe numbers",
  L11: "media mismatch",
  L13: "personal data in text",
};

export function summaryLine(s: OutreachSummary): string {
  const parts: string[] = [];
  parts.push(`${s.queuedForVini} queued for Vini`);
  if (s.emailOnly) parts.push(`${s.emailOnly} email only`);
  if (s.scheduled) parts.push(`${s.scheduled} scheduled for 9 AM (quiet hours)`);
  for (const b of s.blocked) parts.push(`${b.count} blocked: ${b.reason}`);
  if (s.inConversation) parts.push(`${s.inConversation} already in conversation`);
  return parts.join(", ");
}
