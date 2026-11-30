// VIN helpers: ISO 3779 check digit (position 9). Seed VINs are synthetic but valid.

const TRANSLIT: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
export const VIN_CHARS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789"; // no I, O, Q

function value(ch: string): number {
  if (/[0-9]/.test(ch)) return Number(ch);
  const v = TRANSLIT[ch];
  if (v === undefined) throw new Error(`Invalid VIN character: ${ch}`);
  return v;
}

export function computeCheckDigit(vin: string): string {
  if (vin.length !== 17) throw new Error("VIN must be 17 characters");
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += value(vin[i]!) * WEIGHTS[i]!;
  const r = sum % 11;
  return r === 10 ? "X" : String(r);
}

export function isValidVin(vin: string): boolean {
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return false;
  return computeCheckDigit(vin) === vin[8];
}

/** Model-year code (position 10) for 2010–2030. */
export function yearCode(year: number): string {
  const codes = "ABCDEFGHJKLMNPRSTVWXY"; // 2010 = A … 2030 = Y
  const c = codes[year - 2010];
  if (!c) throw new Error(`Unsupported model year ${year}`);
  return c;
}

/** Build a valid VIN from a 3-char WMI, 5-char VDS, year, plant code and 6-digit serial. */
export function buildVin(wmi: string, vds: string, year: number, plant: string, serial: string): string {
  const draft = `${wmi}${vds}0${yearCode(year)}${plant}${serial}`;
  const check = computeCheckDigit(draft);
  return draft.slice(0, 8) + check + draft.slice(9);
}
