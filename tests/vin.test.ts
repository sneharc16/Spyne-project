import { describe, expect, it } from "vitest";
import { buildVin, computeCheckDigit, isValidVin } from "@/lib/vin";

describe("vin", () => {
  it("validates a known-good VIN", () => {
    expect(isValidVin("1M8GDM9AXKP042788")).toBe(true); // textbook example, check digit X
    expect(computeCheckDigit("1M8GDM9A_KP042788".replace("_", "0"))).toBe("X");
  });
  it("rejects bad check digits and forbidden letters", () => {
    expect(isValidVin("1M8GDM9A1KP042788")).toBe(false);
    expect(isValidVin("1M8GDM9AXKP04278O")).toBe(false);
  });
  it("buildVin always produces valid VINs", () => {
    for (let i = 0; i < 50; i++) expect(isValidVin(buildVin("2T3", "ABCDE", 2021, "W", String(100000 + i)))).toBe(true);
  });
});
