"use client";
import { useEffect, useMemo, useState } from "react";
import { useBaton, nowOf } from "./useBaton";
import { decide } from "@/lib/decisionEngine";
import { matchCounts, daysInStock, withActiveConversations } from "@/lib/matchEngine";
import { personKey } from "@/lib/guard";
import { transferPlan } from "@/lib/transfer";
import { reshootAdvice, segmentViews, type ReshootAdvice } from "@/lib/media";
import type { Contact, Decision, Match, Unit } from "@/lib/types";
import { formatInTimeZone } from "date-fns-tz";

/** The store clock (real time by default, overridable by demo controls). Ticks every 30s in real mode. */
export function useNow(): Date {
  const clock = useBaton((s) => s.clock);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (clock.mode !== "real") return;
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, [clock.mode]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => nowOf(clock), [clock, tick]);
}

export const ENGAGED_STATES = new Set(["engaged", "appointment", "showed"]);

export interface UnitRow {
  unit: Unit;
  days: number;
  decision: Decision;
  matched: number;
  engaged: number;
  holdout: number;
  matches: Match[];
}

/** Everything the inventory screens need, derived from the store + clock. */
export function useInventory() {
  const now = useNow();
  const units = useBaton((s) => s.units);
  const rooftops = useBaton((s) => s.rooftops);
  const engagements = useBaton((s) => s.engagements);
  const matchRun = useBaton((s) => s.matchRun);
  const assumptions = useBaton((s) => s.assumptions);
  const decisions = useBaton((s) => s.decisions);
  const contacts = useBaton((s) => s.contacts);

  return useMemo(() => {
    const engagedPairs = new Set(engagements.filter((e) => ENGAGED_STATES.has(e.state)).map((e) => `${e.contactId}|${e.vin}`));
    const pool = buyerPool(matchRun.matches, engagements, contacts, units, now);
    const counts = matchCounts(pool, engagedPairs);
    const plan = transferPlan(units, contacts, rooftops, now);
    const rooftopById = new Map(rooftops.map((r) => [r.id, r]));
    const matchesByVin = new Map<string, Match[]>();
    for (const m of pool) matchesByVin.set(m.vin, [...(matchesByVin.get(m.vin) ?? []), m]);

    const rows: UnitRow[] = units
      .map((unit) => {
        const c = counts.get(unit.vin) ?? { matched: 0, engaged: 0, holdout: 0 };
        return {
          unit,
          days: daysInStock(unit, now),
          decision: decide(unit, rooftopById.get(unit.rooftopId)!, c, now, assumptions, plan.get(unit.vin) ?? []),
          matched: c.matched,
          engaged: c.engaged,
          holdout: c.holdout,
          matches: matchesByVin.get(unit.vin) ?? [],
        };
      })
      .filter((r) => r.days >= 30 && r.unit.status !== "sold");

    const latestDecision = new Map<string, (typeof decisions)[number]>();
    for (const d of decisions) latestDecision.set(d.vin, d);
    const interestPaid = rows.reduce((s, r) => s + r.decision.math.interestToDate, 0);
    const needDecisionToday = rows.filter(
      (r) => r.unit.status === "available" && !latestDecision.has(r.unit.vin) && (r.decision.math.nextCutInDays ?? 99) <= 3,
    ).length;
    const tz = rooftops[0]!.timezone;
    return {
      now,
      rows,
      engagedPairs,
      rooftopById,
      latestDecision,
      interestPaid,
      needDecisionToday,
      zeroBuyer: rows.filter((r) => r.unit.status === "available" && r.matched === 0).length,
      matchedAtLabel: formatInTimeZone(new Date(matchRun.at), tz, "h:mm a"),
      pool,
      reshoot: reshootMap(rows, units, engagements),
    };
  }, [now, units, rooftops, engagements, matchRun, assumptions, decisions, contacts]);
}

/** Studio reshoot advice (Build 2): media gaps + weak response + a cut due within 7 days. */
function reshootMap(rows: UnitRow[], units: Unit[], engagements: { vin: string }[]) {
  const views = segmentViews(units);
  const contactedByVin = new Map<string, number>();
  for (const e of engagements) contactedByVin.set(e.vin, (contactedByVin.get(e.vin) ?? 0) + 1);
  const out = new Map<string, ReshootAdvice>();
  for (const r of rows) {
    const a = reshootAdvice({ unit: r.unit, days: r.days, nextCutInDays: r.decision.math.nextCutInDays, contacted: contactedByVin.get(r.unit.vin) ?? 0, engaged: r.engaged, segmentMedian: views.get(r.unit.body) });
    if (a) out.set(r.unit.vin, a);
  }
  return out;
}

/** Nightly matches plus buyers already in a conversation about a car (see withActiveConversations). */
export function buyerPool(matches: Match[], engagements: { contactId: string; vin: string }[], contacts: Contact[], units: Unit[], now: Date) {
  return withActiveConversations(matches, engagements, contacts, units, now);
}

export function useGroupSuppressed() {
  const people = useBaton((s) => s.suppressedPeople);
  const contacts = useBaton((s) => s.contacts);
  return useMemo(() => {
    const set = new Set(people);
    for (const c of contacts) if (c.suppression.status === "opted_out") set.add(personKey(c));
    return set;
  }, [people, contacts]);
}

export function feedVersionLabel(at: string, tz: string) {
  return `Inventory feed v. ${formatInTimeZone(new Date(at), tz, "h:mm a")}`;
}
