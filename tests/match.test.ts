import { describe, expect, it } from "vitest";
import { match, scoreUnit, isHoldout, channelEligibility, isContactEligible } from "@/lib/matchEngine";
import { DEFAULT_POLICY } from "@/lib/policy";
import { SEED } from "@/data/seed";
import { NOW, contact, daysAgo, daysAhead, unit } from "./fixtures";

describe("match engine", () => {
  it("is deterministic: same inputs → same output (seed data)", () => {
    const now = new Date(SEED.anchor);
    const a = match(SEED.units, SEED.contacts, now, DEFAULT_POLICY);
    const b = match(structuredClone(SEED.units), structuredClone(SEED.contacts).reverse(), now, DEFAULT_POLICY);
    expect(a.length).toBeGreaterThan(0);
    expect(b).toEqual(a);
  });

  it("scores with PRD weights and emits reason codes", () => {
    const u = unit({ listPrice: 27000 });
    const c = contact({ interest: { ...contact().interest, leaseEndsAt: daysAhead(45) } });
    const s = scoreUnit(u, c, NOW);
    expect(s.score).toBe(100);
    expect(s.reasons).toEqual(["BODY_MATCH", "MAKE_MODEL_MATCH", "BUDGET_FIT", "YEAR_FIT", "MILES_FIT", "LEASE_ENDING"]);
  });

  it("gives 12 for a ±20% budget miss and 0 beyond it", () => {
    const c = contact();
    expect(scoreUnit(unit({ listPrice: 32000 }), c, NOW).reasons).toContain("BUDGET_NEAR"); // 28000×1.2 = 33600
    expect(scoreUnit(unit({ listPrice: 36000 }), c, NOW).reasons).not.toContain("BUDGET_NEAR");
  });

  it("only matches available units at 30+ days and respects the 55 threshold", () => {
    const fresh = unit({ days: 10 });
    const pending = unit({ status: "pending" });
    const weak = unit({ body: "truck", make: "Ford", model: "F-150", listPrice: 45000, year: 2016, miles: 90000 });
    expect(match([fresh, pending, weak], [contact()], NOW)).toEqual([]);
  });

  it("service-only contact is matched but flagged: no SMS, blocked for sales", () => {
    const c = contact({ id: "c-svc", consent: { type: "service_only", source: "Service lane", timestamp: daysAgo(10), disclosureText: "Service only" } });
    const [m] = match([unit()], [c], NOW);
    expect(m).toBeDefined();
    expect(m!.eligibility.sms).toBe(false);
    expect(m!.eligibility.email).toBe(false);
    expect(m!.eligibility.reason).toMatch(/service-only/i);
  });

  it("incomplete written-consent record → email only", () => {
    const c = contact({ consent: { type: "marketing_written", source: "Web", timestamp: null, disclosureText: "" } });
    expect(channelEligibility(c)).toMatchObject({ sms: false, email: true });
  });

  it("excludes opted-out, no-consent and recently-contacted contacts", () => {
    expect(isContactEligible(contact({ suppression: { status: "opted_out" } }), NOW)).toBe(false);
    expect(isContactEligible(contact({ consent: { type: "none", source: "", timestamp: null, disclosureText: "" } }), NOW)).toBe(false);
    expect(isContactEligible(contact({ lastMarketingAt: daysAgo(5) }), NOW)).toBe(false);
    expect(isContactEligible(contact({ lastMarketingAt: daysAgo(14) }), NOW)).toBe(true);
  });

  it("frequency cap: one featured car per contact, best first, rest as alternates", () => {
    const best = unit({ days: 50 });
    // Other makes still pass on body + budget + year + miles (80), so they become alternates.
    const second = unit({ make: "Honda", model: "CR-V", days: 70 });
    const third = unit({ make: "Mazda", model: "CX-5", days: 35 });
    const matches = match([second, third, best], [contact()], NOW);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.vin).toBe(best.vin);
    expect(matches[0]!.alternates.map((a) => a.vin)).toEqual([second.vin, third.vin]); // tie → longest in stock first
  });

  it("holdout ≈ 15% on 1,000 synthetic contacts and is stable", () => {
    let n = 0;
    for (let i = 0; i < 1000; i++) if (isHoldout(`syn-${i}`, "rt-x")) n++;
    expect(n).toBeGreaterThanOrEqual(120);
    expect(n).toBeLessThanOrEqual(180);
    expect(isHoldout("syn-1", "rt-x")).toBe(isHoldout("syn-1", "rt-x"));
  });

  it("L12: never reads anything but stated preferences (extra fields do not change the score)", () => {
    const base = contact();
    const withNoise = { ...base, age: 71, gender: "x", zip: "75201", creditTier: "D" } as unknown as typeof base;
    const u = unit();
    expect(scoreUnit(u, withNoise, NOW)).toEqual(scoreUnit(u, base, NOW));
  });
});
