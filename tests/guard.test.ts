import { describe, expect, it } from "vitest";
import {
  applyOptOut, check, detectOptOut, disclosureLine, findPaymentTerms, FNI_HANDOFF_TEXT, isQuietTime, llm,
  nextAllowedSend, OPT_OUT_CONFIRMATION_TEXT, personKey, priceToken, tpl, type Draft, type GuardContext,
} from "@/lib/guard";
import { totalPrice } from "@/lib/pricing";
import { federalHolidays } from "@/lib/holidays";
import type { Unit } from "@/lib/types";
import { ROOFTOP, contact, daysAgo, unit } from "./fixtures";

// Contact is in America/Chicago (UTC−6 in Dec). 2026-12-01 is a Tuesday.
const TUE_11AM = new Date("2026-12-01T17:00:00Z");
const TUE_930PM = new Date("2026-12-02T03:30:00Z");
const WED_9AM = new Date("2026-12-02T15:00:00Z");

const car = unit({ listPrice: 26995, rebates: [{ name: "Military appreciation", amount: 500, conditional: true }] });
const alt = unit({ make: "Mazda", model: "CX-5", listPrice: 25995 });

function ctx(over: Partial<GuardContext> = {}, units: Unit[] = [car, alt]): GuardContext {
  const feed = new Map(units.map((u) => [u.vin, u]));
  return {
    contact: contact(),
    rooftop: ROOFTOP,
    channel: "sms",
    now: TUE_11AM,
    thread: { id: "t1", messages: [], pricedVins: [] },
    inventoryFeed: (v) => feed.get(v),
    feedVersion: "Inventory feed v. 10:42 AM",
    ...over,
  };
}
const outreach = (vin = car.vin, parts = [tpl("A close match for what you were shopping just came in: the 2021 Toyota RAV4 XLE.")]): Draft =>
  ({ kind: "outreach", vin, parts });
const reply = (parts: Draft["parts"], vin = car.vin): Draft => ({ kind: "reply", vin, parts });
const ruleOf = (r: ReturnType<typeof check>, rule: string) => r.checks.find((c) => c.rule === rule);

describe("Guard: happy path", () => {
  it("sends with disclosure, total price, suffix and STOP footer; logs 2-year retention", () => {
    const r = check(outreach(), ctx());
    expect(r.action).toBe("send");
    expect(r.allowed).toBe(true);
    const total = totalPrice(car, ROOFTOP);
    expect(r.finalText!.startsWith(disclosureLine(ROOFTOP))).toBe(true);
    expect(r.finalText).toContain(`$${total.toLocaleString("en-US")} plus tax, title and registration`);
    expect(r.finalText!.endsWith("Reply STOP to opt out.")).toBe(true);
    expect(r.checks.every((c) => c.pass)).toBe(true);
    expect(r.log.result).toBe("sent");
    expect(r.log.priceShown).toBe(total);
    expect(r.log.priceSource).toBe("Inventory feed v. 10:42 AM");
    expect(r.log.retainUntil).toBe("2028-12-01T17:00:00.000Z");
    expect(r.effects.pricedVin).toBe(car.vin);
  });
});

describe("L1/L2 consent", () => {
  it("L2: service-only contact is blocked on every channel", () => {
    const c = contact({ consent: { type: "service_only", source: "Service lane", timestamp: daysAgo(30), disclosureText: "Service reminders" } });
    expect(check(outreach(), ctx({ contact: c })).action).toBe("block");
    expect(check(outreach(), ctx({ contact: c, channel: "email" })).action).toBe("block");
    expect(ruleOf(check(outreach(), ctx({ contact: c })), "L2")!.pass).toBe(false);
  });
  it("L1: SMS without complete written consent falls back to email", () => {
    const c = contact({ consent: { type: "marketing_written", source: "Web", timestamp: null, disclosureText: "" } });
    const r = check(outreach(), ctx({ contact: c }));
    expect(r.allowed).toBe(true);
    expect(r.channel).toBe("email");
    expect(r.finalText!.endsWith("Reply STOP to opt out.")).toBe(false);
  });
  it("L1: no consent and email unsubscribed → blocked", () => {
    const c = contact({ emailUnsubscribed: true, consent: { type: "marketing_written", source: "Web", timestamp: null, disclosureText: "" } });
    const r = check(outreach(), ctx({ contact: c }));
    expect(r.action).toBe("block");
    expect(ruleOf(r, "L1")!.pass).toBe(false);
  });
  it("L1: complete written consent passes for SMS", () => {
    expect(ruleOf(check(outreach(), ctx()), "L1")!.pass).toBe(true);
  });
});

describe("L3 opt-out", () => {
  it.each(["STOP", "stop", "Quit", "END", "revoke", "OPT OUT", "opt-out", "Cancel", "UNSUBSCRIBE", "Stop texting me"])(
    "%s suppresses all marketing and allows exactly one confirmation",
    (text) => {
      const kw = detectOptOut(text);
      expect(kw).not.toBeNull();
      const c = applyOptOut(contact(), kw!, TUE_11AM);
      expect(c.suppression.status).toBe("opted_out");
      expect(check(outreach(), ctx({ contact: c })).action).toBe("block");
      expect(check(reply([tpl("Still interested?")]), ctx({ contact: c })).action).toBe("block");
      const confirm: Draft = { kind: "opt_out_confirmation", parts: [tpl(OPT_OUT_CONFIRMATION_TEXT(ROOFTOP))] };
      expect(check(confirm, ctx({ contact: c })).action).toBe("send");
      expect(check(confirm, ctx({ contact: c, optOutConfirmed: true })).action).toBe("block");
    },
  );
  it("does not treat a keyword mid-sentence as an opt-out", () => {
    expect(detectOptOut("Can I stop by Saturday?")).toBeNull();
    expect(detectOptOut("Is it still available")).toBeNull();
  });
  it("suppression is group-wide: a person opted out at another rooftop is blocked here", () => {
    const c = contact();
    expect(check(outreach(), ctx({ contact: c, groupSuppressed: new Set([personKey(c)]) })).action).toBe("block");
    expect(ruleOf(check(outreach(), ctx()), "L3")!.pass).toBe(true);
  });
});

describe("L4 quiet hours", () => {
  it("9:30 PM local queues to 9:00 AM the next allowed day", () => {
    const r = check(outreach(), ctx({ now: TUE_930PM }));
    expect(r.action).toBe("queue");
    expect(r.allowed).toBe(true);
    expect(r.scheduledFor!.toISOString()).toBe(WED_9AM.toISOString());
    expect(ruleOf(r, "L4")!.detail).toMatch(/Scheduled for Wed 9:00 AM/);
    expect(r.log.result).toBe("queued");
    expect(r.log.retainUntil).toBe("2028-12-02T15:00:00.000Z");
  });
  it("Saturday night skips Sunday and queues to Monday", () => {
    expect(nextAllowedSend(new Date("2026-12-06T03:30:00Z"), "America/Chicago").toISOString()).toBe("2026-12-07T15:00:00.000Z");
  });
  it("Sunday midday queues", () => {
    const sunNoon = new Date("2026-12-06T18:00:00Z");
    expect(isQuietTime(sunNoon, "America/Chicago")).toEqual({ quiet: true, why: "Sunday" });
    expect(check(outreach(), ctx({ now: sunNoon })).action).toBe("queue");
  });
  it("federal holidays queue (Thanksgiving, Christmas)", () => {
    expect(federalHolidays(2026).has("2026-11-26")).toBe(true);
    const thanksgivingNoon = new Date("2026-11-26T18:00:00Z");
    expect(check(outreach(), ctx({ now: thanksgivingNoon })).action).toBe("queue");
    expect(nextAllowedSend(thanksgivingNoon, "America/Chicago").toISOString()).toBe("2026-11-27T15:00:00.000Z");
    expect(nextAllowedSend(new Date("2026-12-25T18:00:00Z"), "America/Chicago").toISOString()).toBe("2026-12-26T15:00:00.000Z");
  });
  it("early morning on an allowed day queues to 9:00 AM the same day", () => {
    expect(nextAllowedSend(new Date("2026-12-01T13:00:00Z"), "America/Chicago").toISOString()).toBe("2026-12-01T15:00:00.000Z");
  });
  it("uses the contact's timezone, not the store's", () => {
    // 7:30 PM in Chicago is 8:30 PM in New York.
    const t = new Date("2026-12-02T01:30:00Z");
    expect(check(outreach(), ctx({ now: t })).action).toBe("send");
    expect(check(outreach(), ctx({ now: t, contact: contact({ timezone: "America/New_York" }) })).action).toBe("queue");
  });
});

describe("L5 frequency", () => {
  it("blocks new outreach within 14 days of the last marketing message", () => {
    const r = check(outreach(), ctx({ contact: contact({ lastMarketingAt: daysAgo(5) }) }));
    expect(r.action).toBe("block");
    expect(ruleOf(r, "L5")!.pass).toBe(false);
  });
  it("allows outreach after 14 days, and replies inside a live thread", () => {
    expect(check(outreach(), ctx({ contact: contact({ lastMarketingAt: daysAgo(14) }) })).action).toBe("send");
    expect(check(reply([tpl("Sure, Saturday works.")]), ctx({ contact: contact({ lastMarketingAt: daysAgo(1) }) })).action).toBe("send");
  });
});

describe("L6/L7 price", () => {
  it("total = list + max doc fee + mandatory add-ons, never minus conditional rebates", () => {
    expect(totalPrice(car, ROOFTOP)).toBe(26995 + 150 + 299);
    const r = check(reply([tpl(`It's ${priceToken(car.vin)}.`)]), ctx());
    expect(ruleOf(r, "L6")!.detail).toBe("$27,444 = list $26,995 + doc fee $150 + window etch $299; military appreciation rebate not subtracted");
    expect(r.finalText).toContain("$27,444 plus tax, title and registration");
    expect(r.finalText).not.toContain("$26,944");
  });
  it("L7: first message about a VIN gets the total price inserted automatically", () => {
    const r = check(reply([tpl("Yes, it's still here.")]), ctx());
    expect(r.finalText).toContain("Total price: $27,444 plus tax, title and registration.");
  });
  it("L7: later messages in the same thread are not forced to repeat it", () => {
    const thread = { id: "t1", messages: [{ id: "m", direction: "outbound" as const, channel: "sms" as const, text: "x", createdAt: daysAgo(1) }], pricedVins: [car.vin] };
    const r = check(reply([tpl("Yes, it's still here.")]), ctx({ thread }));
    expect(r.finalText).toBe("Yes, it's still here.");
  });
  it("raw dollar amounts in templates are blocked: price tokens are the only way in", () => {
    const r = check(reply([tpl("Only $26,995!")]), ctx());
    expect(r.action).toBe("block");
    expect(ruleOf(r, "NUM")!.pass).toBe(false);
  });
});

describe("L8 live VIN status", () => {
  const sold = { ...car, status: "sold" as const, statusChangedAt: new Date(TUE_11AM.getTime() - 2 * 60000).toISOString() };
  it("sold VIN with a next-best match → rewrite to the alternative, fully re-guarded", () => {
    const r = check(reply([tpl(`Yes! It's ${priceToken(car.vin)}.`)]), ctx({ alternates: [alt.vin] }, [sold, alt]));
    expect(r.action).toBe("rewrite");
    expect(r.allowed).toBe(true);
    expect(r.checks[0]).toMatchObject({ rule: "L8", pass: false, detail: "VIN sold 2 min ago" });
    expect(r.rewrite).toMatchObject({ reason: "vin_unavailable", toVin: alt.vin });
    expect(r.finalText).toContain("just sold");
    expect(r.finalText).toContain(`$${totalPrice(alt, ROOFTOP).toLocaleString("en-US")} plus tax, title and registration`);
    expect(r.log.result).toBe("rewritten");
    expect(r.log.failedRules).toContain("L8");
    expect(r.effects.pricedVin).toBe(alt.vin);
  });
  it("sold VIN with no alternative → block", () => {
    expect(check(reply([tpl("Still here!")]), ctx({}, [sold])).action).toBe("block");
  });
  it("pending and in-transit VINs block", () => {
    expect(check(outreach(), ctx({}, [{ ...car, status: "pending" }])).action).toBe("block");
    expect(check(outreach(), ctx({}, [{ ...car, status: "in_transit" }])).action).toBe("block");
  });
  it("available VIN passes", () => {
    expect(ruleOf(check(outreach(), ctx()), "L8")!.pass).toBe(true);
  });
});

describe("L9 payment terms", () => {
  it('"$389/mo" is blocked and rewritten to the F&I handoff, with a CRM task', () => {
    const r = check(reply([llm("You'd be around $389/mo with good credit.")]), ctx());
    expect(r.action).toBe("rewrite");
    expect(r.checks[0]).toMatchObject({ rule: "L9", pass: false });
    expect(r.finalText).toContain(FNI_HANDOFF_TEXT);
    expect(r.finalText).not.toMatch(/389|\/mo/);
    expect(r.effects.crmTask).toMatchObject({ kind: "fni_handoff", leadId: "c-1", assignee: "F&I desk" });
    expect(r.log.failedRules).toContain("L9");
  });
  it.each(["per month", "monthly", "APR", "down payment", "financing at", "approved", "guaranteed"])("flags %s", (term) => {
    expect(findPaymentTerms(`Great news, ${term} works`)).not.toBeNull();
  });
  it("the F&I handoff text itself passes", () => {
    expect(findPaymentTerms(FNI_HANDOFF_TEXT)).toBeNull();
  });
});

describe("Free-number scan (LLM spans)", () => {
  it("an LLM span containing a digit is blocked", () => {
    const r = check(reply([llm("This SUV has 3 rows and fits your budget.")]), ctx());
    expect(r.action).toBe("block");
    expect(ruleOf(r, "NUM")).toMatchObject({ pass: false });
  });
  it("spelled-out amounts are blocked too", () => {
    expect(check(reply([llm("It is about twenty thousand.")]), ctx()).action).toBe("block");
  });
  it("digit-free LLM text passes; templates may contain times and counts", () => {
    expect(check(reply([llm("Same body style and budget as the one you looked at.")]), ctx()).action).toBe("send");
    expect(check(reply([tpl("I can do 10:00 AM or 2:30 PM Saturday.")]), ctx()).action).toBe("send");
  });
});

describe("L10 disclosure", () => {
  it("first outbound message in a thread starts with the bot disclosure", () => {
    expect(check(outreach(), ctx()).finalText!.startsWith("This is Test Motors' automated assistant.")).toBe(true);
  });
  it("later messages do not repeat it", () => {
    const thread = { id: "t1", messages: [{ id: "m", direction: "outbound" as const, channel: "sms" as const, text: "x", createdAt: daysAgo(1) }], pricedVins: [car.vin] };
    expect(check(reply([tpl("Sure.")]), ctx({ thread })).finalText).toBe("Sure.");
  });
});

describe("L11 honest media", () => {
  it("blocks media from another VIN; passes same-VIN media", () => {
    expect(check({ ...outreach(), media: [{ vin: alt.vin }] }, ctx()).action).toBe("block");
    expect(ruleOf(check({ ...outreach(), media: [{ vin: car.vin }] }, ctx()), "L11")!.pass).toBe(true);
  });
});

describe("L13 data security", () => {
  it("blocks outbound text containing a phone number or email", () => {
    expect(check(reply([tpl("Call me at 214-555-0187.")]), ctx()).action).toBe("block");
    expect(check(reply([tpl("Email sales@lakeside.example.com")]), ctx()).action).toBe("block");
  });
});
