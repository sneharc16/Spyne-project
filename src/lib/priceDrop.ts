import type { Contact, Unit } from "./types";
import { DEFAULT_POLICY, type Policy } from "./policy";
import { scoreUnit } from "./matchEngine";
import { priceToken, tpl, wasClauseToken, type Draft } from "./guard";
import { ymm } from "./format";

// Price-drop alerts (Build 1, docs/extensions.md §1B): after a cut, tell the buyers it just brought into budget.

/** Inside the BUDGET_FIT band (±10% of the stated budget), the same rule the match engine uses. */
export function inBudgetBand(price: number, c: Pick<Contact, "interest">): boolean {
  return price >= c.interest.budgetMin * 0.9 && price <= c.interest.budgetMax * 1.1;
}

/**
 * Buyers at the unit's store whose budget band excluded the old list price and includes the new one,
 * and who now clear the match threshold. Consent, cooldown and quiet hours are the Guard's job at send.
 */
export function newlyInBudget(unit: Unit, oldListPrice: number, contacts: Contact[], now: Date, policy: Policy = DEFAULT_POLICY): Contact[] {
  return contacts.filter((c) =>
    c.rooftopId === unit.rooftopId &&
    c.suppression.status !== "opted_out" && !c.suppression.salesSuppressed &&
    c.consent.type !== "none" &&
    !inBudgetBand(oldListPrice, c) && inBudgetBand(unit.listPrice, c) &&
    scoreUnit(unit, c, now, policy).score >= policy.matchThreshold,
  );
}

/** Template-only. The new total arrives as a token; the "down from" clause only if L14 allows it. */
export function priceDropDraft(unit: Unit, contact: Contact, inThread: boolean): Draft {
  const price = `${priceToken(unit.vin)}${wasClauseToken(unit.vin)}`;
  return inThread
    ? { kind: "reply", vin: unit.vin, parts: [tpl(`Good news on the ${ymm(unit)}: it's now ${price}. Want to come see it?`)] }
    : { kind: "outreach", vin: unit.vin, parts: [tpl(`Hi ${contact.firstName}, good news: the ${ymm(unit)} now fits the budget you gave us. It's ${price}. Want to see it this week?`)] };
}
