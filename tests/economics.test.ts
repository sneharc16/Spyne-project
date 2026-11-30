import { describe, expect, it } from "vitest";
import { economics, PRESETS } from "@/lib/economics";
import { liftCI, simulateNetwork } from "@/lib/network";

describe("unit economics (PRD §7)", () => {
  it("base case: ~$3,100 dealer value, ~7.8x ROI, ~50% Spyne margin", () => {
    const e = economics(PRESETS.base);
    expect(e.incrementalSales).toBeCloseTo(0.54, 5);
    expect(e.dealerValue).toBeCloseTo(0.54 * 1700 + 4 * 500 + 200, 5); // 3,118
    expect(Math.round(e.dealerValue / 100) * 100).toBe(3100);
    expect(e.dealerROI).toBeCloseTo(3118 / 399, 3);
    expect(e.spyneMargin).toBeCloseTo(0.4987, 3);
  });
  it("pessimistic case follows the same formulas", () => {
    const e = economics(PRESETS.pessimistic);
    // NOTE: the PRD quotes "~$700"; its own pessimistic inputs give $816 (0.18 × $1,200 + $500 + $100).
    expect(e.dealerValue).toBeCloseTo(0.18 * 1200 + 500 + 100, 5);
    expect(e.spyneMargin).toBeCloseTo(179 / 399, 5);
  });
  it("cuts avoided can't exceed aging units", () => {
    expect(economics({ ...PRESETS.base, cutsAvoided: 40 }).cutsValue).toBe(15 * 500);
  });
});

describe("network lift", () => {
  it("CI that includes zero is not significant", () => {
    expect(liftCI(24, 1000, 18, 1000).significant).toBe(false);
    expect(liftCI(300, 10000, 180, 10000).significant).toBe(true);
  });
  it("simulation is deterministic", () => {
    expect(simulateNetwork()).toEqual(simulateNetwork());
  });
});
