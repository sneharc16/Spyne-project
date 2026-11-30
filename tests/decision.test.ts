import { describe, expect, it } from "vitest";
import { computeMath, decide, holdDaysFor, riskScore } from "@/lib/decisionEngine";
import { DEFAULT_ASSUMPTIONS } from "@/lib/policy";
import { NOW, ROOFTOP, unit } from "./fixtures";

describe("decision engine", () => {
  it("a 95-day unit is never Hold, even when Hold has the best EV", () => {
    // Tiny gross makes Hold the max-EV option; the guardrail must override it.
    const u = unit({ days: 95, listPrice: 20000, unitCost: 19000, reconCost: 800, wholesaleEstimate: 15000,
      cutsTaken: [{ day: 30, cut: 500 }, { day: 55, cut: 500 }, { day: 75, cut: 750 }] });
    const m = computeMath(u, ROOFTOP, { matched: 3, engaged: 2 }, NOW);
    expect(m.evHold).toBeGreaterThan(m.evCut);
    const d = decide(u, ROOFTOP, { matched: 3, engaged: 2 }, NOW);
    expect(d.action).not.toBe("hold");
    expect(d.guardrails).toContain("never_hold_90");
  });

  it("a unit with an engaged buyer under 60 days is never Wholesale", () => {
    // Underwater car where wholesale has the best EV.
    const u = unit({ days: 45, listPrice: 20000, unitCost: 21500, reconCost: 900, wholesaleEstimate: 21400 });
    const m = computeMath(u, ROOFTOP, { matched: 1, engaged: 1 }, NOW);
    expect(m.evWholesale).toBeGreaterThan(Math.max(m.evHold, m.evCut));
    const d = decide(u, ROOFTOP, { matched: 1, engaged: 1 }, NOW);
    expect(d.action).not.toBe("wholesale");
    expect(d.guardrails).toContain("no_wholesale_engaged_under_60");
    // Same car with no engaged buyer may go to wholesale.
    expect(decide(u, ROOFTOP, { matched: 0, engaged: 0 }, NOW).action).toBe("wholesale");
  });

  it("math fields follow the PRD formulas exactly", () => {
    const u = unit({ days: 52, listPrice: 26995, unitCost: 23600, reconCost: 1100, wholesaleEstimate: 22900,
      cutsTaken: [{ day: 30, cut: 500 }] });
    const m = computeMath(u, ROOFTOP, { matched: 4, engaged: 2 }, NOW);
    const dailyInterest = (23600 * 0.085) / 365;
    const dailyDep = (26995 * 0.015) / 30;
    expect(m.daysInStock).toBe(52);
    expect(m.dailyInterest).toBeCloseTo(dailyInterest, 2);
    expect(m.interestToDate).toBeCloseTo(dailyInterest * 52, 1);
    expect(m.dailyDep).toBeCloseTo(dailyDep, 2);
    expect(m.carryPerDay).toBeCloseTo(dailyInterest + dailyDep, 2);
    expect(m.frontGross).toBe(26995 - 23600 - 1100);
    expect(m.pSale14).toBeCloseTo(0.2 + 0.15 * 2 + 0.04 * 4, 5);
    expect(m.pSaleAfterCut).toBeCloseTo(0.81, 5);
    expect(m.nextCut).toBe(500);
    expect(m.nextCutInDays).toBe(3);
    expect(m.evHold).toBe(Math.round(0.66 * 2295 - 14 * (dailyInterest + dailyDep)));
    expect(m.evCut).toBe(Math.round(0.81 * (2295 - 500) - 14 * (dailyInterest + dailyDep)));
    expect(m.evWholesale).toBe(22900 - 23600);
  });

  it("recommends Hold 10 days with the PRD reason line for the demo shape", () => {
    const u = unit({ days: 52, listPrice: 26995, unitCost: 23600, reconCost: 1100, cutsTaken: [{ day: 30, cut: 500 }] });
    const d = decide(u, ROOFTOP, { matched: 4, engaged: 2 }, NOW);
    expect(d.action).toBe("hold");
    expect(d.holdDays).toBe(10);
    expect(d.reasonLine).toBe("Hold 10 days. 2 engaged buyers; a cut now gives away $500 you may not need to.");
  });

  it("caps sale probability at 0.8 / 0.9", () => {
    const m = computeMath(unit(), ROOFTOP, { matched: 20, engaged: 9 }, NOW);
    expect(m.pSale14).toBe(DEFAULT_ASSUMPTIONS.pSaleCap);
    expect(m.pSaleAfterCut).toBe(DEFAULT_ASSUMPTIONS.pSaleAfterCutCap);
  });

  it("hold days: 7 with matches and no engagement, 10–14 with engagement", () => {
    expect(holdDaysFor(3, 0)).toBe(7);
    expect(holdDaysFor(3, 1)).toBe(10);
    expect(holdDaysFor(5, 3)).toBe(14);
  });

  it("non-available units are Watch", () => {
    expect(decide(unit({ status: "pending" }), ROOFTOP, { matched: 0, engaged: 0 }, NOW).action).toBe("watch");
  });

  it("risk score follows §11.2", () => {
    expect(riskScore(90, 0, 2)).toBeCloseTo(0.5 + 0.3 + 0.2, 5);
    expect(riskScore(45, 3, 10)).toBeCloseTo(0.25, 5);
  });
});
