import type { ChannelEligibility, Contact, Match, MatchCandidate, ReasonCode, Unit } from "./types";
import { DEFAULT_POLICY, type Policy } from "./policy";
import { daysBetween } from "./time";

// Car-first match engine (PRD §12.1). Pure and deterministic: same inputs → same output.
//
// L12 fair matching: the ONLY contact fields read here are stated preferences in
// `contact.interest` (body, make/model, budget band, year, mileage, timing) plus consent,
// suppression and last-contact date for eligibility. Never age, gender, ethnicity, zip or credit.

/** FNV-1a 32-bit. Stable across runtimes, used for the holdout split. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function isHoldout(contactId: string, rooftopId: string, pct = DEFAULT_POLICY.holdoutPercent): boolean {
  return hash32(contactId + rooftopId) % 100 < pct;
}

export function daysInStock(unit: Pick<Unit, "acquiredAt">, now: Date): number {
  return daysBetween(unit.acquiredAt, now);
}

export function isAgingEligible(unit: Unit, now: Date, policy: Policy = DEFAULT_POLICY): boolean {
  return unit.status === "available" && daysInStock(unit, now) >= policy.agingMinDays;
}

function hasStatedInterest(c: Contact): boolean {
  const i = c.interest;
  return i.bodies.length + i.makes.length + i.models.length > 0;
}

export function isContactEligible(c: Contact, now: Date, policy: Policy = DEFAULT_POLICY): boolean {
  if (c.suppression.status === "opted_out" || c.suppression.salesSuppressed) return false;
  if (!hasStatedInterest(c)) return false;
  if (c.consent.type === "none") return false;
  if (c.lastMarketingAt && daysBetween(c.lastMarketingAt, now) < policy.contactCooldownDays) return false;
  return true;
}

/**
 * Which channels the Guard will allow for sales outreach (L1, L2). Matching keeps service-only
 * contacts in the result so the UI can show *why* they are blocked; the Guard enforces it.
 */
export function channelEligibility(c: Contact): ChannelEligibility {
  if (c.suppression.status === "opted_out") return { sms: false, email: false, reason: "Opted out" };
  if (c.consent.type === "service_only") return { sms: false, email: false, reason: "Service-only consent" };
  if (c.consent.type === "none") return { sms: false, email: false, reason: "No consent on file" };
  const complete = Boolean(c.consent.source && c.consent.timestamp && c.consent.disclosureText);
  if (!complete) {
    return c.emailUnsubscribed
      ? { sms: false, email: false, reason: "Consent record incomplete; email unsubscribed" }
      : { sms: false, email: true, reason: "Consent record incomplete: email only" };
  }
  return { sms: true, email: !c.emailUnsubscribed };
}

export function scoreUnit(unit: Unit, c: Contact, now: Date, policy: Policy = DEFAULT_POLICY): MatchCandidate {
  const w = policy.weights;
  const i = c.interest;
  const reasons: ReasonCode[] = [];
  let score = 0;

  if (i.bodies.includes(unit.body)) {
    score += w.body;
    reasons.push("BODY_MATCH");
  }
  if (i.models.includes(unit.model) || i.makes.includes(unit.make)) {
    score += w.makeModel;
    reasons.push("MAKE_MODEL_MATCH");
  }
  const p = unit.listPrice;
  if (p >= i.budgetMin * 0.9 && p <= i.budgetMax * 1.1) {
    score += w.budgetTight;
    reasons.push("BUDGET_FIT");
  } else if (p >= i.budgetMin * 0.8 && p <= i.budgetMax * 1.2) {
    score += w.budgetLoose;
    reasons.push("BUDGET_NEAR");
  }
  if (unit.year >= i.yearMin) {
    score += w.year;
    reasons.push("YEAR_FIT");
  }
  if (unit.miles <= i.maxMiles) {
    score += w.miles;
    reasons.push("MILES_FIT");
  }
  const leaseIn = i.leaseEndsAt ? daysBetween(now, i.leaseEndsAt) : null;
  const inquiryAgo = daysBetween(i.lastInquiryAt, now);
  if (leaseIn !== null && leaseIn >= 0 && leaseIn <= policy.leaseWindowDays) {
    score += w.timing;
    reasons.push("LEASE_ENDING");
  } else if (inquiryAgo >= policy.inquiryWindow[0] && inquiryAgo <= policy.inquiryWindow[1]) {
    score += w.timing;
    reasons.push("RECENT_INQUIRY");
  }
  return { vin: unit.vin, score, reasons };
}

/** Deterministic ordering: score desc, then the car that has waited longest, then VIN. */
function rank(units: Map<string, Unit>, now: Date) {
  return (a: MatchCandidate, b: MatchCandidate) => {
    if (b.score !== a.score) return b.score - a.score;
    const da = daysInStock(units.get(a.vin)!, now);
    const db = daysInStock(units.get(b.vin)!, now);
    if (db !== da) return db - da;
    return a.vin < b.vin ? -1 : a.vin > b.vin ? 1 : 0;
  };
}

export function match(units: Unit[], contacts: Contact[], now: Date, policy: Policy = DEFAULT_POLICY): Match[] {
  const eligibleUnits = units.filter((u) => isAgingEligible(u, now, policy));
  const byVin = new Map(eligibleUnits.map((u) => [u.vin, u]));
  const order = rank(byVin, now);
  const out: Match[] = [];

  const sortedContacts = [...contacts].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const c of sortedContacts) {
    if (!isContactEligible(c, now, policy)) continue;
    const candidates = eligibleUnits
      .filter((u) => u.rooftopId === c.rooftopId)
      .map((u) => scoreUnit(u, c, now, policy))
      .filter((m) => m.score >= policy.matchThreshold)
      .sort(order);
    const [top, ...rest] = candidates;
    if (!top) continue;
    // Frequency cap (L5): one featured car per contact per cooldown window.
    out.push({
      ...top,
      contactId: c.id,
      rooftopId: c.rooftopId,
      holdout: isHoldout(c.id, c.rooftopId, policy.holdoutPercent),
      eligibility: channelEligibility(c),
      alternates: rest.slice(0, policy.alternatesPerMatch),
    });
  }
  return out;
}

/** Per-VIN counts used by the decision engine and the inventory list. Holdout contacts are excluded. */
export function matchCounts(matches: Match[], engagedPairs: Set<string>) {
  const counts = new Map<string, { matched: number; engaged: number; holdout: number }>();
  for (const m of matches) {
    const c = counts.get(m.vin) ?? { matched: 0, engaged: 0, holdout: 0 };
    if (m.holdout) c.holdout++;
    else {
      c.matched++;
      if (engagedPairs.has(`${m.contactId}|${m.vin}`)) c.engaged++;
    }
    counts.set(m.vin, c);
  }
  return counts;
}

export const REASON_LABELS: Record<ReasonCode, string> = {
  BODY_MATCH: "Same body type",
  MAKE_MODEL_MATCH: "Make/model they asked about",
  BUDGET_FIT: "Budget fits",
  BUDGET_NEAR: "Near their budget",
  YEAR_FIT: "Year in range",
  MILES_FIT: "Miles under their max",
  LEASE_ENDING: "Lease ending soon",
  RECENT_INQUIRY: "Shopped recently",
};

/** Every aging unit at the contact's rooftop that clears the threshold, best first (cooldown ignored). */
export function candidatesFor(contact: Contact, units: Unit[], now: Date, policy: Policy = DEFAULT_POLICY, excludeVin?: string): MatchCandidate[] {
  const eligible = units.filter((u) => u.rooftopId === contact.rooftopId && u.vin !== excludeVin && isAgingEligible(u, now, policy));
  const byVin = new Map(eligible.map((u) => [u.vin, u]));
  return eligible.map((u) => scoreUnit(u, contact, now, policy)).filter((m) => m.score >= policy.matchThreshold).sort(rank(byVin, now));
}

/**
 * The nightly match skips anyone contacted in the last 14 days (PRD §12.1), which is right for *new*
 * outreach. Buyers already in a conversation about a car still count as that car's buyers, so they are
 * merged back in here. Without this, starting a conversation would make a car's engaged buyers vanish.
 */
export function withActiveConversations(
  matches: Match[],
  conversations: { contactId: string; vin: string }[],
  contacts: Contact[],
  units: Unit[],
  now: Date,
  policy: Policy = DEFAULT_POLICY,
): Match[] {
  const have = new Set(matches.map((m) => `${m.contactId}|${m.vin}`));
  const contactById = new Map(contacts.map((c) => [c.id, c]));
  const unitByVin = new Map(units.map((u) => [u.vin, u]));
  const extra: Match[] = [];
  for (const { contactId, vin } of conversations) {
    const key = `${contactId}|${vin}`;
    const c = contactById.get(contactId);
    const u = unitByVin.get(vin);
    if (have.has(key) || !c || !u || !isAgingEligible(u, now, policy)) continue;
    if (c.suppression.status === "opted_out" || c.suppression.salesSuppressed) continue;
    have.add(key);
    extra.push({
      ...scoreUnit(u, c, now, policy),
      contactId,
      rooftopId: c.rooftopId,
      holdout: false, // already contacted, so by definition not in the holdout
      eligibility: channelEligibility(c),
      alternates: candidatesFor(c, units, now, policy, vin).slice(0, policy.alternatesPerMatch),
    });
  }
  return [...matches, ...extra];
}
