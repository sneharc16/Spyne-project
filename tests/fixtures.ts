import type { Contact, Rooftop, Unit } from "@/lib/types";
import { buildVin } from "@/lib/vin";

export const NOW = new Date("2026-11-30T16:00:00.000Z");
export const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
export const daysAhead = (d: number) => new Date(NOW.getTime() + d * 86_400_000).toISOString();

export const ROOFTOP: Rooftop = {
  id: "rt-test", groupId: "g", name: "Test Motors", city: "Dallas", state: "TX", timezone: "America/Chicago",
  docFeeMax: 150, mandatoryAddOns: [{ name: "Window etch", price: 299 }], floorplanAPR: 0.085,
};

let serial = 100000;
export function unit(over: Partial<Unit> & { days?: number } = {}): Unit {
  const { days = 40, ...rest } = over;
  const vin = buildVin("2T3", "ABCDE", 2021, "W", String(serial++));
  return {
    vin, rooftopId: ROOFTOP.id, year: 2021, make: "Toyota", model: "RAV4", trim: "XLE", body: "suv", miles: 38000,
    color: "Silver", colorHex: "#bbb", listPrice: 27000, unitCost: 23600, reconCost: 1100,
    acquiredAt: daysAgo(days), status: "available", statusChangedAt: daysAgo(days),
    priceLadder: [{ day: 30, cut: 500 }, { day: 55, cut: 500 }, { day: 75, cut: 750 }, { day: 90, cut: 1000 }],
    cutsTaken: [], wholesaleEstimate: 22800, rebates: [],
    vinFacts: { owners: 1, serviceRecords: 6, lastServiceAt: daysAgo(60), accidents: 0, features: ["AWD"] },
    media: [], ...rest,
  };
}

export function contact(over: Partial<Contact> = {}): Contact {
  return {
    id: "c-1", rooftopId: ROOFTOP.id, firstName: "Test", lastNameInitial: "T", phoneMasked: "+1 ***-***-0000",
    emailMasked: "t***@example.com", emailUnsubscribed: false, timezone: "America/Chicago",
    interest: {
      bodies: ["suv"], makes: ["Toyota"], models: ["RAV4"], budgetMin: 24000, budgetMax: 28000, yearMin: 2019, maxMiles: 50000,
      lastInquiryAt: daysAgo(60), lastVehicleViewed: "2021 RAV4",
    },
    consent: { type: "marketing_written", source: "Website form", timestamp: daysAgo(300), disclosureText: "I agree to texts." },
    suppression: { status: "active" },
    lastMarketingAt: daysAgo(40),
    ...over,
  };
}
