import type { Contact, Rooftop, TransferOption, Unit } from "./types";
import { DEFAULT_POLICY, TRANSFER, type Policy } from "./policy";
import { isAgingEligible, isContactEligible, scoreUnit } from "./matchEngine";

// Transfer between stores of the same group (Build 1, docs/extensions.md §1A).

export function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Road miles, carrier cost and days in transit between two stores (estimates). */
export function transferQuote(from: Rooftop, to: Rooftop) {
  if (from.lat === undefined || from.lng === undefined || to.lat === undefined || to.lng === undefined) return null;
  const roadMiles = Math.round(haversineMiles({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }) * TRANSFER.roadFactor);
  return {
    roadMiles,
    cost: Math.round(TRANSFER.baseCost + TRANSFER.perMile * roadMiles),
    transitDays: Math.max(1, Math.ceil(roadMiles / TRANSFER.milesPerDay)),
  };
}

/**
 * For each aging unit, the other stores in its group where buyers would want it.
 * A buyer at store B counts only if they're eligible for outreach, the unit clears the match threshold,
 * and it beats their best option already on B's lot (so a transfer never steals B's own sales).
 * Returns options without EV; the decision engine prices them.
 */
export function transferPlan(units: Unit[], contacts: Contact[], rooftops: Rooftop[], now: Date, policy: Policy = DEFAULT_POLICY) {
  const byId = new Map(rooftops.map((r) => [r.id, r]));
  const availableAt = new Map<string, Unit[]>();
  for (const u of units) if (u.status === "available") availableAt.set(u.rooftopId, [...(availableAt.get(u.rooftopId) ?? []), u]);

  // Best local score per eligible contact, computed once.
  const eligible = contacts.filter((c) => isContactEligible(c, now, policy));
  const bestLocal = new Map<string, number>();
  for (const c of eligible) {
    let best = 0;
    for (const u of availableAt.get(c.rooftopId) ?? []) best = Math.max(best, scoreUnit(u, c, now, policy).score);
    bestLocal.set(c.id, best);
  }

  const plan = new Map<string, Omit<TransferOption, "ev">[]>();
  for (const u of units) {
    if (!isAgingEligible(u, now, policy)) continue;
    const from = byId.get(u.rooftopId);
    if (!from) continue;
    const opts: Omit<TransferOption, "ev">[] = [];
    for (const to of rooftops) {
      if (to.id === from.id || to.groupId !== from.groupId) continue;
      const q = transferQuote(from, to);
      if (!q) continue;
      let buyers = 0;
      for (const c of eligible) {
        if (c.rooftopId !== to.id) continue;
        const s = scoreUnit(u, c, now, policy).score;
        if (s >= policy.matchThreshold && s > (bestLocal.get(c.id) ?? 0)) buyers++;
      }
      if (buyers > 0) opts.push({ rooftopId: to.id, label: to.city, buyers, ...q });
    }
    if (opts.length) plan.set(u.vin, opts);
  }
  return plan;
}

/** Contacts at store B that make up a transfer's buyer count (for the detail view and the arrival task). */
export function transferBuyers(unit: Unit, toRooftopId: string, units: Unit[], contacts: Contact[], now: Date, policy: Policy = DEFAULT_POLICY) {
  const local = units.filter((u) => u.status === "available" && u.rooftopId === toRooftopId);
  return contacts
    .filter((c) => c.rooftopId === toRooftopId && isContactEligible(c, now, policy))
    .map((c) => ({ c, s: scoreUnit(unit, c, now, policy) }))
    .filter(({ c, s }) => s.score >= policy.matchThreshold && s.score > Math.max(0, ...local.map((u) => scoreUnit(u, c, now, policy).score)))
    .sort((a, b) => b.s.score - a.s.score);
}
