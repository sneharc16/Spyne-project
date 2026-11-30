// Generates public/samples/{contacts,inventory-history}.csv (Build 3, docs/extensions.md §3A–3B).
// Usage: npm run samples
//
// SYNTHETIC. Contacts are the fictional Dallas CRM from the seed (fake 555-01xx phones, example.com
// emails). Inventory history is simulated with ASSUMED dynamics (matched buyers and cuts raise the daily
// chance of a sale), so a replay on it shows how the replay reads, not evidence that Baton works.

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SEED } from "../src/data/seed";
import { toCsv } from "../src/lib/csv";
import { buildVin, VIN_CHARS } from "../src/lib/vin";
import { scoreUnit } from "../src/lib/matchEngine";
import type { Contact, Unit } from "../src/lib/types";

const DAY = 86_400_000;

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSamples(): { contactsCsv: string; historyCsv: string } {
  const rand = mulberry32(777);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const anchor = new Date(SEED.anchor);
  const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

  // ---- contacts.csv: the Dallas CRM, as a CRM export would look ----
  const dallas = SEED.contacts.filter((c) => c.rooftopId === "rt-dal");
  // An older tablet form version without the disclosure, so the report has a real fix to point at.
  const oldForm = new Set(dallas.filter((c) => c.consent.source === "Showroom tablet sign-in").filter(() => rand() < 0.35).map((c) => c.id));
  const contactsCsv = toCsv(
    ["customer_id", "first_name", "last_name", "phone", "email", "consent_type", "consent_source", "consent_timestamp", "disclosure_text",
      "opted_out", "opted_out_at", "bodies", "makes", "models", "budget_min", "budget_max", "year_min", "max_miles", "lease_ends_at", "last_inquiry_at", "last_marketing_at", "last_vehicle_viewed"],
    dallas.map((c, i) => [
      c.id, c.firstName, c.lastNameInitial,
      `(214) 555-01${String(i % 100).padStart(2, "0")}`, // fictional range; wraps, so a few records share a number
      `${c.firstName.toLowerCase()}${i}@example.com`,
      c.consent.type === "marketing_written" ? "marketing" : c.consent.type === "service_only" ? "service" : "none",
      c.consent.source, c.consent.timestamp ?? "", oldForm.has(c.id) ? "" : c.consent.disclosureText,
      c.suppression.status === "opted_out" ? "yes" : "no", c.suppression.at ?? "",
      c.interest.bodies.join(";"), c.interest.makes.join(";"), c.interest.models.join(";"),
      c.interest.budgetMin, c.interest.budgetMax, c.interest.yearMin, c.interest.maxMiles,
      c.interest.leaseEndsAt ?? "", c.interest.lastInquiryAt, c.lastMarketingAt ?? "", c.interest.lastVehicleViewed,
    ]),
  );

  // ---- inventory-history.csv: ~200 days of a simulated Dallas lot ----
  const templates = SEED.units.filter((u) => u.rooftopId === "rt-dal" && u.year >= 2018);
  const WMI: Record<string, string> = { Toyota: "2T3", Honda: "2HK", Ford: "1FT", Chevrolet: "1GN", Nissan: "JN1", Hyundai: "5NM", Kia: "5XY", Jeep: "1C4", Subaru: "4S4", Ram: "1C6", GMC: "1GT" };
  const LADDER = [{ day: 30, cut: 500 }, { day: 55, cut: 500 }, { day: 75, cut: 750 }];
  const known = (c: Contact, t: number) => Date.parse(c.interest.lastInquiryAt) <= t && c.consent.type !== "none";
  const rows: unknown[][] = [];
  for (let i = 0; i < 80; i++) {
    const tpl = templates[int(0, templates.length - 1)]!;
    const year = Math.max(2018, tpl.year + int(-1, 1));
    const list = Math.round((tpl.listPrice * (0.92 + rand() * 0.16)) / 500) * 500 - 5;
    const recon = int(6, 14) * 100;
    const gross = Math.round((list * (0.055 + rand() * 0.035)) / 50) * 50;
    const cost = list - recon - gross;
    const acquired = anchor.getTime() - int(25, 200) * DAY;
    const miles = Math.max(5000, tpl.miles + int(-12, 12) * 1000);
    const vin = buildVin(WMI[tpl.make] ?? "1GN", Array.from({ length: 5 }, () => VIN_CHARS[int(0, VIN_CHARS.length - 1)]).join(""), year, "W", String(200000 + i * 37));
    const probe: Unit = { ...tpl, vin, year, miles, listPrice: list, acquiredAt: new Date(acquired).toISOString(), status: "available" };

    let price = list;
    const cuts: { at: number; cut: number }[] = [];
    let disposition = "in_stock", disposedAt: number | null = null, buyer = "";
    let matched: Contact[] = [];
    const refresh = (t: number) => {
      matched = dallas.filter((c) => known(c, t) && scoreUnit({ ...probe, listPrice: price }, c, new Date(t)).score >= 55);
    };
    refresh(acquired);
    for (let d = 1; acquired + d * DAY <= anchor.getTime(); d++) {
      const t = acquired + d * DAY;
      const step = LADDER.find((s) => s.day === d);
      if (step) {
        price -= step.cut;
        cuts.push({ at: t, cut: step.cut });
        refresh(t);
      }
      if (d >= 92) {
        disposition = "wholesale";
        disposedAt = t;
        break;
      }
      // ASSUMED dynamics: a base rate, more matched buyers, and each cut raise the daily chance of a sale.
      const hazard = 0.008 + 0.0035 * Math.min(matched.length, 8) + 0.006 * cuts.length;
      if (rand() < hazard) {
        disposition = "retail";
        disposedAt = t;
        if (matched.length && rand() < 0.6) buyer = matched[int(0, matched.length - 1)]!.id;
        break;
      }
    }
    rows.push([
      vin, year, tpl.make, tpl.model, tpl.trim, tpl.body, miles, ymd(acquired), list, cost, recon, cost - int(6, 14) * 100,
      cuts.map((c) => `${ymd(c.at)}:${c.cut}`).join(";"), disposition, disposedAt ? ymd(disposedAt) : "", buyer,
    ]);
  }
  const historyCsv = toCsv(
    ["vin", "year", "make", "model", "trim", "body", "miles", "acquired_at", "initial_list", "unit_cost", "recon_cost", "wholesale_estimate", "price_events", "disposition", "disposed_at", "buyer_contact_id"],
    rows,
  );
  return { contactsCsv, historyCsv };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/samples");
  const { contactsCsv, historyCsv } = generateSamples();
  writeFileSync(path.join(out, "contacts.csv"), contactsCsv);
  writeFileSync(path.join(out, "inventory-history.csv"), historyCsv);
  console.log(`wrote public/samples/contacts.csv (${contactsCsv.split("\n").length - 2} rows) and inventory-history.csv (${historyCsv.split("\n").length - 2} rows)`);
}
