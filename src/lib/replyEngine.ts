import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import type { Contact, Rooftop, TaskKind, Unit } from "./types";
import type { Intent } from "./classifier";
import { FNI_HANDOFF_TEXT, OPT_OUT_CONFIRMATION_TEXT, isQuietTime, llm, priceToken, tpl, type Draft } from "./guard";
import { isFederalHoliday } from "./holidays";
import { QUIET_HOURS } from "./policy";
import { ymm } from "./format";
import { DAY_MS } from "./time";

// Vini stand-in (PRD §12.5): deterministic templates per intent, filled from structured data.
// Every draft still goes through the Guard. Prices appear only as tokens.

export interface ReplyPlan {
  draft: Draft;
  crmTask?: { kind: TaskKind; title: string; note: string; assignee: string };
  suppressSales?: boolean;
}

const SLOT_TIMES = ["10:00", "14:30", "17:00"];

/** Next two open test-drive slots inside contact-local quiet hours (Mon–Sat, not holidays), at least 2h out. */
export function nextSlots(now: Date, tz: string, count = 2): Date[] {
  const out: Date[] = [];
  const earliest = now.getTime() + 2 * 3_600_000;
  for (let d = 0; d < 14 && out.length < count; d++) {
    const day = formatInTimeZone(new Date(now.getTime() + d * DAY_MS), tz, "yyyy-MM-dd");
    if (isFederalHoliday(day) || formatInTimeZone(new Date(now.getTime() + d * DAY_MS), tz, "i") === "7") continue;
    for (const t of SLOT_TIMES) {
      const at = fromZonedTime(`${day}T${t}:00`, tz);
      const h = Number(t.slice(0, 2));
      if (at.getTime() >= earliest && h >= QUIET_HOURS.startHour && h < QUIET_HOURS.endHour && !isQuietTime(at, tz).quiet) out.push(at);
      if (out.length === count) break;
    }
  }
  return out;
}

function vehicleFacts(u: Unit, tz: string): string {
  const f = u.vinFacts;
  const owners = f.owners === 1 ? "It's a one-owner car" : `It has had ${f.owners} owners`;
  const accidents = f.accidents === 0 ? "no reported accidents" : `${f.accidents} reported accident`;
  return `${owners} with ${accidents}, ${f.serviceRecords} service records on file, last serviced in ${formatInTimeZone(new Date(f.lastServiceAt), tz, "MMMM yyyy")}. Highlights: ${f.features.slice(0, 3).join(", ")}.`;
}

export function planReply(args: {
  intent: Intent;
  contact: Contact;
  unit: Unit;
  rooftop: Rooftop;
  now: Date;
  /** Demo B: simulate the raw AI draft that quotes a payment, so the Guard can be seen catching it. */
  simulateUnsafeDraft?: boolean;
}): ReplyPlan {
  const { intent, contact, unit, rooftop, now } = args;
  const car = ymm(unit, false);
  const vin = unit.vin;
  switch (intent) {
    case "interested": {
      const [a, b] = nextSlots(now, contact.timezone);
      const fmt = (d: Date) => formatInTimeZone(d, contact.timezone, "EEE h:mm a");
      return {
        draft: { kind: "reply", vin, parts: [tpl(`Yes, the ${car} is here. I can hold it for a test drive ${a ? fmt(a) : "this week"}${b ? ` or ${fmt(b)}` : ""}. Which works for you?`)] },
      };
    }
    case "vehicle_question":
      return { draft: { kind: "reply", vin, parts: [tpl(`Good question. ${vehicleFacts(unit, contact.timezone)}`)] } };
    case "price_objection":
      return {
        draft: { kind: "reply", vin, parts: [tpl(`I hear you. The total price is ${priceToken(vin)}. I can't change pricing here, but a sales manager can walk you through it. Want me to have them call you?`)] },
        crmTask: { kind: "follow_up", title: `Price follow-up: ${contact.firstName} on the ${car}`, note: "Shopper pushed back on price. Automation restated the total price only; no negotiation.", assignee: "Sales manager" },
      };
    case "payment_question":
      if (args.simulateUnsafeDraft) {
        // What an unguarded model might write. The Guard must block this (L9) and rewrite it.
        return { draft: { kind: "reply", vin, parts: [llm("Great choice! With some money down you'd be around $389/mo at a low APR, and you're basically pre-approved.")] } };
      }
      return {
        draft: { kind: "reply", vin, parts: [tpl(FNI_HANDOFF_TEXT)] },
        crmTask: { kind: "fni_handoff", title: `F&I: payment question from ${contact.firstName}`, note: `Shopper asked about payments on the ${car} (${vin}). Call back with exact figures and full disclosures.`, assignee: "F&I desk" },
      };
    case "trade_in":
      return {
        draft: { kind: "reply", vin, parts: [tpl("Happy to look at your trade. A manager will reach out to set up a quick appraisal.")] },
        crmTask: { kind: "trade_in", title: `Trade-in appraisal: ${contact.firstName}`, note: `Shopper has a trade-in and is looking at the ${car} (${vin}).`, assignee: "Used-car manager" },
      };
    case "bought_elsewhere":
      return { draft: { kind: "reply", vin, parts: [tpl("Congratulations on the new car! I'll stop sending vehicle updates. Enjoy it.")] }, suppressSales: true };
    case "wrong_person":
      return { draft: { kind: "reply", vin, parts: [tpl("Sorry about that. I'll remove this number from our sales list.")] }, suppressSales: true };
    case "stop":
      return { draft: { kind: "opt_out_confirmation", parts: [tpl(OPT_OUT_CONFIRMATION_TEXT(rooftop))] } };
    case "other":
      return {
        draft: { kind: "reply", vin, parts: [tpl("Thanks for the message. Someone from our team will follow up shortly.")] },
        crmTask: { kind: "follow_up", title: `Reply needs a human: ${contact.firstName}`, note: "Vini could not classify the reply. Please read the thread and respond.", assignee: "BDC" },
      };
  }
}
