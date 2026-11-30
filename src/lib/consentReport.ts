import type { Contact } from "./types";
import { DAY_MS } from "./time";

// Day-1 consent report (Build 3, docs/extensions.md §3C): "Can we even text your customers?", answered
// from the dealer's own export. Counts only: the report never lists names.

export type Bucket = "textable" | "email_only" | "service_only" | "no_consent" | "opted_out";

export interface ConsentReport {
  total: number;
  buckets: Record<Bucket, number>;
  /** Why records fall short, grouped by consent source, largest first. */
  gaps: { reason: string; source: string; count: number; fix: string }[];
  /** duplicatePhones is null when the data has no full phone numbers (masked last-4 digits collide by chance). */
  quality: { missingTimestamp: number; duplicatePhones: number | null; staleConsent: number };
  coverage: { withPreferences: number; matchable: number };
}

const complete = (c: Contact) => Boolean(c.consent.source && c.consent.timestamp && c.consent.disclosureText);

export function bucketOf(c: Contact): Bucket {
  if (c.suppression.status === "opted_out") return "opted_out";
  if (c.consent.type === "service_only") return "service_only";
  if (c.consent.type === "marketing_written" && complete(c)) return "textable";
  if (c.consent.type === "marketing_written" && !c.emailUnsubscribed && c.emailMasked) return "email_only";
  return "no_consent";
}

export function consentReport(contacts: (Contact & { phoneHash?: string })[], now: Date): ConsentReport {
  const buckets: Record<Bucket, number> = { textable: 0, email_only: 0, service_only: 0, no_consent: 0, opted_out: 0 };
  const gapMap = new Map<string, { reason: string; source: string; count: number; fix: string }>();
  const addGap = (reason: string, source: string, fix: string) => {
    const k = `${reason}|${source}`;
    const g = gapMap.get(k) ?? { reason, source, count: 0, fix };
    g.count++;
    gapMap.set(k, g);
  };
  const phones = new Map<string, number>();
  let missingTimestamp = 0, staleConsent = 0, withPreferences = 0, matchable = 0;

  for (const c of contacts) {
    const b = bucketOf(c);
    buckets[b]++;
    const src = c.consent.source || "No source recorded";
    if (c.consent.type === "marketing_written" && b !== "opted_out") {
      if (!c.consent.disclosureText) addGap("Written consent with no disclosure text", src, "Re-collect consent with the form's current disclosure, or attach the disclosure version the form showed.");
      if (!c.consent.timestamp) addGap("Written consent with no timestamp", src, "Recover timestamps from the form tool's logs; without one, consent can't be proven.");
      if (!c.consent.source) addGap("Written consent with no source", src, "Record where consent was captured (form, tablet, paper).");
    }
    if (b === "service_only") addGap("Service-only consent: sales messages not allowed", src, "Ask for marketing consent at the next service visit (in person or in the service reminder flow).");
    if (b === "no_consent") addGap("No usable consent", src, "Don't text. Offer an opt-in on the next inbound contact.");
    if (c.consent.type !== "none" && !c.consent.timestamp) missingTimestamp++;
    if (b === "textable" && c.consent.timestamp && now.getTime() - Date.parse(c.consent.timestamp) > 365 * DAY_MS) staleConsent++;
    if (c.phoneHash) phones.set(c.phoneHash, (phones.get(c.phoneHash) ?? 0) + 1);
    const prefs = (c.interest.bodies.length > 0 || c.interest.makes.length > 0) && c.interest.budgetMax > 0;
    if (prefs) withPreferences++;
    const recent = c.lastMarketingAt && now.getTime() - Date.parse(c.lastMarketingAt) < 14 * DAY_MS;
    if (prefs && b === "textable" && !recent) matchable++;
  }
  const duplicatePhones = phones.size === 0 ? null : [...phones.values()].filter((n) => n > 1).reduce((s, n) => s + n, 0);
  return {
    total: contacts.length,
    buckets,
    gaps: [...gapMap.values()].sort((x, y) => y.count - x.count),
    quality: { missingTimestamp, duplicatePhones, staleConsent },
    coverage: { withPreferences, matchable },
  };
}
