"use client";
import { useBaton, nowOf, msgId } from "./useBaton";
import { decide } from "@/lib/decisionEngine";
import { hash32, matchCounts, daysInStock } from "@/lib/matchEngine";
import { personKey, priceToken } from "@/lib/guard";
import { planOutreach, summaryLine, type OutreachSummary } from "@/lib/outreach";
import { mockCrm } from "@/lib/adapters/crm";
import { mockVini } from "@/lib/adapters/vini";
import { mockMessaging } from "@/lib/adapters/messaging";
import { addDays } from "@/lib/time";
import { contactLabel, money, ymm } from "@/lib/format";
import { ENGAGED_STATES, buyerPool, feedVersionLabel } from "./derived";
import type { CrmTask, Thread } from "@/lib/types";

const get = () => useBaton.getState();

/** Recompute one unit's decision from current state (same inputs the inventory screen uses). */
export function currentDecision(vin: string) {
  const s = get();
  const now = nowOf(s.clock);
  const unit = s.units.find((u) => u.vin === vin)!;
  const rooftop = s.rooftops.find((r) => r.id === unit.rooftopId)!;
  const engaged = new Set(s.engagements.filter((e) => ENGAGED_STATES.has(e.state)).map((e) => `${e.contactId}|${e.vin}`));
  const pool = buyerPool(s.matchRun.matches, s.engagements, s.contacts, s.units, now);
  const c = matchCounts(pool, engaged).get(vin) ?? { matched: 0, engaged: 0, holdout: 0 };
  return { unit, rooftop, now, decision: decide(unit, rooftop, c, now, s.assumptions) };
}

export function approveHold(vin: string, holdDays: number) {
  const { unit, now, decision } = currentDecision(vin);
  const m = decision.math;
  // Seeded outcome (PRD §12.2): deterministic per VIN, weighted by the engine's own pSale14.
  const h = hash32(`${vin}|hold`);
  const sells = h % 100 < Math.round(m.pSale14 * 100);
  const cutWasDue = m.nextCutInDays !== null && m.nextCutInDays <= holdDays;
  get().set((s) => ({
    decisions: [
      ...s.decisions,
      {
        vin, action: "hold", at: now.toISOString(), holdDays,
        holdUntil: addDays(now, holdDays).toISOString(),
        amount: m.nextCut,
        simulatedSale: sells ? { soldOnDay: m.daysInStock + 1 + (h % holdDays), cutAvoided: cutWasDue ? m.nextCut : 0 } : null,
      },
    ],
  }));
  get().toast(`Holding the ${ymm(unit, false)} ${holdDays} days. Next ladder cut deferred.`, "success");
}

export function approveCut(vin: string) {
  const { unit, now, decision } = currentDecision(vin);
  const step = unit.priceLadder.find((p) => p.day === decision.math.nextCutDay);
  if (!step) return;
  get().set((s) => ({
    units: s.units.map((u) => (u.vin === vin ? { ...u, listPrice: u.listPrice - step.cut, cutsTaken: [...u.cutsTaken, step] } : u)),
    decisions: [...s.decisions, { vin, action: "cut", at: now.toISOString(), amount: step.cut }],
    feedVersionAt: now.toISOString(), // price changed: new feed version for the audit trail
  }));
  get().toast(`Cut ${money(step.cut)} approved. New list ${money(unit.listPrice - step.cut)}.`, "success");
}

export function sendToWholesale(vin: string) {
  const { unit, now } = currentDecision(vin);
  get().set((s) => ({
    units: s.units.map((u) => (u.vin === vin ? { ...u, status: "sold", statusChangedAt: now.toISOString() } : u)),
    decisions: [...s.decisions, { vin, action: "wholesale", at: now.toISOString(), amount: unit.wholesaleEstimate }],
    feedVersionAt: now.toISOString(),
  }));
  get().toast(`${ymm(unit, false)} sent to wholesale and pulled from retail.`, "success");
}

export async function launchOutreach(vin: string): Promise<{ summary: OutreachSummary; line: string }> {
  const s = get();
  const now = nowOf(s.clock);
  const unit = s.units.find((u) => u.vin === vin)!;
  const rooftop = s.rooftops.find((r) => r.id === unit.rooftopId)!;
  const feed = new Map(s.units.map((u) => [u.vin, u]));
  const groupSuppressed = new Set(s.suppressedPeople);
  for (const c of s.contacts) if (c.suppression.status === "opted_out") groupSuppressed.add(personKey(c));

  const { items, summary } = planOutreach({
    unit, rooftop,
    matches: buyerPool(s.matchRun.matches, s.engagements, s.contacts, s.units, now).filter((m) => m.vin === vin),
    contacts: new Map(s.contacts.map((c) => [c.id, c])),
    threads: s.threads,
    now,
    inventoryFeed: (v) => feed.get(v),
    groupSuppressed,
    feedVersion: feedVersionLabel(s.feedVersionAt, rooftop.timezone),
  });

  let threads: Thread[] = [...s.threads];
  const tasks: CrmTask[] = [];
  const touched = new Map<string, string>(); // contactId → sentAt
  for (const { contact, result, match } of items) {
    if (!result.allowed || !result.finalText) continue;
    const sentAt = (result.scheduledFor ?? now).toISOString();
    const { threadId } = await mockVini.sendBrief({
      contactId: contact.id, vin, reasons: match.reasons, vinFacts: unit.vinFacts,
      mediaUrls: unit.media.map((m) => m.url), priceToken: priceToken(vin), guardCheckId: result.log.id,
    });
    await mockMessaging.send({ contactId: contact.id, channel: result.channel, text: result.finalText, guardCheckId: result.log.id, scheduledFor: result.scheduledFor?.toISOString() });
    const message = { id: msgId(), direction: "outbound" as const, channel: result.channel, text: result.finalText, createdAt: sentAt, guardCheckId: result.log.id, scheduledFor: result.scheduledFor?.toISOString() };
    const existing = threads.find((t) => t.contactId === contact.id && t.vin === vin);
    if (existing) {
      threads = threads.map((t) => (t.id === existing.id ? { ...t, messages: [...t.messages, message], pricedVins: [...new Set([...t.pricedVins, vin])] } : t));
    } else {
      threads.push({ id: threadId, contactId: contact.id, rooftopId: rooftop.id, vin, channel: result.channel, messages: [message], pricedVins: [vin] });
    }
    touched.set(contact.id, sentAt);
    tasks.push({
      id: `task-${result.log.id}`, leadId: contact.id, kind: "outreach",
      title: `Follow up: ${contactLabel(contact)} on the ${ymm(unit, false)}`,
      note: `Baton matched this buyer (${match.reasons.length} reasons). Vini sent a Guard-approved ${result.channel.toUpperCase()}${result.scheduledFor ? " (scheduled, quiet hours)" : ""}.`,
      vin, createdAt: now.toISOString(), dueAt: addDays(now, 2).toISOString(), assignee: "BDC", done: false, source: "baton",
    });
  }

  get().set((st) => ({
    threads,
    tasks: [...tasks, ...st.tasks],
    audit: [...items.map((i) => i.result.log).reverse(), ...st.audit],
    contacts: st.contacts.map((c) => (touched.has(c.id) ? { ...c, lastMarketingAt: touched.get(c.id), lastFeaturedVin: vin } : c)),
    engagements: [
      ...st.engagements,
      ...[...touched.keys()]
        .filter((cid) => !st.engagements.some((e) => e.contactId === cid && e.vin === vin))
        .map((cid) => ({ contactId: cid, vin, state: "contacted" as const, at: now.toISOString() })),
    ],
  }));
  const line = summaryLine(summary);
  get().toast(`${line}. ${tasks.length} CRM tasks added (mock).`, "success");
  return { summary, line };
}

export function daysFor(vin: string) {
  const s = get();
  const u = s.units.find((x) => x.vin === vin);
  return u ? daysInStock(u, nowOf(s.clock)) : 0;
}

export { mockCrm };
