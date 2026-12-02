import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { PHOTOS } from "@/data/photos";
import { SEED } from "@/data/seed";

describe("real car photos (Wikimedia Commons)", () => {
  const all = Object.entries(PHOTOS).flatMap(([k, ps]) => ps.map((p) => ({ k, ...p })));

  it("every car on any lot has at least one real photo", () => {
    const missing = [...new Set(SEED.units.map((u) => `${u.make}|${u.model}`))].filter((k) => !PHOTOS[k]?.length);
    expect(missing).toEqual([]);
  });

  it("uses only open licenses: CC0, public domain, CC BY, CC BY-SA (no NC / ND)", () => {
    for (const p of all) {
      expect(p.license).toMatch(/^(CC0|Public domain|PD.*|CC BY(-SA)? \d\.\d.*)$/i);
      expect(p.license).not.toMatch(/NC|ND/);
    }
  });

  it("credits every photo (author + source link) as the licenses require", () => {
    for (const p of all) {
      expect(p.author.length).toBeGreaterThan(0);
      expect(p.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });

  it("every file exists, is WebP, and has a tiny blur placeholder", () => {
    for (const p of all) {
      expect(p.src).toMatch(/^\/cars\/[a-z0-9-]+\/\d\.webp$/);
      expect(existsSync(path.resolve(__dirname, "../public", `.${p.src}`))).toBe(true);
      expect(p.blur).toMatch(/^data:image\/webp;base64,/);
      expect(p.blur.length).toBeLessThan(2000);
    }
  });
});
