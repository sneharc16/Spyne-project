import type { Assumptions, Contact, Decision, Rooftop, Unit } from "./types";
import type { HistoryUnit } from "./importers";
import { DEFAULT_ASSUMPTIONS, DEFAULT_POLICY } from "./policy";
import { match } from "./matchEngine";
import { decide } from "./decisionEngine";
import { DAY_MS } from "./time";

// 90-day replay (Build 3, docs/extensions.md §3B): for every cut the dealer actually made, what would
// Baton have said on that day, and what happened next?
//
// No look-ahead: on decision date t the replay sees only units in stock on t at their price on t, and
// contacts whose last inquiry was on or before t. Engaged buyers are unknown historically, so engaged = 0
// (conservative). The car's actual buyer is used only to score the outcome, never the decision.

export type Verdict = "agreed" | "avoidable_cut" | "unclear" | "failed_hold" | "earlier_wholesale" | "too_pessimistic" | "transfer_na";

export interface ReplayEvent {
  vin: string;
  label: string;
  at: string;
  daysInStock: number;
  cut: number;
  matched: number;
  matchedIds: string[];
  decision: Decision;
  verdict: Verdict;
  daysToDisposal: number | null;
  /** Dollars this event adds to the summary (cut avoided, carry cost of a failed hold, carry saved). */
  value: number;
  note: string;
}

export interface ReplaySummary {
  windowDays: number;
  events: number;
  agreed: number;
  avoidable: { count: number; dollars: number };
  unclear: { count: number; dollars: number };
  failedHolds: { count: number; dollars: number };
  earlierWholesale: { count: number; dollars: number };
  tooPessimistic: number;
  conservativeNet: number;
  optimisticNet: number;
}

export interface Calibration {
  bins: { label: string; n: number; predicted: number; observed: number }[];
  brier: number;
  meanPredicted: number;
  observedRate: number;
  suggestedBase: number;
  n: number;
}

const days = (a: string, b: string) => Math.floor((Date.parse(b) - Date.parse(a)) / DAY_MS);
const later = (n: number) => (n === 0 ? "the same day" : n === 1 ? "1 day later" : `${n} days later`);
const iso = (t: number) => new Date(t).toISOString();

/** The unit as it stood on date t, set up so the decision engine evaluates exactly the cut being replayed. */
function unitAt(h: HistoryUnit, t: string, pendingCut?: { at: string; cut: number }): Unit {
  const prior = h.priceEvents.filter((e) => e.at < t || (e.at === t && e !== pendingCut));
  const dayOf = (at: string) => Math.max(0, days(h.acquiredAt, at));
  const cutsTaken = prior.map((e) => ({ day: dayOf(e.at), cut: e.cut, at: e.at }));
  const ladder = pendingCut ? [...cutsTaken, { day: dayOf(pendingCut.at), cut: pendingCut.cut }] : cutsTaken;
  return {
    vin: h.vin, rooftopId: "import", year: h.year, make: h.make, model: h.model, trim: h.trim, body: h.body, miles: h.miles,
    color: "", colorHex: "#999", listPrice: h.initialList - prior.reduce((s, e) => s + e.cut, 0),
    unitCost: h.unitCost, reconCost: h.reconCost, acquiredAt: h.acquiredAt, status: "available", statusChangedAt: h.acquiredAt,
    priceLadder: ladder, cutsTaken, wholesaleEstimate: h.wholesaleEstimate ?? h.unitCost - 900, rebates: [],
    vinFacts: { owners: 1, serviceRecords: 0, lastServiceAt: h.acquiredAt, accidents: 0, features: [] }, media: [],
  };
}

const inStockOn = (h: HistoryUnit, t: string) => h.acquiredAt <= t && (h.disposition === "in_stock" || !h.disposedAt || h.disposedAt > t);

export function replay(args: {
  history: HistoryUnit[];
  contacts: Contact[];
  rooftop: Pick<Rooftop, "floorplanAPR">;
  today: Date;
  windowDays?: number;
  assumptions?: Assumptions;
}): { events: ReplayEvent[]; summary: ReplaySummary; calibration: Calibration } {
  const { history, contacts, rooftop, today } = args;
  const windowDays = args.windowDays ?? 90;
  const a = args.assumptions ?? DEFAULT_ASSUMPTIONS;
  const from = iso(today.getTime() - windowDays * DAY_MS);
  const events: ReplayEvent[] = [];

  for (const h of history) {
    for (const e of h.priceEvents) {
      if (e.at < from || e.at > today.toISOString()) continue;
      const t = e.at;
      const tDate = new Date(t);
      // What Baton could have known on day t.
      // The car being decided is on the lot that morning even if it sold later the same day.
      const lot = history.filter((x) => x.vin === h.vin || inStockOn(x, t)).map((x) => (x.vin === h.vin ? unitAt(x, t, e) : unitAt(x, t)));
      const known = contacts
        .filter((c) => Date.parse(c.interest.lastInquiryAt) <= tDate.getTime())
        .filter((c) => !(c.suppression.status === "opted_out" && (!c.suppression.at || c.suppression.at <= t)))
        // One store's exports: every contact belongs to the store being replayed. Marketing history isn't
        // in a CRM export reliably, so the 14-day cooldown is not applied historically.
        .map((c) => ({ ...c, rooftopId: "import", lastMarketingAt: undefined, suppression: { status: "active" as const } }));
      const matches = match(lot, known, tDate, DEFAULT_POLICY).filter((m) => m.vin === h.vin);
      const unit = lot.find((u) => u.vin === h.vin)!;
      const d = decide(unit, rooftop, { matched: matches.length, engaged: 0 }, tDate, a);
      const daysToDisposal = h.disposedAt ? days(t, h.disposedAt) : null;
      const sold = h.disposition === "retail" && daysToDisposal !== null;
      const carry = d.math.carryPerDay;
      const label = `${h.year} ${h.make} ${h.model}`;
      const base = { vin: h.vin, label, at: t, daysInStock: d.math.daysInStock, cut: e.cut, matched: matches.length, matchedIds: matches.map((m) => m.contactId), decision: d, daysToDisposal };

      if (d.action === "cut") {
        events.push({ ...base, verdict: "agreed", value: 0, note: "Baton would also have cut." });
      } else if (d.action === "hold") {
        const n = d.holdDays ?? 7;
        if (sold && daysToDisposal! <= n && h.buyerContactId && matches.some((m) => m.contactId === h.buyerContactId)) {
          events.push({ ...base, verdict: "avoidable_cut", value: e.cut, note: `Sold ${later(daysToDisposal!)} to a buyer Baton had matched that day.` });
        } else if (sold && daysToDisposal! <= n) {
          events.push({ ...base, verdict: "unclear", value: e.cut, note: `Sold ${later(daysToDisposal!)} to someone Baton hadn't matched; can't tell if the cut was needed.` });
        } else {
          events.push({ ...base, verdict: "failed_hold", value: Math.round(n * carry), note: `Not sold within ${n} days: holding would have cost ${n} days of carry, and the cut would still have come.` });
        }
      } else if (d.action === "wholesale") {
        if (h.disposition === "wholesale" && daysToDisposal !== null) {
          events.push({ ...base, verdict: "earlier_wholesale", value: Math.round(daysToDisposal * carry), note: `Wholesaled anyway ${later(daysToDisposal)}: going earlier saves that carry.` });
        } else {
          events.push({ ...base, verdict: "too_pessimistic", value: 0, note: "Baton said wholesale, but the car sold retail." });
        }
      } else {
        events.push({ ...base, verdict: "transfer_na", value: 0, note: "Single-store history: transfer not evaluated." });
      }
    }
  }
  events.sort((x, y) => (x.at < y.at ? -1 : 1));

  const sum = (v: Verdict) => events.filter((x) => x.verdict === v);
  const total = (xs: ReplayEvent[]) => xs.reduce((s, x) => s + x.value, 0);
  const avoidable = sum("avoidable_cut");
  const unclear = sum("unclear");
  const failed = sum("failed_hold");
  const earlier = sum("earlier_wholesale");
  const conservativeNet = total(avoidable) - total(failed);
  const summary: ReplaySummary = {
    windowDays,
    events: events.length,
    agreed: sum("agreed").length,
    avoidable: { count: avoidable.length, dollars: total(avoidable) },
    unclear: { count: unclear.length, dollars: total(unclear) },
    failedHolds: { count: failed.length, dollars: total(failed) },
    earlierWholesale: { count: earlier.length, dollars: total(earlier) },
    tooPessimistic: sum("too_pessimistic").length,
    conservativeNet,
    optimisticNet: conservativeNet + total(unclear),
  };
  return { events, summary, calibration: calibrate(events, history, a) };
}

/**
 * The dealer did cut, so Baton's post-cut 14-day sale probability is the prediction to check against
 * whether the car actually sold retail within 14 days.
 */
export function calibrate(events: ReplayEvent[], history: HistoryUnit[], a: Assumptions = DEFAULT_ASSUMPTIONS): Calibration {
  const byVin = new Map(history.map((h) => [h.vin, h]));
  const pts = events.map((e) => {
    const h = byVin.get(e.vin)!;
    const y = h.disposition === "retail" && e.daysToDisposal !== null && e.daysToDisposal <= 14 ? 1 : 0;
    return { p: e.decision.math.pSaleAfterCut, y };
  });
  const edges = [0, 0.2, 0.4, 0.6, 0.8, 1.0001];
  const bins = edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1]!;
    const inBin = pts.filter((x) => x.p >= lo && x.p < hi);
    const mean = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
    return { label: `${Math.round(lo * 100)}–${Math.min(100, Math.round(hi * 100))}%`, n: inBin.length, predicted: mean(inBin.map((x) => x.p)), observed: mean(inBin.map((x) => x.y)) };
  });
  const n = pts.length;
  const meanPredicted = n ? pts.reduce((s, x) => s + x.p, 0) / n : 0;
  const observedRate = n ? pts.reduce((s, x) => s + x.y, 0) / n : 0;
  const brier = n ? pts.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / n : 0;
  const delta = Math.max(-0.1, Math.min(0.1, observedRate - meanPredicted));
  const suggestedBase = Math.round(Math.max(0.05, Math.min(0.6, a.baseSaleProb + delta)) * 100) / 100;
  return { bins, brier, meanPredicted, observedRate, suggestedBase, n };
}
