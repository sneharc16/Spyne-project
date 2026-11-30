import type { ISODate, Rooftop, Unit } from "./types";
import { DAY_MS } from "./time";

// L6 (FTC Sept 2026 FAQ; CA CARS Act): the advertised/quoted price is the full price any buyer
// can pay, excluding only government charges. Conditional rebates are NEVER subtracted.
export function totalPrice(unit: Pick<Unit, "listPrice">, rooftop: Pick<Rooftop, "docFeeMax" | "mandatoryAddOns">): number {
  const addOns = rooftop.mandatoryAddOns.reduce((s, a) => s + a.price, 0);
  return unit.listPrice + rooftop.docFeeMax + addOns;
}

export function priceBreakdown(unit: Pick<Unit, "listPrice">, rooftop: Pick<Rooftop, "docFeeMax" | "mandatoryAddOns">) {
  return [
    { label: "List price", amount: unit.listPrice },
    { label: "Doc fee (max)", amount: rooftop.docFeeMax },
    ...rooftop.mandatoryAddOns.map((a) => ({ label: `${a.name} (mandatory)`, amount: a.price })),
  ];
}

/**
 * List-price history reconstructed from acquisition and the cuts taken (for L14 "was / now" claims).
 * Each entry is a price and the time it took effect; the last entry is the current price.
 */
export function priceHistory(unit: Pick<Unit, "listPrice" | "cutsTaken" | "acquiredAt">): { price: number; from: ISODate }[] {
  const cuts = [...unit.cutsTaken]
    .map((c) => ({ cut: c.cut, at: c.at ?? new Date(Date.parse(unit.acquiredAt) + c.day * DAY_MS).toISOString() }))
    .sort((a, b) => (a.at < b.at ? -1 : 1));
  let price = unit.listPrice + cuts.reduce((s, c) => s + c.cut, 0);
  const out = [{ price, from: unit.acquiredAt }];
  for (const c of cuts) {
    price -= c.cut;
    out.push({ price, from: c.at });
  }
  return out;
}

/** The list price immediately before the latest cut, how long it stood, and when it ended. */
export function formerPrice(unit: Pick<Unit, "listPrice" | "cutsTaken" | "acquiredAt">) {
  const h = priceHistory(unit);
  if (h.length < 2) return null;
  const prev = h[h.length - 2]!;
  const last = h[h.length - 1]!;
  return { price: prev.price, stoodDays: Math.floor((Date.parse(last.from) - Date.parse(prev.from)) / DAY_MS), endedAt: last.from };
}
