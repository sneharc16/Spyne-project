import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCsv, toRecords } from "@/lib/csv";
import { importContacts, importHistory, type HistoryUnit } from "@/lib/importers";
import { calibrate, replay } from "@/lib/replay";
import { consentReport } from "@/lib/consentReport";
import { generateSamples } from "../scripts/samples";
import { buildVin } from "@/lib/vin";
import { contact } from "./fixtures";

describe("CSV parser", () => {
  it("handles quotes, embedded commas and newlines, escaped quotes, BOM and CRLF", () => {
    const text = '﻿a,b,c\r\n1,"two, too","say ""hi""\nthere"\r\n\r\n4,5,6\n';
    expect(parseCsv(text)).toEqual([["a", "b", "c"], ["1", "two, too", 'say "hi"\nthere'], ["4", "5", "6"]]);
  });
  it("normalises headers through aliases", () => {
    const { headers } = toRecords("Stock VIN,Date In Stock,Original Price\nX,Y,Z\n", { stock_vin: "vin", date_in_stock: "acquired_at", original_price: "initial_list" });
    expect(headers).toEqual(["vin", "acquired_at", "initial_list"]);
  });
});

describe("importers", () => {
  const vin = buildVin("2T3", "ABCDE", 2021, "W", "123456");
  it("imports inventory history and reports bad rows without failing the file", () => {
    const csv = [
      "vin,year,make,model,trim,body,miles,acquired_at,initial_list,unit_cost,recon_cost,price_events,disposition,disposed_at,buyer_contact_id",
      `${vin},2021,Toyota,RAV4,XLE,SUV,38000,2026-09-01,"$27,495",23600,1100,2026-10-01:500;2026-10-26:500,sold,2026-11-02,c-1`,
      "NOTAVIN,2021,Toyota,RAV4,XLE,suv,38000,2026-09-01,27495,23600,1100,,in_stock,,",
      `${vin},2021,Toyota,RAV4,XLE,suv,38000,2026-09-01,27495,23600,1100,oct-1:500,in_stock,,`,
    ].join("\n");
    const r = importHistory(csv);
    expect(r.total).toBe(3);
    expect(r.units).toHaveLength(1);
    expect(r.units[0]).toMatchObject({ initialList: 27495, body: "suv", disposition: "retail", buyerContactId: "c-1" });
    expect(r.units[0]!.priceEvents.map((e) => e.cut)).toEqual([500, 500]);
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([[2, "vin"], [3, "price_events"]]);
  });
  it("masks PII on import: last-4 phone, masked email, one-way phone hash, nothing raw kept", () => {
    const csv = "customer_id,first_name,last_name,mobile,email_address,consent,consent_source,consent_date,disclosure,bodies,makes,budget_max\n" +
      "c-9,Dana,Smith,(214) 555-0187,dana.smith@example.com,written,Web form,2026-01-05,I agree,suv,Toyota,30000\n";
    const [c] = importContacts(csv).contacts;
    expect(c).toMatchObject({ phoneMasked: "+1 ***-***-0187", emailMasked: "d***@example.com", lastNameInitial: "S", consent: { type: "marketing_written" } });
    expect(c!.phoneHash).toMatch(/^\d+$/);
    expect(JSON.stringify(c)).not.toMatch(/555-0187|dana\.smith|Smith/);
  });
});

describe("90-day replay", () => {
  const t = "2026-11-01T00:00:00.000Z";
  const plus = (d: number) => new Date(Date.parse(t) + d * 86_400_000).toISOString();
  const today = new Date(plus(30));
  const buyer = contact({ id: "buyer", interest: { ...contact().interest, budgetMin: 20000, budgetMax: 23000, lastInquiryAt: plus(-40) } });
  // Thin gross (≈$900) so Hold beats the $500 cut when a buyer is matched.
  const car = (over: Partial<HistoryUnit> = {}): HistoryUnit => ({
    vin: buildVin("2T3", "ABCDE", 2021, "W", String(100000 + Math.floor(Math.random() * 1e5))), year: 2021, make: "Toyota", model: "RAV4", trim: "XLE",
    body: "suv", miles: 38000, acquiredAt: plus(-52), initialList: 22000, unitCost: 20500, reconCost: 600,
    priceEvents: [{ at: t, cut: 500 }], disposition: "retail", disposedAt: plus(5), buyerContactId: "buyer", ...over,
  });
  const run = (h: HistoryUnit, contacts = [buyer]) => replay({ history: [h], contacts, rooftop: { floorplanAPR: 0.085 }, today }).events[0]!;

  it("avoidable cut: Baton holds, and the car sells inside the hold to a buyer Baton had matched", () => {
    const e = run(car());
    expect(e.decision.action).toBe("hold");
    expect(e.matched).toBe(1);
    expect(e).toMatchObject({ verdict: "avoidable_cut", value: 500 });
  });
  it("unclear: sold inside the hold to someone Baton hadn't matched", () => {
    expect(run(car({ buyerContactId: "walk-in" })).verdict).toBe("unclear");
  });
  it("failed hold: not sold inside the hold; cost = hold days × carry", () => {
    const e = run(car({ disposedAt: plus(20) }));
    expect(e.verdict).toBe("failed_hold");
    expect(e.value).toBe(Math.round((e.decision.holdDays ?? 0) * e.decision.math.carryPerDay));
  });
  it("agreed: with a healthy gross Baton would also have cut", () => {
    expect(run(car({ initialList: 25000 })).verdict).toBe("agreed");
  });
  it("no look-ahead: a buyer who first inquired after the decision date is not counted", () => {
    const late = { ...buyer, interest: { ...buyer.interest, lastInquiryAt: plus(2) } };
    const e = run(car(), [late]);
    expect(e.matched).toBe(0);
    expect(e.verdict).not.toBe("avoidable_cut");
  });
  it("ignores cuts outside the window; conservative net ≤ optimistic net", () => {
    const old = car({ priceEvents: [{ at: plus(-200), cut: 500 }] });
    const r = replay({ history: [old, car(), car({ buyerContactId: "walk-in" })], contacts: [buyer], rooftop: { floorplanAPR: 0.085 }, today });
    expect(r.summary.events).toBe(2);
    expect(r.summary.conservativeNet).toBeLessThanOrEqual(r.summary.optimisticNet);
  });
  it("calibration: Brier score and a suggested base rate clamped to ±10 points", () => {
    const history = [car(), car({ disposedAt: plus(20) })];
    const r = replay({ history, contacts: [buyer], rooftop: { floorplanAPR: 0.085 }, today });
    const c = calibrate(r.events, history);
    expect(c.n).toBe(2);
    expect(c.brier).toBeGreaterThanOrEqual(0);
    expect(Math.abs(c.suggestedBase - 0.2)).toBeLessThanOrEqual(0.1 + 1e-9);
  });
});

describe("consent report", () => {
  it("buckets sum to the total and gaps explain the shortfall", () => {
    const cs = [
      contact({ id: "a" }),
      contact({ id: "b", consent: { type: "marketing_written", source: "Tablet", timestamp: null, disclosureText: "" } }),
      contact({ id: "c", consent: { type: "service_only", source: "Service lane", timestamp: "2026-01-01T00:00:00.000Z", disclosureText: "x" } }),
      contact({ id: "d", consent: { type: "none", source: "", timestamp: null, disclosureText: "" } }),
      contact({ id: "e", suppression: { status: "opted_out" } }),
    ];
    const r = consentReport(cs, new Date("2026-11-30T00:00:00Z"));
    expect(Object.values(r.buckets).reduce((s, n) => s + n, 0)).toBe(5);
    expect(r.buckets).toEqual({ textable: 1, email_only: 1, service_only: 1, no_consent: 1, opted_out: 1 });
    expect(r.gaps.find((g) => g.source === "Tablet")?.reason).toBe("Written consent with no disclosure text");
    expect(r.quality.duplicatePhones).toBeNull(); // masked numbers only
  });
  it("detects duplicate phones from imported hashes", () => {
    const csv = "id,first_name,phone,consent_type\nx,Ann,(214) 555-0101,marketing\ny,Bob,214.555.0101,marketing\nz,Cy,(214) 555-0102,marketing\n";
    expect(consentReport(importContacts(csv).contacts, new Date()).quality.duplicatePhones).toBe(2);
  });
});

describe("sample files", () => {
  it("are reproducible: regenerating gives the committed files byte-for-byte", () => {
    const { contactsCsv, historyCsv } = generateSamples();
    const dir = path.resolve(__dirname, "../public/samples");
    expect(contactsCsv).toBe(readFileSync(path.join(dir, "contacts.csv"), "utf8"));
    expect(historyCsv).toBe(readFileSync(path.join(dir, "inventory-history.csv"), "utf8"));
  });
  it("import cleanly through the same path as an upload", () => {
    const { contactsCsv, historyCsv } = generateSamples();
    expect(importContacts(contactsCsv).errors).toEqual([]);
    expect(importHistory(historyCsv).errors).toEqual([]);
  });
});
