// US federal holidays (5 U.S.C. 6103) with observed dates, as YYYY-MM-DD local calendar dates.
// Used by the Guard's quiet-hours rule (L4): no marketing sends on these days.

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Day-of-week for a calendar date (0 = Sunday), timezone-independent. */
export function dow(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function nthWeekday(y: number, m: number, weekday: number, n: number): string {
  const first = dow(y, m, 1);
  const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  return ymd(y, m, day);
}

function lastWeekday(y: number, m: number, weekday: number): string {
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = dow(y, m, daysInMonth);
  return ymd(y, m, daysInMonth - ((last - weekday + 7) % 7));
}

/** Fixed-date holiday moved to Friday if it falls on Saturday, Monday if on Sunday. */
function observed(y: number, m: number, d: number): string {
  const w = dow(y, m, d);
  const t = new Date(Date.UTC(y, m - 1, d + (w === 6 ? -1 : w === 0 ? 1 : 0)));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

const cache = new Map<number, Set<string>>();

export function federalHolidays(year: number): Set<string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const s = new Set<string>([
    observed(year, 1, 1), // New Year's Day
    nthWeekday(year, 1, 1, 3), // Birthday of Martin Luther King, Jr.
    nthWeekday(year, 2, 1, 3), // Washington's Birthday
    lastWeekday(year, 5, 1), // Memorial Day
    observed(year, 6, 19), // Juneteenth
    observed(year, 7, 4), // Independence Day
    nthWeekday(year, 9, 1, 1), // Labor Day
    nthWeekday(year, 10, 1, 2), // Columbus Day
    observed(year, 11, 11), // Veterans Day
    nthWeekday(year, 11, 4, 4), // Thanksgiving Day
    observed(year, 12, 25), // Christmas Day
  ]);
  // Next year's New Year's Day can be observed on Dec 31 of this year.
  s.add(observed(year + 1, 1, 1));
  cache.set(year, s);
  return s;
}

export function isFederalHoliday(dateYmd: string): boolean {
  const y = Number(dateYmd.slice(0, 4));
  return federalHolidays(y).has(dateYmd) || federalHolidays(y - 1).has(dateYmd);
}
