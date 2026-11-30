import { describe, expect, it } from "vitest";
import { classifyByRules, shortCircuit } from "@/lib/classifier";
import { explainTemplate, isSafeExplanation } from "@/lib/explain";
import { nextSlots, planReply } from "@/lib/replyEngine";
import { check, FNI_HANDOFF_TEXT, isQuietTime } from "@/lib/guard";
import { candidatesFor, match, withActiveConversations } from "@/lib/matchEngine";
import { formatInTimeZone } from "date-fns-tz";
import { ROOFTOP, NOW, contact, daysAgo, unit } from "./fixtures";

describe("classifier (rules first)", () => {
  it.each([
    ["STOP", "stop"],
    ["unsubscribe me", "stop"],
    ["What would my monthly be?", "payment_question"],
    ["What APR can I get?", "payment_question"],
    ["I have a trade-in", "trade_in"],
    ["I already bought one, thanks", "bought_elsewhere"],
    ["Wrong number", "wrong_person"],
    ["Can you do any better on price?", "price_objection"],
    ["Is it still available?", "interested"],
    ["Can I see it Saturday?", "interested"],
    ["How many owners has it had?", "vehicle_question"],
    ["Yes!", "interested"],
    ["hmm", "other"],
  ])("%s → %s", (text, intent) => {
    expect(classifyByRules(text)).toBe(intent);
  });
  it("STOP and payment short-circuit before any model call", () => {
    expect(shortCircuit("STOP")).toBe("stop");
    expect(shortCircuit("how much per month")).toBe("payment_question");
    expect(shortCircuit("Is it still available?")).toBeNull();
  });
});

describe("explainMatch fallback", () => {
  it("template is short, digit-free and passes the output rule", () => {
    const t = explainTemplate(["BODY_MATCH", "MAKE_MODEL_MATCH", "BUDGET_FIT", "LEASE_ENDING"]);
    expect(t).toBe("Fits on the body style they want, the make they shopped and a price inside their budget.");
    expect(isSafeExplanation(t)).toBe(true);
  });
  it("rejects AI output with digits, $ or more than 18 words", () => {
    expect(isSafeExplanation("Fits their budget of 25k")).toBe(false);
    expect(isSafeExplanation("Only $ away from budget")).toBe(false);
    expect(isSafeExplanation(Array(19).fill("word").join(" "))).toBe(false);
  });
});

describe("reply engine", () => {
  const tz = "America/Chicago";
  it("offers the next two slots inside quiet hours, never on Sunday", () => {
    const sat8pm = new Date("2026-12-06T02:00:00Z"); // Sat Dec 5, 8:00 PM CT
    const slots = nextSlots(sat8pm, tz);
    expect(slots).toHaveLength(2);
    for (const s of slots) {
      expect(isQuietTime(s, tz).quiet).toBe(false);
      expect(formatInTimeZone(s, tz, "EEE")).not.toBe("Sun");
    }
    expect(formatInTimeZone(slots[0]!, tz, "EEE h:mm a")).toBe("Mon 10:00 AM");
  });

  it("vehicle questions are answered from VIN facts, not 'I'll send the Carfax'", () => {
    const u = unit();
    const plan = planReply({ intent: "vehicle_question", contact: contact(), unit: u, rooftop: ROOFTOP, now: NOW });
    const r = check(plan.draft, { contact: contact(), rooftop: ROOFTOP, channel: "sms", now: new Date("2026-12-01T17:00:00Z"), inventoryFeed: () => u });
    expect(r.finalText).toMatch(/one-owner car with no reported accidents, 6 service records/);
  });

  it("Demo B: a simulated payment draft is blocked (L9), rewritten to the F&I handoff, with a CRM task", () => {
    const u = unit();
    const plan = planReply({ intent: "payment_question", contact: contact(), unit: u, rooftop: ROOFTOP, now: NOW, simulateUnsafeDraft: true });
    const r = check(plan.draft, { contact: contact(), rooftop: ROOFTOP, channel: "sms", now: new Date("2026-12-01T17:00:00Z"), inventoryFeed: () => u,
      thread: { id: "t", messages: [{ id: "x", direction: "outbound", channel: "sms", text: "hi", createdAt: daysAgo(1) }], pricedVins: [u.vin] } });
    expect(r.action).toBe("rewrite");
    expect(r.finalText).toBe(FNI_HANDOFF_TEXT);
    expect(r.effects.crmTask?.kind).toBe("fni_handoff");
  });

  it("Demo A: the car sells mid-chat → the reply is rewritten to the next best match", () => {
    const now = new Date("2026-12-01T17:00:00Z");
    const crv = unit({ make: "Honda", model: "CR-V", status: "sold", statusChangedAt: new Date(now.getTime() - 120_000).toISOString() });
    const cx5 = unit({ make: "Mazda", model: "CX-5" });
    const c = contact({ interest: { ...contact().interest, makes: ["Honda"], models: ["CR-V"] } });
    const feed = new Map([crv, cx5].map((u) => [u.vin, u]));
    const plan = planReply({ intent: "interested", contact: c, unit: crv, rooftop: ROOFTOP, now });
    const r = check(plan.draft, { contact: c, rooftop: ROOFTOP, channel: "sms", now, inventoryFeed: (v) => feed.get(v),
      alternates: candidatesFor(c, [crv, cx5], now, undefined, crv.vin).map((a) => a.vin),
      thread: { id: "t", messages: [{ id: "x", direction: "outbound", channel: "sms", text: "hi", createdAt: daysAgo(1) }], pricedVins: [crv.vin] } });
    expect(r.action).toBe("rewrite");
    expect(r.checks[0]).toMatchObject({ rule: "L8", pass: false, detail: "VIN sold 2 min ago" });
    expect(r.rewrite?.toVin).toBe(cx5.vin);
    expect(r.finalText).toContain("Mazda CX-5");
  });

  it("bought elsewhere / wrong person suppress sales outreach", () => {
    const u = unit();
    expect(planReply({ intent: "bought_elsewhere", contact: contact(), unit: u, rooftop: ROOFTOP, now: NOW }).suppressSales).toBe(true);
    expect(planReply({ intent: "wrong_person", contact: contact(), unit: u, rooftop: ROOFTOP, now: NOW }).suppressSales).toBe(true);
  });
});

describe("buyer pool", () => {
  it("a buyer in an active conversation still counts for that car after the 14-day cooldown hides them from the nightly match", () => {
    const u = unit({ days: 50 });
    const c = contact({ lastMarketingAt: daysAgo(2) });
    expect(match([u], [c], NOW)).toEqual([]);
    const pool = withActiveConversations([], [{ contactId: c.id, vin: u.vin }], [c], [u], NOW);
    expect(pool).toHaveLength(1);
    expect(pool[0]).toMatchObject({ contactId: c.id, vin: u.vin, holdout: false });
  });
  it("opted-out contacts never re-enter the pool", () => {
    const u = unit({ days: 50 });
    const c = contact({ suppression: { status: "opted_out" } });
    expect(withActiveConversations([], [{ contactId: c.id, vin: u.vin }], [c], [u], NOW)).toEqual([]);
  });
});
