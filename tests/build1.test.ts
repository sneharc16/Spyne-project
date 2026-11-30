import { describe, expect, it } from "vitest";
import { haversineMiles, transferPlan, transferQuote } from "@/lib/transfer";
import { decide, computeMath } from "@/lib/decisionEngine";
import { totalPrice, formerPrice, priceHistory } from "@/lib/pricing";
import { newlyInBudget, priceDropDraft } from "@/lib/priceDrop";
import { check } from "@/lib/guard";
import { SEED } from "@/data/seed";
import { buildVin } from "@/lib/vin";
import type { Rooftop } from "@/lib/types";
import { NOW, ROOFTOP, contact, daysAgo, unit } from "./fixtures";

const DAL: Rooftop = { ...ROOFTOP, id: "dal", city: "Dallas", lat: 32.7767, lng: -96.797 };
const FTW: Rooftop = { ...ROOFTOP, id: "ftw", city: "Fort Worth", lat: 32.7555, lng: -97.3308, mandatoryAddOns: [] };
const SAC: Rooftop = { ...ROOFTOP, id: "sac", city: "Sacramento", state: "CA", lat: 38.5816, lng: -121.4944, timezone: "America/Los_Angeles", docFeeMax: 85, mandatoryAddOns: [] };

describe("transfer quotes", () => {
  it("Dallas → Fort Worth is ~31 straight-line miles, one day, about $125", () => {
    expect(haversineMiles({ lat: DAL.lat!, lng: DAL.lng! }, { lat: FTW.lat!, lng: FTW.lng! })).toBeCloseTo(31, 0);
    expect(transferQuote(DAL, FTW)).toEqual({ roadMiles: 37, cost: 126, transitDays: 1 });
  });
  it("Dallas → Sacramento is a multi-day, four-figure move", () => {
    const q = transferQuote(DAL, SAC)!;
    expect(q.cost).toBeGreaterThan(1400);
    expect(q.transitDays).toBeGreaterThanOrEqual(4);
  });
  it("destination price uses the destination store's fees (L6 is per store)", () => {
    const u = unit({ listPrice: 21495 });
    expect(totalPrice(u, DAL)).toBe(21495 + 150 + 299);
    expect(totalPrice(u, FTW)).toBe(21495 + 150);
  });
});

describe("cross-store buyers", () => {
  const accord = unit({ rooftopId: "dal", make: "Honda", model: "Accord", body: "sedan", listPrice: 21500, year: 2019, miles: 46000, days: 34 });
  const fan = (id: string) => contact({ id, rooftopId: "ftw", interest: { ...contact().interest, bodies: ["sedan"], makes: ["Honda"], models: ["Accord"], budgetMin: 19000, budgetMax: 22000, yearMin: 2018, maxMiles: 60000 } });

  it("counts buyers at other stores in the group", () => {
    const plan = transferPlan([accord], [fan("a"), fan("b")], [DAL, FTW], NOW);
    expect(plan.get(accord.vin)).toEqual([{ rooftopId: "ftw", label: "Fort Worth", buyers: 2, roadMiles: 37, cost: 126, transitDays: 1 }]);
  });
  it("ignores buyers already well served by their own store's lot", () => {
    const localAccord = unit({ rooftopId: "ftw", make: "Honda", model: "Accord", body: "sedan", listPrice: 21000, year: 2020, miles: 30000, days: 5 });
    const plan = transferPlan([accord, localAccord], [fan("a")], [DAL, FTW], NOW);
    expect(plan.get(accord.vin)).toBeUndefined();
  });
  it("ignores stores in other groups and opted-out buyers", () => {
    const other = { ...FTW, groupId: "someone-else" };
    expect(transferPlan([accord], [fan("a")], [DAL, other], NOW).size).toBe(0);
    expect(transferPlan([accord], [{ ...fan("a"), suppression: { status: "opted_out" } }], [DAL, FTW], NOW).size).toBe(0);
  });
});

describe("transfer decision", () => {
  const opt = { rooftopId: "ftw", label: "Fort Worth", buyers: 6, roadMiles: 37, cost: 126, transitDays: 1 };
  const u = unit({ days: 34, listPrice: 21495, unitCost: 19000, reconCost: 900, wholesaleEstimate: 18200, cutsTaken: [{ day: 30, cut: 500 }] });

  it("prices the transfer: p(dest) × (gross − cost) − (14 + transit) × carry", () => {
    const m = computeMath(u, DAL, { matched: 2, engaged: 0 }, NOW, undefined, [opt]);
    const p = 0.2 + 0.04 * 6;
    expect(m.evTransfer).toBe(Math.round(p * (m.frontGross - 126) - 15 * (((19000 * 0.085) / 365) + (21495 * 0.015) / 30)));
  });
  it("recommends Transfer when it has the best EV", () => {
    const d = decide(u, DAL, { matched: 2, engaged: 0 }, NOW, undefined, [opt]);
    expect(d.action).toBe("transfer");
    expect(d.transfer?.rooftopId).toBe("ftw");
    expect(d.reasonLine).toBe("Transfer to Fort Worth. 6 buyers there fit this car (2 here); the move costs $126 and 1 day.");
  });
  it("never transfers a car with an engaged buyer here", () => {
    const d = decide(u, DAL, { matched: 2, engaged: 1 }, NOW, undefined, [opt]);
    expect(d.action).not.toBe("transfer");
    expect(d.guardrails).toContain("no_transfer_engaged_here");
  });
  it("never transfers at 90+ days", () => {
    const old = unit({ days: 92, listPrice: 21495, unitCost: 19000, reconCost: 900, cutsTaken: [{ day: 30, cut: 500 }, { day: 55, cut: 500 }, { day: 75, cut: 750 }] });
    const d = decide(old, DAL, { matched: 0, engaged: 0 }, NOW, undefined, [{ ...opt, buyers: 15 }]);
    expect(d.action).not.toBe("transfer");
    expect(d.guardrails).toContain("no_transfer_at_90");
  });
  it("seed: the Dallas Accord goes to Fort Worth; nothing is ever recommended to or from Sacramento", () => {
    const now = new Date(SEED.anchor);
    const plan = transferPlan(SEED.units, SEED.contacts, SEED.rooftops, now);
    const accord = SEED.units.find((x) => x.model === "Accord" && x.rooftopId === "rt-dal")!;
    const rt = (id: string) => SEED.rooftops.find((r) => r.id === id)!;
    expect(decide(accord, rt("rt-dal"), { matched: 2, engaged: 0 }, now, undefined, plan.get(accord.vin)).transfer?.rooftopId).toBe("rt-ftw");
    // Sacramento may show up as an option (priced honestly, 1,700 miles away) but never wins.
    for (const u of SEED.units.filter((x) => plan.has(x.vin))) {
      const d = decide(u, rt(u.rooftopId), { matched: 0, engaged: 0 }, now, undefined, plan.get(u.vin));
      if (d.action === "transfer") expect([u.rooftopId, d.transfer?.rooftopId]).not.toContain("rt-sac");
    }
  });
});

describe("price history and price-drop alerts", () => {
  const acquiredAt = daysAgo(60);
  const cutAt = daysAgo(30); // prior price stood 30 days
  const u = unit({ acquiredAt, listPrice: 26495, cutsTaken: [{ day: 30, cut: 500, at: cutAt }] });

  it("reconstructs the list-price history from cuts", () => {
    expect(priceHistory(u)).toEqual([{ price: 26995, from: acquiredAt }, { price: 26495, from: cutAt }]);
    expect(formerPrice(u)).toMatchObject({ price: 26995, stoodDays: 30 });
  });

  it("finds buyers the cut brought into their budget band", () => {
    const inNow = contact({ id: "in", interest: { ...contact().interest, budgetMin: 22000, budgetMax: 24100 } }); // ×1.1 = 26,510
    const already = contact({ id: "already", interest: { ...contact().interest, budgetMax: 28000 } });
    const tooFar = contact({ id: "far", interest: { ...contact().interest, budgetMax: 20000 } });
    expect(newlyInBudget(u, 26995, [inNow, already, tooFar], NOW).map((c) => c.id)).toEqual(["in"]);
  });

  const send = (x: typeof u, rooftop: Rooftop) =>
    check(priceDropDraft(x, contact(), false), { contact: contact(), rooftop, channel: "sms", now: new Date("2026-12-01T17:00:00Z"), inventoryFeed: () => x });

  it("L14: a former price that stood 28+ days may be shown as 'down from'", () => {
    const r = send(u, DAL);
    expect(r.action).toBe("send");
    expect(r.finalText).toContain("down from $27,444"); // former total = 26,995 + 150 + 299
    expect(r.checks.find((c) => c.rule === "L14")).toMatchObject({ pass: true });
  });
  it("L14: a former price that stood under 28 days is removed and the message rewritten", () => {
    const quick = unit({ acquiredAt: daysAgo(40), listPrice: 26495, cutsTaken: [{ day: 30, cut: 500, at: daysAgo(30) }] }); // stood 10 days
    const r = send(quick, DAL);
    expect(r.action).toBe("rewrite");
    expect(r.finalText).not.toContain("down from");
    expect(r.finalText).toContain("$26,944 plus tax, title and registration");
    expect(r.checks.find((c) => c.rule === "L14")?.detail).toMatch(/stood 10 days/);
  });
  it("L14: in California the former price must be within the last 90 days (§17501)", () => {
    const stale = unit({ acquiredAt: daysAgo(160), listPrice: 26495, cutsTaken: [{ day: 60, cut: 500, at: daysAgo(100) }] });
    const r = send(stale, SAC);
    expect(r.finalText).not.toContain("down from");
    expect(r.checks.find((c) => c.rule === "L14")?.detail).toMatch(/CA §17501/);
    expect(send(stale, DAL).finalText).toContain("down from"); // Texas: duration rule only
  });
  it("L14: no cut on record means no comparison", () => {
    const r = send(unit({ vin: buildVin("2T3", "ZZZZZ", 2021, "W", "777777") }), DAL);
    expect(r.finalText).not.toContain("down from");
  });
});
