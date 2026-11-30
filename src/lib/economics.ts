// Unit economics (PRD §7). Formulas exactly as specified; presets are the internal-debate cases.

export interface EconInputs {
  contacts: number; // consented dormant contacts reachable / month
  conv: number; // attributed conversion per contact / month
  incrementalShare: number;
  gross: number; // front + F&I per incremental sale
  agingUnits: number; // context: cuts avoided can't exceed aging units
  cutsAvoided: number;
  cutSize: number;
  interestSaved: number;
  price: number; // Baton price to dealer, per rooftop / month
  cogs: number; // Spyne COGS per rooftop / month
}

export const PRESETS: Record<"base" | "pessimistic", EconInputs> = {
  base: { contacts: 1500, conv: 0.0006, incrementalShare: 0.6, gross: 1700, agingUnits: 15, cutsAvoided: 4, cutSize: 500, interestSaved: 200, price: 399, cogs: 200 },
  pessimistic: { contacts: 1500, conv: 0.0003, incrementalShare: 0.4, gross: 1200, agingUnits: 15, cutsAvoided: 1, cutSize: 500, interestSaved: 100, price: 399, cogs: 220 },
};

export function economics(i: EconInputs) {
  const incrementalSales = i.contacts * i.conv * i.incrementalShare;
  const cuts = Math.min(i.cutsAvoided, i.agingUnits);
  const salesValue = incrementalSales * i.gross;
  const cutsValue = cuts * i.cutSize;
  const dealerValue = salesValue + cutsValue + i.interestSaved;
  const dealerROI = i.price > 0 ? dealerValue / i.price : 0;
  const spyneMargin = i.price > 0 ? (i.price - i.cogs) / i.price : 0;
  return { incrementalSales, salesValue, cutsValue, dealerValue, dealerROI, spyneMargin };
}
