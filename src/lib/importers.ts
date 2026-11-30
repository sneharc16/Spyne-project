import { z } from "zod";
import type { BodyType, Contact, ConsentType } from "./types";
import { toRecords } from "./csv";
import { maskEmail, maskPhone } from "./format";
import { hash32 } from "./matchEngine";

// Importers for a dealer's own exports (Build 3, docs/extensions.md §3A). PII is masked on import (L13):
// phones keep their last 4 digits (plus a one-way hash for duplicate detection), emails become m***@domain.

export interface ImportError {
  row: number; // 1-based data row (header is row 0)
  field: string;
  message: string;
}

export interface HistoryUnit {
  vin: string;
  year: number;
  make: string;
  model: string;
  trim: string;
  body: BodyType;
  miles: number;
  acquiredAt: string;
  initialList: number;
  unitCost: number;
  reconCost: number;
  wholesaleEstimate?: number;
  priceEvents: { at: string; cut: number }[];
  disposition: "retail" | "wholesale" | "in_stock";
  disposedAt?: string;
  buyerContactId?: string;
}

const HISTORY_ALIASES: Record<string, string> = {
  stock_vin: "vin", vehicle_vin: "vin", model_year: "year", odometer: "miles", mileage: "miles",
  date_in_stock: "acquired_at", inventory_date: "acquired_at", received_date: "acquired_at",
  original_price: "initial_list", initial_price: "initial_list", list_price_initial: "initial_list",
  cost: "unit_cost", acv: "unit_cost", recon: "recon_cost", reconditioning: "recon_cost",
  price_changes: "price_events", sold_date: "disposed_at", disposed_date: "disposed_at",
  status: "disposition", buyer_id: "buyer_contact_id", customer_id: "buyer_contact_id", body_style: "body",
};

const CONTACT_ALIASES: Record<string, string> = {
  customer_id: "id", lead_id: "id", contact_id: "id", firstname: "first_name", first: "first_name",
  last_name: "last_name_initial", lastname: "last_name_initial", mobile: "phone", cell: "phone", phone_number: "phone",
  email_address: "email", consent: "consent_type", sms_consent: "consent_type", consent_date: "consent_timestamp",
  disclosure: "disclosure_text", unsubscribed: "opted_out", do_not_text: "opted_out", body_style: "bodies",
  make: "makes", model: "models", budget_low: "budget_min", budget_high: "budget_max", min_year: "year_min",
  max_mileage: "max_miles", lease_end: "lease_ends_at", last_inquiry: "last_inquiry_at", last_activity: "last_inquiry_at",
  vehicle_of_interest: "last_vehicle_viewed",
};

const isoDate = z.string().trim().refine((s) => !Number.isNaN(Date.parse(s)), "not a date").transform((s) => new Date(s).toISOString());
const num = z.string().trim().transform((s) => s.replace(/[$,\s]/g, "")).pipe(z.string().regex(/^-?\d+(\.\d+)?$/, "not a number")).transform(Number);
const BODIES = ["sedan", "suv", "truck", "coupe", "hatchback", "minivan"] as const;
const body = z.string().trim().toLowerCase().transform((s) => (s === "pickup" ? "truck" : s === "van" ? "minivan" : s)).pipe(z.enum(BODIES));

const HistoryRow = z.object({
  vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, "not a 17-character VIN"),
  year: num, make: z.string().trim().min(1), model: z.string().trim().min(1), trim: z.string().trim().default(""),
  body, miles: num, acquired_at: isoDate, initial_list: num, unit_cost: num, recon_cost: num.or(z.literal("").transform(() => 0)),
  wholesale_estimate: num.optional().or(z.literal("").transform(() => undefined)),
  price_events: z.string().trim().default("").transform((s, ctx) => {
    if (!s) return [];
    const out: { at: string; cut: number }[] = [];
    for (const part of s.split(";").map((p) => p.trim()).filter(Boolean)) {
      const [d, c] = part.split(":");
      // Strict dates: JS Date.parse accepts loose strings like "oct-1".
      if (!d || !c || !/^\d{4}-\d{2}-\d{2}$/.test(d.trim()) || Number.isNaN(Date.parse(d)) || !/^\d+(\.\d+)?$/.test(c.trim())) {
        ctx.addIssue({ code: "custom", message: `bad price event "${part}" (use YYYY-MM-DD:amount)` });
        return z.NEVER;
      }
      out.push({ at: new Date(d).toISOString(), cut: Number(c) });
    }
    return out.sort((a, b) => (a.at < b.at ? -1 : 1));
  }),
  disposition: z.string().trim().toLowerCase().transform((s) => (s === "sold" ? "retail" : s === "" ? "in_stock" : s)).pipe(z.enum(["retail", "wholesale", "in_stock"])),
  disposed_at: isoDate.optional().or(z.literal("").transform(() => undefined)),
  buyer_contact_id: z.string().trim().optional().transform((s) => s || undefined),
});

function collect<T>(records: Record<string, string>[], schema: z.ZodType<T>) {
  const ok: T[] = [];
  const errors: ImportError[] = [];
  records.forEach((r, i) => {
    const p = schema.safeParse(r);
    if (p.success) ok.push(p.data);
    else for (const iss of p.error.issues.slice(0, 3)) errors.push({ row: i + 1, field: String(iss.path[0] ?? ""), message: iss.message });
  });
  return { ok, errors };
}

export function importHistory(text: string): { units: HistoryUnit[]; errors: ImportError[]; total: number } {
  const { records } = toRecords(text, HISTORY_ALIASES);
  const { ok, errors } = collect(records, HistoryRow);
  return {
    total: records.length,
    errors,
    units: ok.map((r) => ({
      vin: r.vin, year: r.year, make: r.make, model: r.model, trim: r.trim, body: r.body, miles: r.miles,
      acquiredAt: r.acquired_at, initialList: r.initial_list, unitCost: r.unit_cost, reconCost: r.recon_cost,
      wholesaleEstimate: r.wholesale_estimate, priceEvents: r.price_events, disposition: r.disposition,
      disposedAt: r.disposed_at, buyerContactId: r.buyer_contact_id,
    })),
  };
}

const list = z.string().trim().default("").transform((s) => s.split(/[;|]/).map((x) => x.trim()).filter(Boolean));
const ContactRow = z.object({
  id: z.string().trim().min(1),
  first_name: z.string().trim().min(1),
  last_name_initial: z.string().trim().default("").transform((s) => s.slice(0, 1).toUpperCase()),
  phone: z.string().trim().default(""),
  phone_last4: z.string().trim().default(""),
  email: z.string().trim().default(""),
  consent_type: z.string().trim().toLowerCase().transform((s) => (["marketing", "written", "marketing_written", "yes", "y", "true"].includes(s) ? "marketing_written" : ["service", "service_only"].includes(s) ? "service_only" : "none")),
  consent_source: z.string().trim().default(""),
  consent_timestamp: isoDate.optional().or(z.literal("").transform(() => undefined)),
  disclosure_text: z.string().trim().default(""),
  opted_out: z.string().trim().toLowerCase().default("").transform((s) => ["yes", "y", "true", "1", "opted_out"].includes(s)),
  opted_out_at: isoDate.optional().or(z.literal("").transform(() => undefined)),
  email_unsubscribed: z.string().trim().toLowerCase().default("").transform((s) => ["yes", "y", "true", "1"].includes(s)),
  bodies: list, makes: list, models: list,
  budget_min: num.optional().or(z.literal("").transform(() => undefined)),
  budget_max: num.optional().or(z.literal("").transform(() => undefined)),
  year_min: num.optional().or(z.literal("").transform(() => undefined)),
  max_miles: num.optional().or(z.literal("").transform(() => undefined)),
  lease_ends_at: isoDate.optional().or(z.literal("").transform(() => undefined)),
  last_inquiry_at: isoDate.optional().or(z.literal("").transform(() => undefined)),
  last_marketing_at: isoDate.optional().or(z.literal("").transform(() => undefined)),
  last_vehicle_viewed: z.string().trim().default(""),
  timezone: z.string().trim().default("America/Chicago"),
});

/** A contact as Baton uses it, plus a one-way phone hash (for duplicate detection only). */
export type ImportedContact = Contact & { phoneHash?: string };

export function importContacts(text: string, rooftopId = "import"): { contacts: ImportedContact[]; errors: ImportError[]; total: number } {
  const { records } = toRecords(text, CONTACT_ALIASES);
  const { ok, errors } = collect(records, ContactRow);
  const contacts: ImportedContact[] = ok.map((r) => {
    const digits = r.phone.replace(/\D/g, "");
    const last4 = (digits.slice(-4) || r.phone_last4.replace(/\D/g, "").slice(-4)) || "0000";
    const [local, domain] = r.email.includes("@") ? (r.email.split("@") as [string, string]) : ["x", "unknown"];
    const bodies = r.bodies.map((b) => b.toLowerCase()).filter((b): b is BodyType => (BODIES as readonly string[]).includes(b));
    return {
      id: r.id, rooftopId, firstName: r.first_name, lastNameInitial: r.last_name_initial,
      phoneMasked: maskPhone(last4),
      phoneHash: digits.length >= 10 ? String(hash32(digits.slice(-10))) : undefined,
      emailMasked: r.email ? maskEmail(local.toLowerCase(), domain.toLowerCase()) : "",
      emailUnsubscribed: r.email_unsubscribed,
      timezone: r.timezone,
      interest: {
        bodies, makes: r.makes, models: r.models,
        budgetMin: r.budget_min ?? 0, budgetMax: r.budget_max ?? 0, yearMin: r.year_min ?? 0, maxMiles: r.max_miles ?? 999999,
        leaseEndsAt: r.lease_ends_at, lastInquiryAt: r.last_inquiry_at ?? new Date(0).toISOString(), lastVehicleViewed: r.last_vehicle_viewed,
      },
      consent: { type: r.consent_type as ConsentType, source: r.consent_source, timestamp: r.consent_timestamp ?? null, disclosureText: r.disclosure_text },
      suppression: r.opted_out ? { status: "opted_out", at: r.opted_out_at } : { status: "active" },
      lastMarketingAt: r.last_marketing_at,
    };
  });
  return { contacts, errors, total: records.length };
}
