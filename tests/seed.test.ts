import { describe, expect, it } from "vitest";
import { generateSeed, isCoreContact, render } from "../scripts/seed";
import { SEED } from "@/data/seed";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isValidVin } from "@/lib/vin";

describe("seed", () => {
  it("is reproducible: regenerating gives the committed file byte-for-byte", () => {
    const file = readFileSync(path.resolve(__dirname, "../src/data/seed.ts"), "utf8");
    expect(render(generateSeed())).toBe(file);
    expect(generateSeed()).toEqual(SEED);
  });

  it("every VIN is 17 chars with a valid check digit, and unique", () => {
    for (const u of SEED.units) expect(isValidVin(u.vin)).toBe(true);
    expect(new Set(SEED.units.map((u) => u.vin)).size).toBe(SEED.units.length);
  });

  it("has the PRD consent mix and no unmasked PII", () => {
    // The PRD mix applies to its two stores; the Fort Worth extension (Build 1) has its own.
    const core = SEED.contacts.filter(isCoreContact);
    const by = (t: string) => core.filter((c) => c.consent.type === t).length;
    expect(by("marketing_written")).toBe(90);
    expect(by("service_only")).toBe(38); // 25% of 150 = 37.5, rounded
    expect(by("none")).toBe(22); // remainder ≈ 15%
    for (const c of SEED.contacts) {
      expect(c.phoneMasked).toMatch(/^\+1 \*\*\*-\*\*\*-\d{4}$/);
      expect(c.emailMasked).toMatch(/^[a-z]\*\*\*@example\.(com|net|org)$/);
    }
  });

  it("media always belongs to the same VIN; in-transit media is labelled placeholder (L11)", () => {
    for (const u of SEED.units) {
      for (const m of u.media) expect(m.vin).toBe(u.vin);
      if (u.status === "in_transit") for (const m of u.media) expect(m.label).toBe("Placeholder image");
    }
  });
});
