import type { Rooftop, Unit } from "./types";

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
