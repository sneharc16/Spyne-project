import type { Assumptions, BodyType } from "./types";

// All tunable numbers live here (PRD §12). Code paths read only from this file.

export const MATCH_WEIGHTS = {
  body: 25,
  makeModel: 20,
  budgetTight: 25, // list price within stated band ±10%
  budgetLoose: 12, // within ±20%
  year: 10,
  miles: 10,
  timing: 10, // lease ends within 90 days, or inquiry 30–180 days ago
} as const;

export interface Policy {
  weights: typeof MATCH_WEIGHTS;
  matchThreshold: number;
  agingMinDays: number;
  contactCooldownDays: number; // L5 frequency: 1 marketing touch / 14 days
  holdoutPercent: number;
  leaseWindowDays: number;
  inquiryWindow: [number, number];
  alternatesPerMatch: number;
}

export const DEFAULT_POLICY: Policy = {
  weights: MATCH_WEIGHTS,
  matchThreshold: 55,
  agingMinDays: 30,
  contactCooldownDays: 14,
  holdoutPercent: 15,
  leaseWindowDays: 90,
  inquiryWindow: [30, 180],
  alternatesPerMatch: 2,
};

// Decision-engine estimates (PRD §12.2). Every one is labelled "estimate" in the UI.
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  monthlyDepRate: 0.015,
  baseSaleProb: 0.2,
  engagedLift: 0.15,
  matchedLift: 0.04,
  cutLift: 0.15,
  pSaleCap: 0.8,
  pSaleAfterCutCap: 0.9,
  horizonDays: 14,
};

// PRD: pSale14 = base(segment) + … ; base default 0.2. No per-segment calibration data yet,
// so every segment uses the default until Spyne network data exists (PRD §17).
export function baseSaleProb(_body: BodyType, a: Assumptions): number {
  return a.baseSaleProb;
}

export const DECISION_GUARDRAILS = {
  neverHoldAtDays: 90,
  noWholesaleIfEngagedUnderDays: 60,
  neverTransferAtDays: 90,
} as const;

// Store-to-store transfer (Build 1). Estimates: a carrier-quote proxy, not a quote.
export const TRANSFER = {
  roadFactor: 1.2, // straight-line miles → road miles
  baseCost: 95,
  perMile: 0.85,
  milesPerDay: 450,
} as const;

// L14 former-price ("was / now") claims. FTC 16 CFR 233.1: the former price must have been offered
// for a reasonably substantial period (policy: 28 days). CA Bus. & Prof. Code §17501: it must have
// been the prevailing price within the 3 months before the ad. Counsel to confirm per state.
export const FORMER_PRICE = { minDays: 28, caRecencyDays: 90 } as const;

// Buy list (Build 2). Estimates for the bid ceiling; clusters under minClusterSize stay hidden.
export const SOURCING = {
  reconEstimate: 1000,
  targetFrontGross: 2000,
  carryDays: 30,
  minClusterSize: 3,
  serviceWindowDays: 30,
  milesPerYear: 12000,
  perThousandMiles: 100,
} as const;

// Studio reshoot flag (Build 2).
export const MEDIA = { reshootBelow: 70, targetPhotos: 30, cutWithinDays: 7, contactedWithoutReply: 3 } as const;

// Compliance windows (PRD §8).
export const QUIET_HOURS = { startHour: 9, endHour: 20 } as const; // send 09:00–20:00 local
export const RETENTION_YEARS = 2; // L7
export const PRICE_SUFFIX = "plus tax, title and registration";
export const STOP_FOOTER = "Reply STOP to opt out.";
