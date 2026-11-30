// Generates src/data/seed.ts (PRD §13.2). Fixed PRNG seed + fixed anchor date → byte-identical output.
// Usage: npm run seed
//
// All people are fictional; phones/emails are masked and use reserved example.* domains (L13).
// Run-time "now" differs from the anchor, so the store rebases every timestamp at hydration.

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BodyType, Contact, Engagement, PriceLadderStep, Rooftop, SeedData, Unit, UnitStatus } from "../src/lib/types";
import { buildVin, VIN_CHARS } from "../src/lib/vin";
import { maskEmail, maskPhone } from "../src/lib/format";
import { DEFAULT_POLICY } from "../src/lib/policy";
import { match, matchCounts, isHoldout, withActiveConversations, candidatesFor } from "../src/lib/matchEngine";
import { decide } from "../src/lib/decisionEngine";
import { check, detectOptOut, type Draft } from "../src/lib/guard";
import { planReply } from "../src/lib/replyEngine";
import { fromZonedTime } from "date-fns-tz";
import { transferPlan } from "../src/lib/transfer";
import { buyList, serviceOpportunities } from "../src/lib/sourcing";
import { reshootAdvice, segmentViews } from "../src/lib/media";
import { classifyByRules } from "../src/lib/classifier";
import { outreachDraft } from "../src/lib/outreach";
import type { AuditEntry, Message, Thread } from "../src/lib/types";

export const SEED_ANCHOR = "2026-11-30T16:00:00.000Z";
const RNG_SEED = 20261130;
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

export function generateSeed(): SeedData {
  const rand = mulberry32(RNG_SEED);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const anchor = new Date(SEED_ANCHOR);
  const daysAgo = (d: number, hour = 15) => {
    const t = new Date(anchor.getTime() - d * DAY);
    t.setUTCHours(hour, int(0, 59), 0, 0);
    return t.toISOString();
  };
  const daysAhead = (d: number) => new Date(anchor.getTime() + d * DAY).toISOString();

  // ---------- Rooftops (fictional) ----------
  const rooftops: Rooftop[] = [
    {
      id: "rt-dal", groupId: "lakeside", name: "Lakeside Motors", city: "Dallas", state: "TX",
      timezone: "America/Chicago", docFeeMax: 150,
      mandatoryAddOns: [{ name: "Window etch", price: 299 }], floorplanAPR: 0.085,
    },
    {
      id: "rt-sac", groupId: "lakeside", name: "Lakeside Motors", city: "Sacramento", state: "CA",
      timezone: "America/Los_Angeles", docFeeMax: 85, mandatoryAddOns: [], floorplanAPR: 0.09,
    },
  ];

  // ---------- Units ----------
  const LADDER: PriceLadderStep[] = [
    { day: 30, cut: 500 },
    { day: 55, cut: 500 },
    { day: 75, cut: 750 },
    { day: 90, cut: 1000 },
  ];
  const WMI: Record<string, string> = {
    Toyota: "2T3", Honda: "2HK", Ford: "1FT", Chevrolet: "1GN", Nissan: "JN1", Hyundai: "5NM", Kia: "5XY",
    Jeep: "1C4", Subaru: "4S4", Mazda: "JM3", BMW: "5UX", Mini: "WMW", Chrysler: "2C4", Tesla: "5YJ", Ram: "1C6", GMC: "1GT",
  };
  const COLORS: [string, string][] = [
    ["Midnight Black", "#1d1f24"], ["Lunar Silver", "#b8bcc4"], ["Pearl White", "#eeeeec"], ["Magnetic Gray", "#5d6168"],
    ["Deep Blue", "#23407a"], ["Ruby Red", "#9b1c24"], ["Forest Green", "#2f4a3a"], ["Desert Sand", "#c8b08a"],
  ];
  const FEATURES: Record<BodyType, string[]> = {
    suv: ["AWD", "Rear camera", "Heated seats", "Apple CarPlay", "Blind-spot monitor", "Power liftgate", "Adaptive cruise"],
    sedan: ["Apple CarPlay", "Heated seats", "Lane-keep assist", "Sunroof", "Adaptive cruise", "Leather seats"],
    truck: ["Tow package", "4x4", "Bed liner", "Crew cab", "Trailer brake controller", "Apple CarPlay"],
    coupe: ["Manual transmission", "Sport exhaust", "Bose audio", "Limited-slip differential"],
    hatchback: ["Apple CarPlay", "Heated seats", "Sport mode", "Panoramic roof"],
    minivan: ["Stow 'n Go seats", "Rear entertainment", "Power sliding doors", "Third-row seating"],
  };

  // [rooftop, year, make, model, trim, body, list, daysInStock, status, miles, frontGrossOverride?]
  type Row = [string, number, string, string, string, BodyType, number, number, UnitStatus, number, number?];
  const ROWS: Row[] = [
    // --- Dallas aging ---
    ["rt-dal", 2021, "Toyota", "RAV4", "XLE", "suv", 26995, 52, "available", 38400, 2295], // demo unit (§16)
    ["rt-dal", 2020, "Ford", "F-150", "XLT SuperCrew", "truck", 33495, 47, "available", 51200],
    ["rt-dal", 2019, "Honda", "Accord", "Sport", "sedan", 21495, 34, "available", 46900],
    ["rt-dal", 2021, "Chevrolet", "Equinox", "LT", "suv", 22995, 39, "available", 33100],
    ["rt-dal", 2020, "Jeep", "Grand Cherokee", "Limited", "suv", 29995, 58, "available", 44800],
    ["rt-dal", 2022, "Hyundai", "Tucson", "SEL", "suv", 24495, 31, "available", 21900],
    ["rt-dal", 2019, "Ram", "1500", "Big Horn", "truck", 31995, 66, "available", 58300],
    ["rt-dal", 2016, "Nissan", "370Z", "Touring", "coupe", 18995, 96, "available", 84100, -105], // zero buyers, 90+ days
    ["rt-dal", 2021, "Kia", "Sorento", "EX", "suv", 27495, 41, "pending", 30200],
    // --- Sacramento aging ---
    ["rt-sac", 2021, "Honda", "CR-V", "EX-L", "suv", 28495, 47, "available", 29800], // Vini demo A car
    ["rt-sac", 2022, "Mazda", "CX-5", "Touring", "suv", 26995, 38, "available", 24100], // demo A pivot
    ["rt-sac", 2020, "Toyota", "Camry", "SE", "sedan", 22995, 61, "available", 41300],
    ["rt-sac", 2021, "Tesla", "Model 3", "Long Range", "sedan", 29995, 53, "available", 33600],
    ["rt-sac", 2020, "Subaru", "Outback", "Premium", "suv", 23995, 49, "available", 47700],
    ["rt-sac", 2022, "Toyota", "Tacoma", "TRD Sport", "truck", 36495, 36, "available", 27400],
    ["rt-sac", 2017, "Mini", "Cooper", "S", "hatchback", 15995, 63, "available", 81200], // zero buyers
    ["rt-sac", 2017, "Chrysler", "Pacifica", "Touring L", "minivan", 19995, 82, "available", 88900, -805], // zero buyers
    ["rt-sac", 2019, "BMW", "X3", "xDrive30i", "suv", 27995, 57, "available", 52600],
    // --- Dallas fresh ---
    ["rt-dal", 2022, "Toyota", "Camry", "XSE", "sedan", 27995, 12, "available", 18100],
    ["rt-dal", 2021, "Ford", "Explorer", "XLT", "suv", 31995, 8, "available", 35200],
    ["rt-dal", 2023, "Honda", "Civic", "EX", "sedan", 24495, 19, "available", 11800],
    ["rt-dal", 2020, "Chevrolet", "Silverado 1500", "LT", "truck", 34995, 22, "available", 49900],
    ["rt-dal", 2022, "Kia", "Telluride", "S", "suv", 36995, 15, "pending", 26700],
    ["rt-dal", 2021, "GMC", "Sierra 1500", "SLE", "truck", 38495, 5, "available", 31400],
    ["rt-dal", 2022, "Hyundai", "Santa Fe", "SEL", "suv", 27495, 27, "available", 23800],
    ["rt-dal", 2021, "Nissan", "Rogue", "SV", "suv", 23995, 2, "in_transit", 28900],
    ["rt-dal", 2020, "Subaru", "Forester", "Premium", "suv", 22495, 24, "available", 43800],
    ["rt-dal", 2022, "Jeep", "Wrangler", "Sport S", "suv", 33995, 17, "available", 22900],
    ["rt-dal", 2021, "Toyota", "Highlander", "XLE", "suv", 35995, 11, "available", 34300],
    // --- Sacramento fresh ---
    ["rt-sac", 2022, "Honda", "Accord", "EX", "sedan", 26495, 9, "available", 19900],
    ["rt-sac", 2021, "Toyota", "RAV4", "Hybrid XLE", "suv", 30995, 21, "available", 30100],
    ["rt-sac", 2023, "Mazda", "CX-30", "Select", "suv", 24995, 14, "available", 12600],
    ["rt-sac", 2022, "Tesla", "Model Y", "Long Range", "suv", 36995, 6, "available", 25400],
    ["rt-sac", 2020, "Ford", "Escape", "SE", "suv", 18995, 26, "available", 45200],
    ["rt-sac", 2021, "Hyundai", "Elantra", "SEL", "sedan", 18495, 18, "available", 27600],
    ["rt-sac", 2022, "Subaru", "Crosstrek", "Premium", "suv", 24495, 3, "available", 20300],
    ["rt-sac", 2021, "Chevrolet", "Tahoe", "LT", "suv", 49995, 23, "available", 38800],
    ["rt-sac", 2022, "Kia", "Sportage", "LX", "suv", 23495, 13, "available", 22100],
    ["rt-sac", 2020, "Nissan", "Altima", "SR", "sedan", 18995, 28, "available", 44100],
    ["rt-sac", 2021, "Ford", "F-150", "Lariat", "truck", 41995, 10, "available", 36700],
  ];

  const units: Unit[] = ROWS.map(([rooftopId, year, make, model, trim, body, list, days, status, miles, grossOverride]) => {
    const vds = Array.from({ length: 5 }, () => pick(VIN_CHARS.split(""))).join("");
    const plant = pick("ABCDEFGHJKLMNPRSTUVWXYZ".split(""));
    const vin = buildVin(WMI[make]!, vds, year, plant, String(int(100000, 999999)));
    const recon = int(6, 14) * 100;
    // Typical used-car front gross on aging units after recon: ~5.5–9% of list (estimate).
    const frontGross = grossOverride ?? Math.round((list * (0.055 + rand() * 0.035)) / 50) * 50;
    const unitCost = list - recon - frontGross;
    const [color, colorHex] = pick(COLORS);
    const acquiredAt = daysAgo(days, 14);
    const cutsTaken = LADDER.filter((s) => s.day <= days);
    const wholesaleEstimate = grossOverride !== undefined && grossOverride < 0
      ? unitCost - int(2, 4) * 100
      : unitCost - int(6, 16) * 100;
    const media = (["front", "side", "rear"] as const).map((angle) => ({
      vin,
      url: `studio-preview://${vin}/${angle}`,
      kind: "studio_preview" as const,
      label: status === "in_transit" ? "Placeholder image" : "Studio AI preview",
    }));
    return {
      vin, rooftopId, year, make, model, trim, body, miles, color, colorHex,
      listPrice: list, unitCost, reconCost: recon, acquiredAt,
      status,
      statusChangedAt: status === "available" ? acquiredAt : daysAgo(int(1, 3)),
      priceLadder: LADDER,
      cutsTaken,
      wholesaleEstimate,
      rebates: rand() < 0.3 ? [{ name: "Military appreciation", amount: 500, conditional: true as const }] : [],
      vinFacts: {
        owners: rand() < 0.65 ? 1 : int(2, 3),
        serviceRecords: int(2, 14),
        lastServiceAt: daysAgo(int(20, 200)),
        accidents: rand() < 0.85 ? 0 : 1,
        features: [...FEATURES[body]].sort(() => rand() - 0.5).slice(0, 4),
      },
      media,
    };
  });

  const byModel = (rt: string, model: string) => units.find((u) => u.rooftopId === rt && u.model === model)!;
  const demoRav4 = byModel("rt-dal", "RAV4");
  const demoCrv = byModel("rt-sac", "CR-V");
  const demoF150 = byModel("rt-dal", "F-150");

  // ---------- Contacts ----------
  const FIRST = ["Maya", "Jordan", "Priya", "Marcus", "Elena", "Andre", "Sofia", "Tyler", "Grace", "Diego", "Hannah", "Omar", "Chloe", "Noah", "Aisha",
    "Ethan", "Lucia", "Ben", "Rosa", "Kevin", "Nina", "Caleb", "Yuki", "Isaac", "Leah", "Mateo", "Ava", "Darius", "Ivy", "Samuel", "Zoe", "Luis",
    "Megan", "Ravi", "Clara", "Owen", "Tara", "Felix", "Jade", "Victor"];
  const DOMAINS = ["example.com", "example.net", "example.org"];
  const TZ: Record<string, string[]> = {
    "rt-dal": ["America/Chicago", "America/Chicago", "America/Chicago", "America/New_York", "America/Denver"],
    "rt-sac": ["America/Los_Angeles", "America/Los_Angeles", "America/Los_Angeles", "America/Denver", "America/New_York"],
  };
  // Random contacts never target the curated demo or zero-buyer units, and want ≥2018 / ≤75k miles,
  // so old high-mile units genuinely have nobody (PRD: "at least 3 with zero matched buyers").
  const targetable = units.filter((u) => u.year >= 2018 && u.miles <= 75000 && ![demoRav4.vin, demoCrv.vin].includes(u.vin) && u.model !== "RAV4");

  const DISCLOSURE = (store: string) =>
    `By checking this box I agree to receive marketing texts and calls from ${store}, including by automated means, at the number provided. Consent is not a condition of purchase. Msg & data rates may apply. Reply STOP to opt out.`;

  let n = 0;
  const contacts: Contact[] = [];
  function addContact(opts: {
    id?: string; rooftopId: string; first?: string; target: Unit; consent: Contact["consent"]["type"];
    incomplete?: boolean; optedOut?: boolean; inquiryDaysAgo?: number; leaseInDays?: number; recentMarketingDaysAgo?: number; tz?: string;
  }) {
    n++;
    const rt = rooftops.find((r) => r.id === opts.rooftopId)!;
    const first = opts.first ?? pick(FIRST);
    const t = opts.target;
    const domain = pick(DOMAINS);
    const consentTs = daysAgo(int(120, 700));
    const consent: Contact["consent"] =
      opts.consent === "marketing_written"
        ? {
            type: "marketing_written",
            source: pick(["Website test-drive form", "Showroom tablet sign-in", "Trade-in appraisal form"]),
            timestamp: opts.incomplete ? null : consentTs,
            disclosureText: opts.incomplete ? "" : DISCLOSURE(`${rt.name} ${rt.city}`),
          }
        : opts.consent === "service_only"
          ? { type: "service_only", source: "Service lane check-in", timestamp: consentTs, disclosureText: `Service reminders and appointment updates from ${rt.name} ${rt.city}.` }
          : { type: "none", source: "Imported lead list", timestamp: null, disclosureText: "" };
    const budgetMin = Math.floor((t.listPrice * (0.86 + rand() * 0.06)) / 500) * 500;
    const budgetMax = Math.ceil((t.listPrice * (0.98 + rand() * 0.06)) / 500) * 500;
    const otherBody = pick<BodyType>(["sedan", "suv", "truck"]);
    const c: Contact = {
      id: opts.id ?? `c-${String(n).padStart(3, "0")}`,
      rooftopId: opts.rooftopId,
      firstName: first,
      lastNameInitial: pick("ABCDEFGHJKLMNPRSTW".split("")),
      phoneMasked: maskPhone(String(int(1000, 9999))),
      emailMasked: maskEmail(first.toLowerCase(), domain),
      emailUnsubscribed: rand() < 0.04,
      timezone: opts.tz ?? pick(TZ[opts.rooftopId]!),
      interest: {
        bodies: rand() < 0.25 && otherBody !== t.body ? [t.body, otherBody] : [t.body],
        makes: [t.make],
        models: rand() < 0.7 ? [t.model] : [],
        budgetMin,
        budgetMax,
        yearMin: Math.max(2018, t.year - int(0, 2)),
        maxMiles: Math.min(75000, Math.ceil((t.miles + int(3, 15) * 1000) / 5000) * 5000),
        leaseEndsAt: opts.leaseInDays !== undefined ? daysAhead(opts.leaseInDays) : rand() < 0.18 ? daysAhead(int(15, 160)) : undefined,
        lastInquiryAt: daysAgo(opts.inquiryDaysAgo ?? int(12, 320)),
        lastVehicleViewed: `${t.year} ${t.model}`,
      },
      consent,
      suppression: opts.optedOut ? { status: "opted_out", at: daysAgo(int(3, 40)), keyword: pick(["STOP", "UNSUBSCRIBE", "QUIT"]) } : { status: "active" },
      lastMarketingAt: opts.recentMarketingDaysAgo !== undefined ? daysAgo(opts.recentMarketingDaysAgo) : rand() < 0.15 ? daysAgo(int(2, 13)) : rand() < 0.5 ? daysAgo(int(20, 120)) : undefined,
    };
    contacts.push(c);
    return c;
  }

  // Curated demo contacts (fixed ids). Each is checked against the holdout hash below.
  const rav4Fans = ["Priya", "Marcus", "Elena", "Andre", "Grace"].map((first, i) =>
    addContact({ id: `c-rav4-${i + 1}`, rooftopId: "rt-dal", first, target: demoRav4, consent: "marketing_written",
      inquiryDaysAgo: 40 + i * 9, recentMarketingDaysAgo: 30 + i, tz: i === 3 ? "America/New_York" : "America/Chicago" }));
  // Email-only (incomplete consent record) RAV4 fan, so the outreach summary shows the split.
  addContact({ id: "c-rav4-6", rooftopId: "rt-dal", first: "Tyler", target: demoRav4, consent: "marketing_written", incomplete: true, inquiryDaysAgo: 75, recentMarketingDaysAgo: 45 });
  // Service-only RAV4 fan: matched, but the Guard blocks sales outreach (L2).
  addContact({ id: "c-rav4-7", rooftopId: "rt-dal", first: "Rosa", target: demoRav4, consent: "service_only", inquiryDaysAgo: 90, recentMarketingDaysAgo: 60 });
  addContact({ id: "c-maya", rooftopId: "rt-sac", first: "Maya", target: demoCrv, consent: "marketing_written", inquiryDaysAgo: 46, recentMarketingDaysAgo: 35, tz: "America/Los_Angeles" });
  addContact({ id: "c-jordan", rooftopId: "rt-dal", first: "Jordan", target: demoF150, consent: "marketing_written", inquiryDaysAgo: 52, recentMarketingDaysAgo: 40, tz: "America/Chicago" });
  addContact({ id: "c-optout", rooftopId: "rt-dal", first: "Hannah", target: demoF150, consent: "marketing_written", optedOut: true, inquiryDaysAgo: 70 });

  // Fill to 150 with the PRD mix: ~60% marketing_written, 25% service_only, 15% none; 4 opted out total.
  const curated = contacts.length;
  const plan: Contact["consent"]["type"][] = [];
  const total = 150;
  const wantMarketing = Math.round(total * 0.6) - contacts.filter((c) => c.consent.type === "marketing_written").length;
  const wantService = Math.round(total * 0.25) - contacts.filter((c) => c.consent.type === "service_only").length;
  for (let i = 0; i < wantMarketing; i++) plan.push("marketing_written");
  for (let i = 0; i < wantService; i++) plan.push("service_only");
  while (plan.length < total - curated) plan.push("none");
  plan.sort(() => rand() - 0.5);
  let optOutsLeft = 4 - contacts.filter((c) => c.suppression.status === "opted_out").length;
  let incompleteLeft = 3;
  plan.forEach((consent, i) => {
    const rooftopId = i % 2 === 0 ? "rt-dal" : "rt-sac";
    const pool = targetable.filter((u) => u.rooftopId === rooftopId);
    const isMkt = consent === "marketing_written";
    const optedOut = isMkt && optOutsLeft > 0 && i % 17 === 5 ? (optOutsLeft--, true) : false;
    const incomplete = isMkt && !optedOut && incompleteLeft > 0 && i % 23 === 7 ? (incompleteLeft--, true) : false;
    addContact({ rooftopId, target: pick(pool), consent, optedOut, incomplete });
  });

  // ---------- Engagements (from the real match run at the anchor) ----------
  const matches = match(units, contacts, anchor, DEFAULT_POLICY);
  const engagements: Engagement[] = [];
  const live = matches.filter((m) => !m.holdout && m.eligibility.sms);
  // Demo RAV4: exactly two engaged buyers (PRD §16 step 2).
  // Prefer the dedicated RAV4 shoppers so the engaged buyers actually asked about a RAV4.
  const ravLive = live.filter((m) => m.vin === demoRav4.vin).sort((a, b) => Number(b.contactId.startsWith("c-rav4")) - Number(a.contactId.startsWith("c-rav4")));
  ravLive.slice(0, 2).forEach((m, i) =>
    engagements.push({ contactId: m.contactId, vin: m.vin, state: i === 0 ? "appointment" : "engaged", at: daysAgo(3 + i) }));
  for (const m of live) {
    if (m.vin === demoRav4.vin || m.contactId === "c-maya" || m.contactId === "c-jordan") continue;
    const r = rand();
    if (r < 0.28) {
      const state = r < 0.06 ? "showed" : r < 0.13 ? "appointment" : "engaged";
      engagements.push({ contactId: m.contactId, vin: m.vin, state, at: daysAgo(int(1, 10)) });
    }
  }

  // ---------- Pre-baked threads (PRD §13.2): built with the real reply engine + Guard ----------
  for (const id of ["c-maya", "c-jordan"]) {
    const m = matches.find((x) => x.contactId === id)!;
    engagements.push({ contactId: id, vin: m.vin, state: "engaged", at: daysAgo(2) });
  }
  const { threads, audit } = buildThreads({ rooftops, units, contacts, matches, anchor });
  // Extensions are appended with their own random streams so every PRD-era value stays identical.
  extendGroup({ rooftops, units, contacts, anchor });
  extendDemand({ units, contacts, anchor });

  const seed: SeedData = { anchor: SEED_ANCHOR, rooftops, units, contacts, engagements, threads, audit };
  validate(seed);
  return seed;
}

/** Six conversations, including the two demo scenarios (Maya / CR-V and Jordan / F-150). */
function buildThreads(args: { rooftops: Rooftop[]; units: Unit[]; contacts: Contact[]; matches: ReturnType<typeof match>; anchor: Date }) {
  const { rooftops, units, contacts, matches, anchor } = args;
  const threads: Thread[] = [];
  const audit: AuditEntry[] = [];
  const feed = new Map(units.map((u) => [u.vin, u]));
  let auditN = 0;
  const at = (daysBack: number, hh: number, mm: number, tz: string) => {
    // A wall-clock time in the contact's timezone, `daysBack` days before the anchor.
    const ymd = new Date(anchor.getTime() - daysBack * DAY).toISOString().slice(0, 10);
    return fromZonedTime(`${ymd}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`, tz);
  };

  function convo(threadId: string, contactId: string, vin: string, script: { daysBack: number; hh: number; mm: number; inbound?: string; outreach?: true }[]) {
    let contact = contacts.find((c) => c.id === contactId)!;
    const rooftop = rooftops.find((r) => r.id === contact.rooftopId)!;
    const unit = feed.get(vin)!;
    const t: Thread = { id: threadId, contactId, rooftopId: rooftop.id, vin, channel: "sms", messages: [], pricedVins: [] };
    let n = 0;
    const send = (draft: Draft, now: Date) => {
      const r = check(draft, {
        contact, rooftop, channel: "sms", now, thread: t, inventoryFeed: (v) => feed.get(v),
        feedVersion: `Inventory feed v. ${now.toISOString().slice(11, 16)} UTC`,
        alternates: candidatesFor(contact, units, now, DEFAULT_POLICY, t.vin).map((a) => a.vin),
      });
      if (!r.allowed || !r.finalText) throw new Error(`Seed thread ${threadId}: Guard blocked "${draft.parts[0]?.text}"`);
      const logId = `a-seed-${String(++auditN).padStart(3, "0")}`;
      audit.push({ ...r.log, id: logId });
      const sendAt = (r.scheduledFor ?? now).toISOString();
      t.messages.push({ id: `${threadId}-m${n++}`, direction: "outbound", channel: r.channel, text: r.finalText, createdAt: sendAt, guardCheckId: logId, ...(r.scheduledFor ? { scheduledFor: sendAt } : {}) });
      if (r.effects.pricedVin && !t.pricedVins.includes(r.effects.pricedVin)) t.pricedVins.push(r.effects.pricedVin);
    };
    for (const step of script) {
      const now = at(step.daysBack, step.hh, step.mm, contact.timezone);
      if (step.outreach) {
        send(outreachDraft(unit, contact), now);
        continue;
      }
      const text = step.inbound!;
      t.messages.push({ id: `${threadId}-m${n++}`, direction: "inbound", channel: "sms", text, createdAt: now.toISOString() });
      const kw = detectOptOut(text);
      if (kw) {
        contact = { ...contact, suppression: { status: "opted_out", at: now.toISOString(), keyword: kw } };
        contacts.splice(contacts.findIndex((c) => c.id === contactId), 1, contact);
      }
      const plan = planReply({ intent: classifyByRules(text), contact, unit, rooftop, now: new Date(now.getTime() + 60_000) });
      send(plan.draft, new Date(now.getTime() + 60_000));
    }
    contact = { ...contact, lastMarketingAt: t.messages.find((m) => m.direction === "outbound")?.createdAt };
    contacts.splice(contacts.findIndex((c) => c.id === contactId), 1, contact);
    threads.push(t);
  }

  const vinOf = (id: string) => matches.find((m) => m.contactId === id)!.vin;
  // Demo A lives here: mark the CR-V sold, then ask if it's still available.
  convo("th-maya", "c-maya", vinOf("c-maya"), [
    { daysBack: 2, hh: 11, mm: 5, outreach: true },
    { daysBack: 2, hh: 12, mm: 40, inbound: "Hi! Does it have leather seats? How many owners?" },
  ]);
  // Demo B lives here: ask about a monthly payment.
  // Seeded conversations avoid Sundays and federal holidays at the anchor, so the Guard sends rather than queues.
  convo("th-jordan", "c-jordan", vinOf("c-jordan"), [
    { daysBack: 2, hh: 10, mm: 15, outreach: true },
    { daysBack: 2, hh: 18, mm: 2, inbound: "Looks good. Does it have the tow package?" },
  ]);
  convo("th-priya", "c-rav4-1", vinOf("c-rav4-1"), [
    { daysBack: 7, hh: 10, mm: 30, outreach: true },
    { daysBack: 7, hh: 13, mm: 12, inbound: "Yes! Can I come see it this week?" },
  ]);
  convo("th-marcus", "c-rav4-2", vinOf("c-rav4-2"), [
    { daysBack: 3, hh: 16, mm: 20, outreach: true },
    { daysBack: 3, hh: 17, mm: 45, inbound: "Can you do any better on the price?" },
  ]);
  const tradeIn = matches.find((m) => !m.holdout && m.eligibility.sms && !["c-maya", "c-jordan"].includes(m.contactId) && !m.contactId.startsWith("c-rav4") && feed.get(m.vin)!.rooftopId === "rt-sac")!;
  convo("th-trade", tradeIn.contactId, tradeIn.vin, [
    { daysBack: 5, hh: 9, mm: 40, outreach: true },
    { daysBack: 5, hh: 11, mm: 5, inbound: "Maybe. I have a trade-in, what's it worth?" },
  ]);
  // A shopper who opted out: one confirmation, then nothing.
  const stopper = matches.find((m) => !m.holdout && m.eligibility.sms && m.contactId !== tradeIn.contactId && !["c-maya", "c-jordan"].includes(m.contactId) && !m.contactId.startsWith("c-rav4") && feed.get(m.vin)!.rooftopId === "rt-dal")!;
  convo("th-stop", stopper.contactId, stopper.vin, [
    { daysBack: 6, hh: 15, mm: 0, outreach: true },
    { daysBack: 6, hh: 15, mm: 22, inbound: "STOP" },
  ]);
  return { threads, audit };
}

/**
 * Build 2 (docs/extensions.md §2): Studio media metadata and listing views for every unit, buyers asking
 * for models no store has (the buy list), and owned vehicles for service customers (service lane).
 */
function extendDemand(args: { units: Unit[]; contacts: Contact[]; anchor: Date }) {
  const { units, contacts, anchor } = args;
  const rand = mulberry32(RNG_SEED + 2);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const at = (d: number) => new Date(anchor.getTime() + d * DAY).toISOString();

  // Media: good by default; two Sacramento cars with a cut due soon get weak media and weak traffic.
  const BASE_VIEWS: Record<BodyType, number> = { suv: 140, sedan: 110, truck: 120, coupe: 60, hatchback: 70, minivan: 80 };
  const weak = new Set(units.filter((u) => u.rooftopId === "rt-sac" && (u.model === "Model 3" || u.model === "Outback")).map((u) => u.vin));
  for (const u of units) {
    const shotAt = new Date(Date.parse(u.acquiredAt) + DAY).toISOString();
    if (weak.has(u.vin)) {
      u.mediaQuality = { photoCount: int(9, 14), hasInterior: false, has360: false, consistentBackground: false, shotAt };
      u.vdpViews7d = int(30, 50);
    } else {
      u.mediaQuality = { photoCount: int(28, 42), hasInterior: rand() < 0.92, has360: rand() < 0.55, consistentBackground: rand() < 0.9, shotAt };
      u.vdpViews7d = Math.round(BASE_VIEWS[u.body] * (0.8 + rand() * 0.5));
    }
  }

  // Demand the lots can't serve. Some buyers are picky (newer, fewer miles, no timing points), so nothing
  // on the lot clears the threshold for them: that's the "strong gap".
  const FIRST = ["Abby", "Ben", "Cora", "Dev", "Ella", "Finn", "Gia", "Hugo", "Ines", "Jack", "Kai", "Lena", "Max", "Nora", "Oscar", "Pia", "Rhys", "Sana", "Theo", "Uma", "Vik", "Wes", "Yara", "Zane"];
  const DEMAND: { rt: string; make: string; model: string; body: BodyType; budget: [number, number]; n: number; picky: number }[] = [
    { rt: "rt-dal", make: "Honda", model: "CR-V", body: "suv", budget: [25000, 30000], n: 9, picky: 3 },
    { rt: "rt-dal", make: "Toyota", model: "4Runner", body: "suv", budget: [36000, 42000], n: 6, picky: 2 },
    { rt: "rt-dal", make: "Honda", model: "Pilot", body: "suv", budget: [33000, 38000], n: 5, picky: 1 },
    { rt: "rt-sac", make: "Toyota", model: "Prius", body: "hatchback", budget: [24000, 28000], n: 6, picky: 2 },
    { rt: "rt-sac", make: "Ford", model: "Maverick", body: "truck", budget: [26000, 31000], n: 4, picky: 1 },
    { rt: "rt-ftw", make: "Toyota", model: "4Runner", body: "suv", budget: [37000, 43000], n: 4, picky: 4 },
  ];
  let n = 0;
  for (const d of DEMAND) {
    for (let i = 0; i < d.n; i++) {
      n++;
      const first = pick(FIRST);
      const picky = i < d.picky;
      const lo = d.budget[0] + int(-2, 2) * 500;
      const hi = d.budget[1] + int(-2, 2) * 500;
      const tz = d.rt === "rt-sac" ? "America/Los_Angeles" : "America/Chicago";
      contacts.push({
        id: `c-x-buy-${String(n).padStart(3, "0")}`, rooftopId: d.rt, firstName: first, lastNameInitial: pick("ABCDEFGHKLMNPRSTW".split("")),
        phoneMasked: maskPhone(String(int(1000, 9999))), emailMasked: maskEmail(first.toLowerCase(), pick(["example.com", "example.net"])),
        emailUnsubscribed: false, timezone: tz,
        interest: {
          bodies: [d.body], makes: [d.make], models: [d.model], budgetMin: lo, budgetMax: hi,
          yearMin: picky ? 2023 : 2019 + int(0, 2), maxMiles: picky ? 20000 : int(8, 12) * 5000,
          leaseEndsAt: !picky && rand() < 0.35 ? at(int(10, 80)) : undefined,
          lastInquiryAt: picky ? at(-int(3, 25)) : at(-int(35, 170)),
          lastVehicleViewed: `${2020 + int(0, 3)} ${d.model}`,
        },
        consent: { type: "marketing_written", source: pick(["Website test-drive form", "Showroom tablet sign-in"]), timestamp: at(-int(60, 500)), disclosureText: "By checking this box I agree to receive marketing texts and calls from Lakeside Motors, including by automated means, at the number provided. Consent is not a condition of purchase. Msg & data rates may apply. Reply STOP to opt out." },
        suppression: { status: "active" },
        lastMarketingAt: rand() < 0.5 ? at(-int(20, 90)) : undefined,
      });
    }
  }

  // Service customers' own cars (DMS service history). Rosa is the demo: a 2021 CR-V, visit in 4 days.
  const OWNED: [string, string, BodyType][] = [["Honda", "CR-V", "suv"], ["Toyota", "4Runner", "suv"], ["Honda", "Pilot", "suv"], ["Toyota", "Prius", "hatchback"],
    ["Toyota", "Camry", "sedan"], ["Honda", "Civic", "sedan"], ["Ford", "F-150", "truck"], ["Nissan", "Rogue", "suv"], ["Ford", "Maverick", "truck"]];
  for (const c of contacts) {
    if (c.consent.type !== "service_only") continue;
    if (c.id === "c-rav4-7") {
      c.ownedVehicle = { year: 2021, make: "Honda", model: "CR-V", body: "suv", miles: 28400, nextServiceAt: at(4) };
      continue;
    }
    const [make, model, body] = pick(OWNED);
    const year = 2017 + int(0, 6);
    c.ownedVehicle = { year, make, model, body, miles: Math.max(4000, (2026 - year) * int(8, 15) * 1000), nextServiceAt: rand() < 0.6 ? at(int(1, 60)) : undefined };
  }
}

const CORE_ROOFTOPS = new Set(["rt-dal", "rt-sac"]);
/** PRD-era contacts. Extension contacts at the original stores use the "c-x-" id prefix. */
export const isCoreContact = (c: Contact) => CORE_ROOFTOPS.has(c.rooftopId) && !c.id.startsWith("c-x-");

/**
 * Build 1 (docs/extensions.md §1A): coordinates for every store, plus a third fictional store,
 * Lakeside Motors Fort Worth, 32 miles from Dallas. It has a few fresh cars and its own CRM buyers,
 * some of whom want cars that are aging in Dallas.
 */
function extendGroup(args: { rooftops: Rooftop[]; units: Unit[]; contacts: Contact[]; anchor: Date }) {
  const { rooftops, units, contacts, anchor } = args;
  const rand = mulberry32(RNG_SEED + 1);
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const daysAgo = (d: number, hour = 15) => {
    const t = new Date(anchor.getTime() - d * DAY);
    t.setUTCHours(hour, int(0, 59), 0, 0);
    return t.toISOString();
  };
  const COORDS: Record<string, [number, number]> = { "rt-dal": [32.7767, -96.797], "rt-sac": [38.5816, -121.4944] };
  for (const r of rooftops) if (COORDS[r.id]) [r.lat, r.lng] = COORDS[r.id]!;
  rooftops.push({
    id: "rt-ftw", groupId: "lakeside", name: "Lakeside Motors", city: "Fort Worth", state: "TX",
    timezone: "America/Chicago", docFeeMax: 150, mandatoryAddOns: [], floorplanAPR: 0.085, lat: 32.7555, lng: -97.3308,
  });

  const WMI: Record<string, string> = { Chevrolet: "1GC", Toyota: "4T1", Ford: "3FM", Kia: "3KP", Hyundai: "KM8" };
  const COLORS: [string, string][] = [["Lunar Silver", "#b8bcc4"], ["Pearl White", "#eeeeec"], ["Deep Blue", "#23407a"], ["Midnight Black", "#1d1f24"]];
  const LADDER: PriceLadderStep[] = [{ day: 30, cut: 500 }, { day: 55, cut: 500 }, { day: 75, cut: 750 }, { day: 90, cut: 1000 }];
  const ROWS: [number, string, string, string, BodyType, number, number, number][] = [
    [2022, "Chevrolet", "Silverado 1500", "LT", "truck", 38995, 9, 29800],
    [2021, "Toyota", "Camry", "SE", "sedan", 25995, 14, 31200],
    [2022, "Ford", "Bronco Sport", "Big Bend", "suv", 28495, 6, 18400],
    [2021, "Kia", "Forte", "LXS", "sedan", 17995, 18, 27100],
    [2020, "Hyundai", "Kona", "SEL", "suv", 18995, 21, 39900],
  ];
  for (const [year, make, model, trim, body, list, days, miles] of ROWS) {
    const vin = buildVin(WMI[make]!, Array.from({ length: 5 }, () => pick(VIN_CHARS.split(""))).join(""), year, pick("ABCDEFGHJKLMNPRSTUVWXYZ".split("")), String(int(100000, 999999)));
    const recon = int(6, 12) * 100;
    const gross = Math.round((list * (0.06 + rand() * 0.03)) / 50) * 50;
    const [color, colorHex] = pick(COLORS);
    const acquiredAt = daysAgo(days, 14);
    units.push({
      vin, rooftopId: "rt-ftw", year, make, model, trim, body, miles, color, colorHex,
      listPrice: list, unitCost: list - recon - gross, reconCost: recon, acquiredAt, status: "available", statusChangedAt: acquiredAt,
      priceLadder: LADDER, cutsTaken: [], wholesaleEstimate: list - recon - gross - int(6, 14) * 100, rebates: [],
      vinFacts: { owners: rand() < 0.6 ? 1 : 2, serviceRecords: int(2, 12), lastServiceAt: daysAgo(int(20, 200)), accidents: 0, features: ["Apple CarPlay", "Rear camera", "Heated seats"].slice(0, int(1, 3)) },
      media: (["front", "side", "rear"] as const).map((a) => ({ vin, url: `studio-preview://${vin}/${a}`, kind: "studio_preview" as const, label: "Studio AI preview" })),
    });
  }

  const FIRST = ["Avery", "Brooke", "Carlos", "Dana", "Emeka", "Farah", "Gavin", "Hiro", "Iris", "Jalen", "Kira", "Leon", "Mira", "Nate", "Olu"];
  const DISCLOSURE = "By checking this box I agree to receive marketing texts and calls from Lakeside Motors Fort Worth, including by automated means, at the number provided. Consent is not a condition of purchase. Msg & data rates may apply. Reply STOP to opt out.";
  const byModel = (rt: string, model: string) => units.find((u) => u.rooftopId === rt && u.model === model)!;
  const targets: [Unit, number][] = [
    [byModel("rt-dal", "Accord"), 6], [byModel("rt-dal", "Tucson"), 5],
    ...units.filter((u) => u.rooftopId === "rt-ftw").map((u) => [u, 3] as [Unit, number]),
  ];
  let n = 0;
  for (const [t, count] of targets) {
    for (let i = 0; i < count; i++) {
      n++;
      const first = pick(FIRST);
      const consent = n % 9 === 4 ? "service_only" : n % 11 === 7 ? "none" : "marketing_written";
      const consentTs = daysAgo(int(120, 600));
      contacts.push({
        id: `c-ftw-${String(n).padStart(3, "0")}`, rooftopId: "rt-ftw", firstName: first, lastNameInitial: pick("ABCDEGHKLMNPRSTW".split("")),
        phoneMasked: maskPhone(String(int(1000, 9999))), emailMasked: maskEmail(first.toLowerCase(), pick(["example.com", "example.net", "example.org"])),
        emailUnsubscribed: false, timezone: "America/Chicago",
        interest: {
          bodies: [t.body], makes: [t.make], models: rand() < 0.7 ? [t.model] : [],
          budgetMin: Math.floor((t.listPrice * (0.86 + rand() * 0.06)) / 500) * 500,
          budgetMax: Math.ceil((t.listPrice * (0.98 + rand() * 0.06)) / 500) * 500,
          yearMin: Math.max(2018, t.year - int(0, 2)),
          maxMiles: Math.min(75000, Math.ceil((t.miles + int(3, 15) * 1000) / 5000) * 5000),
          lastInquiryAt: daysAgo(int(35, 160)), lastVehicleViewed: `${t.year} ${t.model}`,
        },
        consent: consent === "marketing_written"
          ? { type: "marketing_written", source: pick(["Website test-drive form", "Showroom tablet sign-in"]), timestamp: consentTs, disclosureText: DISCLOSURE }
          : consent === "service_only"
            ? { type: "service_only", source: "Service lane check-in", timestamp: consentTs, disclosureText: "Service reminders and appointment updates from Lakeside Motors Fort Worth." }
            : { type: "none", source: "Imported lead list", timestamp: null, disclosureText: "" },
        suppression: { status: "active" },
        lastMarketingAt: rand() < 0.5 ? daysAgo(int(25, 120)) : undefined,
      });
    }
  }

  // Price-drop demo (§1B): three Dallas shoppers who want "any SUV" just under the Tucson's price and
  // with a tighter mileage limit. At today's price they score 47 (body 25 + near budget 12 + year 10),
  // below the match threshold; the next $500 cut puts the car in their budget band (60). So they are
  // not counted as the Tucson's buyers today, and the cut is what brings them in.
  const tucson = byModel("rt-dal", "Tucson");
  ["Paige", "Quinn", "Reza"].forEach((first, i) => {
    const max = Math.floor((tucson.listPrice - 250) / 1.1 / 50) * 50; // ×1.1 lands between new and old price
    contacts.push({
      id: `c-x-drop-${i + 1}`, rooftopId: "rt-dal", firstName: first, lastNameInitial: "ABC"[i]!,
      phoneMasked: maskPhone(String(int(1000, 9999))), emailMasked: maskEmail(first.toLowerCase(), "example.com"),
      emailUnsubscribed: false, timezone: "America/Chicago",
      interest: {
        bodies: ["suv"], makes: [], models: [], budgetMin: max - 3000, budgetMax: max,
        yearMin: 2020, maxMiles: 20000, lastInquiryAt: daysAgo(12 + i * 4), lastVehicleViewed: "2022 Tucson",
      },
      consent: { type: "marketing_written", source: "Website test-drive form", timestamp: daysAgo(200 + i * 30), disclosureText: DISCLOSURE.replace("Fort Worth", "Dallas") },
      suppression: { status: "active" },
      lastMarketingAt: daysAgo(40 + i),
    });
  });
}

/** Fails loudly if the seed drifts from PRD §13.2 (checked on the PRD's two stores) or the extensions break. */
function validate(seed: SeedData) {
  const now = new Date(seed.anchor);
  const days = (u: Unit) => Math.floor((now.getTime() - Date.parse(u.acquiredAt)) / DAY);
  const coreUnits = seed.units.filter((u) => CORE_ROOFTOPS.has(u.rooftopId));
  const coreContacts = seed.contacts.filter(isCoreContact);
  const aging = coreUnits.filter((u) => days(u) >= 30);
  const b1 = aging.filter((u) => days(u) < 45).length;
  const b2 = aging.filter((u) => days(u) >= 45 && days(u) < 60).length;
  const b3 = aging.filter((u) => days(u) >= 60).length;
  const errs: string[] = [];
  if (coreUnits.length !== 40) errs.push(`units=${coreUnits.length}`);
  if (aging.length !== 18 || b1 !== 6 || b2 !== 7 || b3 !== 5) errs.push(`aging buckets ${aging.length}: ${b1}/${b2}/${b3}`);
  if (coreUnits.filter((u) => u.status === "in_transit").length !== 1) errs.push("in_transit != 1");
  if (coreUnits.filter((u) => u.status === "pending").length !== 2) errs.push("pending != 2");
  if (coreContacts.length !== 150) errs.push(`contacts=${coreContacts.length}`);
  // 4 opted out in the CRM + 1 who texts STOP in a pre-baked thread.
  if (coreContacts.filter((c) => c.suppression.status === "opted_out").length !== 5) errs.push("opted_out != 5");
  if (seed.threads.length !== 6) errs.push(`threads=${seed.threads.length}`);
  if (seed.audit.some((a) => a.result !== "sent")) errs.push(`seeded messages not all sent: ${seed.audit.filter((a) => a.result !== "sent").map((a) => a.contactId).join(",")}`);
  const tzs = new Set(seed.contacts.map((c) => c.timezone));
  for (const tz of ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"]) if (!tzs.has(tz)) errs.push(`missing tz ${tz}`);

  const matches = poolAt(seed, now);
  const engagedPairs = new Set(seed.engagements.filter((e) => e.state !== "contacted").map((e) => `${e.contactId}|${e.vin}`));
  const counts = matchCounts(matches, engagedPairs);
  const agingAvail = aging.filter((u) => u.status === "available");
  const zero = agingAvail.filter((u) => !counts.get(u.vin)?.matched);
  if (zero.length < 3) errs.push(`zero-buyer aging units=${zero.length}`);

  const rav = seed.units.find((u) => u.model === "RAV4" && u.rooftopId === "rt-dal")!;
  const rc = counts.get(rav.vin);
  if (rc?.engaged !== 2) errs.push(`demo RAV4 engaged=${rc?.engaged}`);
  const rt = seed.rooftops.find((r) => r.id === rav.rooftopId)!;
  const d = decide(rav, rt, rc ?? { matched: 0, engaged: 0 }, now);
  if (d.action !== "hold" || d.holdDays !== 10 || d.math.nextCut !== 500) errs.push(`demo RAV4 decision ${d.action}/${d.holdDays}/${d.math.nextCut}`);
  for (const id of ["c-maya", "c-jordan"]) {
    const m = matches.find((x) => x.contactId === id);
    if (!m || m.holdout) errs.push(`${id} not in the buyer pool`);
    if (!seed.threads.some((t) => t.contactId === id)) errs.push(`${id} has no thread`);
  }
  if (!matches.find((x) => x.contactId === "c-maya")?.alternates.length) errs.push("c-maya has no alternate for the sold pivot");
  if (isHoldout("c-maya", "rt-sac")) errs.push("c-maya in holdout");

  // Build 1: at least one Dallas car should be worth moving to Fort Worth; Sacramento (1,700 mi away) never.
  const plan = transferPlan(seed.units, seed.contacts, seed.rooftops, now);
  const decisions = aging.filter((u) => u.status === "available").map((u) =>
    decide(u, seed.rooftops.find((r) => r.id === u.rooftopId)!, counts.get(u.vin) ?? { matched: 0, engaged: 0 }, now, undefined, plan.get(u.vin) ?? []));
  const transfers = decisions.filter((x) => x.action === "transfer");
  if (!transfers.some((x) => x.transfer?.rooftopId === "rt-ftw")) errs.push("no Dallas → Fort Worth transfer recommended");
  if (transfers.some((x) => x.transfer?.rooftopId === "rt-sac" || seed.units.find((u) => u.vin === x.vin)?.rooftopId === "rt-sac")) errs.push("a Sacramento transfer was recommended");
  if (decide(rav, rt, rc ?? { matched: 0, engaged: 0 }, now, undefined, plan.get(rav.vin) ?? []).action !== "hold") errs.push("demo RAV4 no longer Hold with transfers on");

  // Build 2: a Dallas CR-V gap, a strong Sacramento Prius gap, Rosa's service-lane CR-V, a reshoot flag.
  const clusters = buyList(seed.units, seed.contacts, seed.rooftops, now);
  const crv = clusters.find((k) => k.rooftopId === "rt-dal" && k.model === "CR-V");
  if (!crv || crv.askedGap < 5) errs.push(`Dallas CR-V cluster askedGap=${crv?.askedGap}`);
  const prius = clusters.find((k) => k.rooftopId === "rt-sac" && k.model === "Prius");
  if (!prius || prius.strongGap < 2) errs.push(`Sacramento Prius strongGap=${prius?.strongGap}`);
  if (!serviceOpportunities(seed.contacts, clusters, now).some((o) => o.contact.id === "c-rav4-7")) errs.push("no service-lane opportunity for Rosa");
  const views = segmentViews(seed.units);
  const m3 = seed.units.find((u) => u.model === "Model 3")!;
  const m3dec = decide(m3, seed.rooftops.find((r) => r.id === m3.rooftopId)!, counts.get(m3.vin) ?? { matched: 0, engaged: 0 }, now);
  if (!reshootAdvice({ unit: m3, days: days(m3), nextCutInDays: m3dec.math.nextCutInDays, contacted: 0, engaged: 0, segmentMedian: views.get(m3.body) })) errs.push("Model 3 not flagged for a reshoot");
  const ravDec = decide(rav, rt, rc ?? { matched: 0, engaged: 0 }, now);
  if (reshootAdvice({ unit: rav, days: days(rav), nextCutInDays: ravDec.math.nextCutInDays, contacted: 0, engaged: 2, segmentMedian: views.get(rav.body) })) errs.push("demo RAV4 flagged for a reshoot");
  if (errs.length) throw new Error("Seed validation failed:\n  " + errs.join("\n  "));
}

/** Nightly matches plus buyers already in a conversation (same as the app's buyer pool). */
export function poolAt(seed: Pick<SeedData, "units" | "contacts" | "engagements">, now: Date) {
  return withActiveConversations(match(seed.units, seed.contacts, now, DEFAULT_POLICY), seed.engagements, seed.contacts, seed.units, now);
}

function render(seed: SeedData): string {
  return `// GENERATED by scripts/seed.ts (npm run seed). Do not edit by hand.
// Fixed PRNG seed; fictional people; masked contact details on reserved example.* domains.
import type { SeedData } from "@/lib/types";

// A compact JSON string parses faster than an equivalent object literal and keeps the bundle small.
export const SEED: SeedData = JSON.parse(${JSON.stringify(JSON.stringify(seed))});
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const seed = generateSeed();
  const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/data/seed.ts");
  writeFileSync(out, render(seed));
  const now = new Date(seed.anchor);
  const matches = poolAt(seed, now);
  const engaged = new Set(seed.engagements.filter((e) => e.state !== "contacted").map((e) => `${e.contactId}|${e.vin}`));
  const counts = matchCounts(matches, engaged);
  const plan = transferPlan(seed.units, seed.contacts, seed.rooftops, now);
  console.log(`wrote ${path.relative(process.cwd(), out)}: ${seed.units.length} units, ${seed.contacts.length} contacts, ${matches.length} matches (${matches.filter((m) => m.holdout).length} holdout), ${seed.engagements.length} engagements`);
  for (const u of seed.units) {
    const dd = Math.floor((now.getTime() - Date.parse(u.acquiredAt)) / DAY);
    if (dd < 30) continue;
    const c = counts.get(u.vin) ?? { matched: 0, engaged: 0, holdout: 0 };
    const dec = decide(u, seed.rooftops.find((r) => r.id === u.rooftopId)!, c, now, undefined, plan.get(u.vin) ?? []);
    console.log(`  ${String(dd).padStart(3)}d ${u.rooftopId} ${`${u.year} ${u.make} ${u.model}`.padEnd(28)} m=${c.matched} e=${c.engaged} h=${c.holdout}  ${dec.action.padEnd(9)} ${dec.reasonLine}`);
  }
}

export { render };
