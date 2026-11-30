import type { Assumptions, Decision, DecisionAction, DecisionMath, Rooftop, TransferOption, Unit } from "./types";
import { DECISION_GUARDRAILS, DEFAULT_ASSUMPTIONS, baseSaleProb } from "./policy";
import { daysInStock } from "./matchEngine";
import { money } from "./format";

// Hold / cut / wholesale recommendation with every intermediate exposed (PRD §12.2).
// Deterministic. `reasonLine` comes from templates here, never from an LLM.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round2 = (x: number) => Math.round(x * 100) / 100;

/** Earliest ladder step not yet taken. If its day has passed (e.g. a Hold deferred it), it is due now. */
export function nextLadderStep(unit: Pick<Unit, "priceLadder" | "cutsTaken">) {
  const taken = new Set(unit.cutsTaken.map((c) => c.day));
  return [...unit.priceLadder].sort((a, b) => a.day - b.day).find((s) => !taken.has(s.day)) ?? null;
}

export function computeMath(
  unit: Unit,
  rooftop: Pick<Rooftop, "floorplanAPR">,
  counts: { matched: number; engaged: number },
  now: Date,
  a: Assumptions = DEFAULT_ASSUMPTIONS,
  transfers: Omit<TransferOption, "ev">[] = [],
): DecisionMath {
  const days = daysInStock(unit, now);
  const dailyInterest = (unit.unitCost * rooftop.floorplanAPR) / 365;
  const interestToDate = dailyInterest * days;
  const dailyDep = (unit.listPrice * a.monthlyDepRate) / 30;
  const carryPerDay = dailyInterest + dailyDep;
  const frontGross = unit.listPrice - unit.unitCost - unit.reconCost;
  const pSale14 = clamp(baseSaleProb(unit.body, a) + a.engagedLift * counts.engaged + a.matchedLift * counts.matched, 0, a.pSaleCap);
  const pSaleAfterCut = clamp(pSale14 + a.cutLift, 0, a.pSaleAfterCutCap);
  const step = nextLadderStep(unit);
  const nextCut = step?.cut ?? 0;
  const N = a.horizonDays;

  const evHold = pSale14 * frontGross - N * carryPerDay;
  const evCut = pSaleAfterCut * (frontGross - nextCut) - N * carryPerDay;
  const evWholesale = unit.wholesaleEstimate - unit.unitCost;
  // Transfer (Build 1): nobody at the destination has heard of this car yet, so engaged = 0 there.
  const transferOptions: TransferOption[] = transfers
    .map((t) => {
      const p = clamp(baseSaleProb(unit.body, a) + a.matchedLift * t.buyers, 0, a.pSaleCap);
      return { ...t, ev: Math.round(p * (frontGross - t.cost) - (N + t.transitDays) * carryPerDay) };
    })
    .sort((x, y) => y.ev - x.ev);

  return {
    daysInStock: days,
    dailyInterest: round2(dailyInterest),
    interestToDate: round2(interestToDate),
    monthlyDepRate: a.monthlyDepRate,
    dailyDep: round2(dailyDep),
    carryPerDay: round2(carryPerDay),
    frontGross,
    matched: counts.matched,
    engaged: counts.engaged,
    pSale14: round2(pSale14),
    pSaleAfterCut: round2(pSaleAfterCut),
    horizonDays: N,
    nextCut,
    nextCutDay: step?.day ?? null,
    nextCutInDays: step ? Math.max(0, step.day - days) : null,
    wholesaleEstimate: unit.wholesaleEstimate,
    evHold: Math.round(evHold),
    evCut: Math.round(evCut),
    evWholesale: Math.round(evWholesale),
    transferOptions,
    evTransfer: transferOptions[0]?.ev ?? null,
  };
}

export function holdDaysFor(matched: number, engaged: number): number {
  // PRD: 7 if matched > 0 and engaged = 0; 10–14 if engaged ≥ 1.
  // NOTE: the PRD gives a 10–14 range without a rule; we use 10 for one or two engaged buyers
  // and 14 for three or more (more live conversations justify a longer wait).
  if (engaged >= 3) return 14;
  if (engaged >= 1) return 10;
  return 7;
}

/** Risk score for default sort (PRD §11.2). */
export function riskScore(days: number, engaged: number, nextCutInDays: number | null): number {
  return (days / 90) * 0.5 + (1 - Math.min(engaged, 3) / 3) * 0.3 + (nextCutInDays !== null && nextCutInDays <= 3 ? 0.2 : 0);
}

function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}

function reasonFor(action: DecisionAction, m: DecisionMath, holdDays: number | undefined, guardrails: string[], transfer?: TransferOption): string {
  switch (action) {
    case "hold":
      if (m.engaged > 0)
        return `Hold ${holdDays} days. ${plural(m.engaged, "engaged buyer")}; a cut now gives away ${money(m.nextCut)} you may not need to.`;
      if (m.matched > 0)
        return `Hold ${holdDays} days. ${plural(m.matched, "matched buyer")} to work first; the ${money(m.nextCut)} cut can wait.`;
      return `Hold ${holdDays} days. No CRM buyer yet, but at this margin a ${money(m.nextCut)} cut costs more than it buys.`;
    case "cut":
      if (m.matched === 0) return `Approve the ${money(m.nextCut)} cut. No buyer in your CRM fits this car yet.`;
      return `Approve the ${money(m.nextCut)} cut. It raises the chance of a sale more than it costs.`;
    case "wholesale":
      if (guardrails.includes("never_hold_90"))
        return `Wholesale. Day ${m.daysInStock} with ${plural(m.engaged, "engaged buyer")}; more time costs more than it can earn.`;
      return `Wholesale. Carrying it loses more than the ${money(-m.evWholesale)} wholesale hit.`;
    case "transfer": {
      const t = transfer!;
      const here = m.matched === 0 ? "none here" : `${m.matched} here`;
      return `Transfer to ${t.label}. ${plural(t.buyers, "buyer")} there fit this car (${here}); the move costs ${money(t.cost)} and ${plural(t.transitDays, "day")}.`;
    }
    case "watch":
      return "Watch. Not on the lot as available, so no price decision today.";
  }
}

export function decide(
  unit: Unit,
  rooftop: Pick<Rooftop, "floorplanAPR">,
  counts: { matched: number; engaged: number },
  now: Date,
  a: Assumptions = DEFAULT_ASSUMPTIONS,
  transfers: Omit<TransferOption, "ev">[] = [],
): Decision {
  const math = computeMath(unit, rooftop, counts, now, a, transfers);
  const risk = Math.round(riskScore(math.daysInStock, math.engaged, math.nextCutInDays) * 1000) / 1000;

  if (unit.status !== "available") {
    return { vin: unit.vin, action: "watch", reasonLine: reasonFor("watch", math, undefined, []), guardrails: [], math, risk };
  }

  const options: { action: DecisionAction; ev: number }[] = [
    { action: "hold", ev: math.evHold },
    { action: "cut", ev: math.nextCut > 0 ? math.evCut : Number.NEGATIVE_INFINITY },
    { action: "wholesale", ev: math.evWholesale },
    { action: "transfer", ev: math.evTransfer ?? Number.NEGATIVE_INFINITY },
  ];
  const guardrails: string[] = [];
  const allowed = options.filter((o) => {
    if (o.action === "hold" && math.daysInStock >= DECISION_GUARDRAILS.neverHoldAtDays) {
      guardrails.push("never_hold_90");
      return false;
    }
    if (o.action === "wholesale" && math.engaged >= 1 && math.daysInStock < DECISION_GUARDRAILS.noWholesaleIfEngagedUnderDays) {
      guardrails.push("no_wholesale_engaged_under_60");
      return false;
    }
    if (o.action === "transfer" && math.evTransfer !== null) {
      // A live conversation here beats a theoretical buyer there; and a 90-day car only gets older on a truck.
      if (math.engaged >= 1) {
        guardrails.push("no_transfer_engaged_here");
        return false;
      }
      if (math.daysInStock >= DECISION_GUARDRAILS.neverTransferAtDays) {
        guardrails.push("no_transfer_at_90");
        return false;
      }
    }
    return true;
  });
  // Stable tie-break in option order (hold, cut, wholesale, transfer).
  const best = allowed.reduce((b, o) => (o.ev > b.ev ? o : b));
  const action = best.action;
  const holdDays = action === "hold" ? holdDaysFor(math.matched, math.engaged) : undefined;
  const cutAmount = action === "cut" ? math.nextCut : undefined;
  const transfer = action === "transfer" ? math.transferOptions[0] : undefined;

  return {
    vin: unit.vin,
    action,
    holdDays,
    cutAmount,
    transfer,
    reasonLine: reasonFor(action, math, holdDays, guardrails, transfer),
    guardrails,
    math,
    risk,
  };
}
