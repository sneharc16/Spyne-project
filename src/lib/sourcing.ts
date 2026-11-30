import type { Contact, Rooftop, Unit } from "./types";
import { DEFAULT_ASSUMPTIONS, DEFAULT_POLICY, SOURCING, type Policy } from "./policy";
import { scoreUnit } from "./matchEngine";
import { daysBetween } from "./time";

// Buy list: the match engine run in reverse (Build 2, docs/extensions.md §2A), and service-lane
// acquisition (§2B). Demand is counted from stated preferences only (L12) and shown as aggregates of 3+.

export interface DemandCluster {
  key: string;
  rooftopId: string;
  make: string;
  model?: string;
  body: Unit["body"];
  label: string; // "Honda CR-V" or "Toyota SUV"
  askedGap: number; // asked for it, none of it on the lot
  strongGap: number; // …and nothing else on the lot clears the match threshold either
  timingShare: number; // lease ending ≤90d or shopped 30–180d ago
  budget: { low: number; mid: number; high: number };
  yearMin: number;
  maxMiles: number;
  bidCeiling: number;
  carry30: number;
  score: number;
  contactIds: string[]; // internal only; the UI shows counts
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length === 0 ? 0 : s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] ?? 0;
};

function clusterKeyOf(c: Contact): { key: string; make: string; model?: string; body: Unit["body"] } | null {
  const make = c.interest.makes[0];
  const body = c.interest.bodies[0];
  if (!make || !body) return null; // body-only interest is too vague to source against
  const model = c.interest.models[0];
  return { key: `${c.rooftopId}|${make}|${model ?? body}`, make, model, body };
}

/** Deterministic bid ceiling: target retail − recon − target gross − 30 days of carry. */
export function bidCeiling(targetRetail: number, floorplanAPR: number) {
  const cost = targetRetail - SOURCING.reconEstimate - SOURCING.targetFrontGross;
  const carry30 = Math.round(SOURCING.carryDays * ((cost * floorplanAPR) / 365 + (targetRetail * DEFAULT_ASSUMPTIONS.monthlyDepRate) / 30));
  return { ceiling: Math.floor((cost - carry30) / 100) * 100, carry30 };
}

export function buyList(units: Unit[], contacts: Contact[], rooftops: Rooftop[], now: Date, policy: Policy = DEFAULT_POLICY): DemandCluster[] {
  const apr = new Map(rooftops.map((r) => [r.id, r.floorplanAPR]));
  const lot = new Map<string, Unit[]>();
  for (const u of units) if (u.status === "available") lot.set(u.rooftopId, [...(lot.get(u.rooftopId) ?? []), u]);

  const groups = new Map<string, { meta: NonNullable<ReturnType<typeof clusterKeyOf>>; rooftopId: string; members: Contact[] }>();
  for (const c of contacts) {
    if (c.suppression.status === "opted_out" || c.suppression.salesSuppressed) continue;
    const meta = clusterKeyOf(c);
    if (!meta) continue;
    const onLot = (lot.get(c.rooftopId) ?? []).some((u) => (meta.model ? u.model === meta.model : u.make === meta.make && u.body === meta.body));
    if (onLot) continue; // what they asked for is on the lot: not a gap
    const g = groups.get(meta.key) ?? { meta, rooftopId: c.rooftopId, members: [] };
    g.members.push(c);
    groups.set(meta.key, g);
  }

  const out: DemandCluster[] = [];
  for (const { meta, rooftopId, members } of groups.values()) {
    if (members.length < SOURCING.minClusterSize) continue;
    const local = lot.get(rooftopId) ?? [];
    const strong = members.filter((c) => Math.max(0, ...local.map((u) => scoreUnit(u, c, now, policy).score)) < policy.matchThreshold);
    const timed = members.filter((c) => {
      const lease = c.interest.leaseEndsAt ? daysBetween(now, c.interest.leaseEndsAt) : null;
      const ago = daysBetween(c.interest.lastInquiryAt, now);
      return (lease !== null && lease >= 0 && lease <= policy.leaseWindowDays) || (ago >= policy.inquiryWindow[0] && ago <= policy.inquiryWindow[1]);
    });
    const mids = members.map((c) => (c.interest.budgetMin + c.interest.budgetMax) / 2);
    const mid = Math.round(median(mids) / 100) * 100;
    const { ceiling, carry30 } = bidCeiling(mid, apr.get(rooftopId) ?? 0.085);
    const timingShare = timed.length / members.length;
    out.push({
      key: meta.key, rooftopId, make: meta.make, model: meta.model, body: meta.body,
      label: meta.model ? `${meta.make} ${meta.model}` : `${meta.make} ${meta.body === "suv" ? "SUV" : meta.body}`,
      askedGap: members.length,
      strongGap: strong.length,
      timingShare,
      budget: {
        low: Math.round(quantile(members.map((c) => c.interest.budgetMin), 0.25) / 100) * 100,
        mid,
        high: Math.round(quantile(members.map((c) => c.interest.budgetMax), 0.75) / 100) * 100,
      },
      yearMin: median(members.map((c) => c.interest.yearMin)),
      maxMiles: median(members.map((c) => c.interest.maxMiles)),
      bidCeiling: ceiling,
      carry30,
      // Buyers with no substitute count fully; buyers who'd accept something on the lot count half.
      score: Math.round((strong.length + 0.5 * (members.length - strong.length)) * (0.5 + timingShare) * 100) / 100,
      contactIds: members.map((c) => c.id),
    });
  }
  return out.sort((a, b) => b.score - a.score || b.askedGap - a.askedGap || (a.key < b.key ? -1 : 1));
}

export interface ServiceOpportunity {
  contact: Contact;
  cluster: DemandCluster;
  daysToVisit: number;
  offerCeiling: number;
  mileageAdjustment: number;
}

/**
 * Service customers whose own car is on the buy list. Nothing is ever drafted or sent: service-only
 * consent can't receive sales messages (L2). The offer is made in person, at a visit they already booked.
 */
export function serviceOpportunities(contacts: Contact[], clusters: DemandCluster[], now: Date): ServiceOpportunity[] {
  const out: ServiceOpportunity[] = [];
  for (const c of contacts) {
    const v = c.ownedVehicle;
    if (!v?.nextServiceAt || c.suppression.status === "opted_out") continue;
    const daysToVisit = daysBetween(now, v.nextServiceAt);
    if (daysToVisit < 0 || daysToVisit > SOURCING.serviceWindowDays) continue;
    const cluster = clusters.find((k) =>
      k.rooftopId === c.rooftopId &&
      (k.model ? k.model === v.model : k.make === v.make && k.body === v.body) &&
      v.year >= k.yearMin && v.miles <= k.maxMiles);
    if (!cluster) continue;
    const age = Math.max(0, now.getUTCFullYear() - v.year);
    const overMiles = v.miles - age * SOURCING.milesPerYear;
    const mileageAdjustment = Math.max(-2000, Math.min(500, -Math.round((overMiles / 1000) * SOURCING.perThousandMiles)));
    out.push({ contact: c, cluster, daysToVisit, offerCeiling: Math.floor((cluster.bidCeiling + mileageAdjustment) / 100) * 100, mileageAdjustment });
  }
  return out.sort((a, b) => a.daysToVisit - b.daysToVisit);
}
