const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (n: number) => usd0.format(Math.round(n));
export const moneyCents = (n: number) => usd2.format(n);
export const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
export const num = (n: number) => new Intl.NumberFormat("en-US").format(n);

/** "+1 ***-***-4417" (L13). */
export function maskPhone(last4: string): string {
  return `+1 ***-***-${last4}`;
}

/** "m***@example.com" (L13). */
export function maskEmail(local: string, domain: string): string {
  return `${local.slice(0, 1)}***@${domain}`;
}

export function contactLabel(c: { firstName: string; lastNameInitial: string }) {
  return `${c.firstName} ${c.lastNameInitial}.`;
}

export function ymm(u: { year: number; make: string; model: string; trim?: string }, withTrim = true) {
  return `${u.year} ${u.make} ${u.model}${withTrim && u.trim ? ` ${u.trim}` : ""}`;
}
