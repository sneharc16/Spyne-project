import { describe, expect, it } from "vitest";
import { bidCeiling, buyList, serviceOpportunities } from "@/lib/sourcing";
import { mediaScore, reshootAdvice, segmentViews } from "@/lib/media";
import { SEED } from "@/data/seed";
import type { Contact } from "@/lib/types";
import { NOW, ROOFTOP, contact, daysAgo, daysAhead, unit } from "./fixtures";

const want = (id: string, over: Partial<Contact["interest"]> = {}, extra: Partial<Contact> = {}) =>
  contact({ id, interest: { ...contact().interest, bodies: ["suv"], makes: ["Honda"], models: ["CR-V"], budgetMin: 25000, budgetMax: 30000, yearMin: 2020, maxMiles: 45000, ...over }, ...extra });

describe("buy list", () => {
  const rav4 = unit({ listPrice: 27000 }); // a Toyota SUV, no CR-V on the lot
  it("counts buyers asking for a model none of the lot carries", () => {
    const [c] = buyList([rav4], [want("a"), want("b"), want("c")], [ROOFTOP], NOW);
    expect(c).toMatchObject({ label: "Honda CR-V", askedGap: 3, rooftopId: ROOFTOP.id });
  });
  it("is not a gap when the model is on the lot", () => {
    const crv = unit({ make: "Honda", model: "CR-V" });
    expect(buyList([crv], [want("a"), want("b"), want("c")], [ROOFTOP], NOW)).toEqual([]);
  });
  it("strong gap = buyers for whom nothing on the lot clears the match threshold", () => {
    // Picky buyers (newer, fewer miles, no timing) can't take the RAV4; flexible ones can.
    const picky = (id: string) => want(id, { yearMin: 2023, maxMiles: 20000, lastInquiryAt: daysAgo(5) });
    const [c] = buyList([rav4], [want("a"), want("b"), picky("c"), picky("d")], [ROOFTOP], NOW);
    expect(c!.askedGap).toBe(4);
    expect(c!.strongGap).toBe(2);
  });
  it("hides clusters under 3 buyers and ignores opted-out or sales-suppressed contacts", () => {
    expect(buyList([rav4], [want("a"), want("b")], [ROOFTOP], NOW)).toEqual([]);
    const out = buyList([rav4], [want("a"), want("b"), want("c", {}, { suppression: { status: "opted_out" } })], [ROOFTOP], NOW);
    expect(out).toEqual([]);
  });
  it("bid ceiling = median budget − recon − target gross − 30 days of carry", () => {
    const { ceiling, carry30 } = bidCeiling(27500, 0.085);
    const cost = 27500 - 1000 - 2000;
    expect(carry30).toBe(Math.round(30 * ((cost * 0.085) / 365 + (27500 * 0.015) / 30)));
    expect(ceiling).toBe(Math.floor((cost - carry30) / 100) * 100);
  });
  it("seed: Dallas has a CR-V gap and Sacramento a Prius gap with no substitute", () => {
    const k = buyList(SEED.units, SEED.contacts, SEED.rooftops, new Date(SEED.anchor));
    expect(k.find((c) => c.rooftopId === "rt-dal" && c.model === "CR-V")!.askedGap).toBeGreaterThanOrEqual(5);
    expect(k.find((c) => c.rooftopId === "rt-sac" && c.model === "Prius")!.strongGap).toBeGreaterThanOrEqual(2);
  });
});

describe("service lane", () => {
  const rav4 = unit({ listPrice: 27000 });
  const buyers = [want("a"), want("b"), want("c")];
  const owner = (visitInDays: number, miles = 28000, year = 2021) => contact({
    id: "svc", consent: { type: "service_only", source: "Service lane", timestamp: daysAgo(100), disclosureText: "Service only" },
    ownedVehicle: { year, make: "Honda", model: "CR-V", body: "suv", miles, nextServiceAt: daysAhead(visitInDays) },
  });
  it("flags a service customer whose car is on the buy list, with a visit inside 30 days", () => {
    const clusters = buyList([rav4], buyers, [ROOFTOP], NOW);
    const [o] = serviceOpportunities([owner(4)], clusters, NOW);
    expect(o).toMatchObject({ daysToVisit: 4, cluster: { label: "Honda CR-V" } });
    expect(o!.offerCeiling).toBeLessThanOrEqual(clusters[0]!.bidCeiling + 500);
  });
  it("needs a visit within 30 days, and a car the buyers would accept", () => {
    const clusters = buyList([rav4], buyers, [ROOFTOP], NOW);
    expect(serviceOpportunities([owner(31)], clusters, NOW)).toEqual([]);
    expect(serviceOpportunities([owner(-1)], clusters, NOW)).toEqual([]);
    expect(serviceOpportunities([owner(4, 90000)], clusters, NOW)).toEqual([]); // over the buyers' mileage limit
    expect(serviceOpportunities([owner(4, 20000, 2016)], clusters, NOW)).toEqual([]); // older than they'd take
  });
  it("produces tasks, never messages (no draft, no Guard call)", () => {
    const [o] = serviceOpportunities([owner(4)], buyList([rav4], buyers, [ROOFTOP], NOW), NOW);
    expect(Object.keys(o!).sort()).toEqual(["cluster", "contact", "daysToVisit", "mileageAdjustment", "offerCeiling"]);
  });
  it("seed: Rosa (service-only) and her 2021 CR-V are an opportunity", () => {
    const now = new Date(SEED.anchor);
    const opps = serviceOpportunities(SEED.contacts, buyList(SEED.units, SEED.contacts, SEED.rooftops, now), now);
    expect(opps.find((o) => o.contact.id === "c-rav4-7")?.cluster.model).toBe("CR-V");
  });
});

describe("Studio reshoot flag", () => {
  const weak = { photoCount: 12, hasInterior: false, has360: false, consistentBackground: false, shotAt: daysAgo(40) };
  it("media score: photos 40 + interior 20 + 360 15 + background 25", () => {
    expect(mediaScore({ ...weak, photoCount: 30, hasInterior: true, has360: true, consistentBackground: true })).toBe(100);
    expect(mediaScore(weak)).toBe(16);
  });
  const base = { unit: unit({ mediaQuality: weak, vdpViews7d: 30 }), days: 50, nextCutInDays: 3, contacted: 0, engaged: 0, segmentMedian: 120 };
  it("flags weak media + weak response + a cut due within 7 days", () => {
    expect(reshootAdvice(base)?.reasons[0]).toMatch(/30 listing views this week vs 120/);
  });
  it("needs every condition", () => {
    expect(reshootAdvice({ ...base, unit: unit({ mediaQuality: { ...weak, photoCount: 30, hasInterior: true, consistentBackground: true }, vdpViews7d: 30 }) })).toBeNull(); // score 85
    expect(reshootAdvice({ ...base, unit: unit({ mediaQuality: weak, vdpViews7d: 200 }) })).toBeNull(); // traffic fine
    expect(reshootAdvice({ ...base, nextCutInDays: 12 })).toBeNull(); // no cut imminent
    expect(reshootAdvice({ ...base, days: 20 })).toBeNull(); // not aging
    expect(reshootAdvice({ ...base, unit: unit({ mediaQuality: weak, vdpViews7d: 30, reshootRequestedAt: daysAgo(1) }) })).toBeNull(); // already booked
  });
  it("contacted buyers who never reply also count as weak response", () => {
    const u = unit({ mediaQuality: weak, vdpViews7d: 500 });
    expect(reshootAdvice({ ...base, unit: u, contacted: 3, engaged: 0 })?.reasons).toEqual(["3 buyers contacted, none replied"]);
  });
  it("segment benchmark is the median per body type", () => {
    const m = segmentViews([unit({ vdpViews7d: 10 }), unit({ vdpViews7d: 50 }), unit({ vdpViews7d: 90 })]);
    expect(m.get("suv")).toBe(50);
  });
});
