"use client";
import { useState } from "react";
import { BellRing, Camera, Send, ShieldCheck, Truck, Users } from "lucide-react";
import { requestReshoot } from "@/store/demand";
import { mediaScore } from "@/lib/media";
import { formatInTimeZone } from "date-fns-tz";
import { CarImage } from "@/components/common/CarImage";
import { DaysBadge, RecommendationPill, StatusChip } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MathAccordion } from "./MathAccordion";
import { BuyerMatchRow } from "./BuyerMatchRow";
import { PriceLadder } from "./PriceLadder";
import { takenLabel } from "./helpers";
import { useBaton } from "@/store/useBaton";
import { useGroupSuppressed, useInventory, type UnitRow } from "@/store/derived";
import { approveCut, approveHold, approveTransfer, launchOutreach, sendToWholesale } from "@/store/actions";
import { priceDropStatus, sendPriceDropAlerts } from "@/store/conversation";
import { personKey } from "@/lib/guard";
import { money, ymm } from "@/lib/format";
import { priceBreakdown, totalPrice } from "@/lib/pricing";
import type { EngagementState } from "@/lib/types";
import type { OutreachSummary } from "@/lib/outreach";
import { cn } from "@/lib/cn";

const VARIANTS = ["side", "flip", "close"] as const;

// Unit detail (PRD §11.3).
export function UnitDetail({ row, compact = false }: { row: UnitRow; compact?: boolean }) {
  const { unit, decision, days } = row;
  const inv = useInventory();
  const rooftop = inv.rooftopById.get(unit.rooftopId)!;
  const contacts = useBaton((s) => s.contacts);
  const rooftops = useBaton((s) => s.rooftops);
  const engagements = useBaton((s) => s.engagements);
  const decisions = useBaton((s) => s.decisions);
  const suppressed = useGroupSuppressed();
  const [outreach, setOutreach] = useState<{ summary: OutreachSummary; line: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState(0);

  const contactById = new Map(contacts.map((c) => [c.id, c]));
  const engagementFor = (cid: string): EngagementState | undefined => {
    const rank: EngagementState[] = ["contacted", "engaged", "appointment", "showed"];
    return engagements.filter((e) => e.contactId === cid && e.vin === unit.vin).map((e) => e.state).sort((a, b) => rank.indexOf(b) - rank.indexOf(a))[0];
  };
  const live = row.matches.filter((m) => !m.holdout).sort((a, b) => (engagementFor(b.contactId) ? 1 : 0) - (engagementFor(a.contactId) ? 1 : 0) || b.score - a.score);
  const holdouts = row.matches.filter((m) => m.holdout);
  const taken = takenLabel(inv.latestDecision.get(unit.vin), inv.now, rooftop.timezone);
  const m = decision.math;
  const available = unit.status === "available";
  const primary = taken ? null : decision.action;
  const bestTransfer = m.transferOptions[0];
  const transferBlocked = decision.guardrails.find((g) => g.startsWith("no_transfer"));
  const drop = priceDropStatus(unit.vin);
  const fromCity = rooftops.find((r) => r.id === unit.transferFrom)?.city;

  return (
    <div className="flex flex-col gap-4">
      {/* Media carousel: Studio AI mock, same VIN only (L11) */}
      <div className={cn("relative overflow-hidden rounded-card-lg", compact ? "-mx-1" : "")}>
        <div
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
          onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          aria-label="Vehicle media"
        >
          {VARIANTS.map((v) => (
            <CarImage key={v} variant={v} body={unit.body} colorHex={unit.colorHex} label={unit.media[0]?.label} alt={`${unit.color} ${ymm(unit)}`} className="aspect-[2/1] w-full shrink-0 snap-center" />
          ))}
        </div>
        <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5" aria-hidden="true">
          {VARIANTS.map((v, i) => <span key={v} className={cn("h-1.5 rounded-pill transition-all", i === slide ? "w-4 bg-brand" : "w-1.5 bg-ink/20")} />)}
        </div>
      </div>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={unit.status} />
          <DaysBadge days={days} />
          <Badge tone="neutral">{rooftop.city}, {rooftop.state}</Badge>
        </div>
        <h1 className={compact ? "h2" : ""}>{ymm(unit)}</h1>
        <p className="mono break-all text-[13px] text-muted">VIN {unit.vin}</p>
        <p className="text-[13px] text-muted">{unit.miles.toLocaleString("en-US")} mi · {unit.color} · {unit.vinFacts.owners === 1 ? "One owner" : `${unit.vinFacts.owners} owners`} · {unit.vinFacts.serviceRecords} service records</p>
      </header>

      <section className="card p-4">
        <p className="eyebrow">Total price (what any buyer pays)</p>
        <p className="mt-1 text-[26px] font-semibold tracking-tight tabular-nums text-ink">{money(totalPrice(unit, rooftop))} <span className="text-[13px] font-normal text-muted">plus tax, title and registration</span></p>
        <p className="mt-1 text-[12px] text-muted">
          {priceBreakdown(unit, rooftop).map((p) => `${p.label} ${money(p.amount)}`).join(" + ")}
          {unit.rebates.length > 0 && ` · ${unit.rebates.map((r) => `${r.name} rebate (${money(r.amount)}, conditional) not subtracted`).join(", ")}`}
        </p>
      </section>

      {unit.status === "in_transit" && unit.transferEta && (
        <section className="flex items-start gap-3 rounded-card border border-info-soft bg-info-soft/50 p-4 text-[14px] text-ink" role="status">
          <Truck size={20} className="mt-0.5 shrink-0 text-info" aria-hidden="true" />
          <p>
            <b>In transit{fromCity ? ` from ${fromCity}` : ""}</b>, arriving {formatInTimeZone(new Date(unit.transferEta), rooftop.timezone, "EEE MMM d")} at {rooftop.city}.
            Outreach unlocks on arrival: the Guard won&apos;t promise a car that isn&apos;t on the lot yet (L8).
          </p>
        </section>
      )}

      {/* Recommendation */}
      <section className="card overflow-hidden">
        <div className="bg-brand-tint p-4">
          <div className="flex items-center gap-2">
            <RecommendationPill action={decision.action} />
            <span className="eyebrow">Baton recommends</span>
          </div>
          <p className="mt-2 text-[17px] font-semibold leading-6 text-ink">{decision.reasonLine}</p>
          {taken && <p className="mt-1 text-[13px] font-medium text-brand">Decision taken: {taken}</p>}
        </div>
        {available && (
          <div className="flex flex-col gap-2 p-4 sm:flex-row sm:flex-wrap">
            <Button variant={primary === "hold" ? "primary" : "outline"} disabled={!!taken && taken.startsWith("Held")}
              onClick={() => approveHold(unit.vin, decision.holdDays ?? (m.engaged > 0 ? 10 : 7))}>
              Hold {decision.holdDays ?? (m.engaged > 0 ? 10 : 7)} days
            </Button>
            {m.nextCut > 0 && (
              <Button variant={primary === "cut" ? "primary" : "outline"} onClick={() => approveCut(unit.vin)}>Approve cut {money(m.nextCut)}</Button>
            )}
            <Button variant={primary === "wholesale" ? "primary" : "outline"} onClick={() => sendToWholesale(unit.vin)}>Send to wholesale</Button>
            {bestTransfer && !transferBlocked && (
              <Button variant={primary === "transfer" ? "primary" : "outline"} onClick={() => approveTransfer(unit.vin, bestTransfer.rooftopId)}>
                <Truck size={16} aria-hidden="true" /> Transfer to {bestTransfer.label} ({money(bestTransfer.cost)})
              </Button>
            )}
            <Button variant="secondary" disabled={busy || live.length === 0}
              onClick={async () => { setBusy(true); setOutreach(await launchOutreach(unit.vin)); setBusy(false); }}>
              <Send size={16} aria-hidden="true" /> Launch outreach to {live.length} {live.length === 1 ? "buyer" : "buyers"}
            </Button>
          </div>
        )}
        {outreach && (
          <div className="border-t border-line p-4" role="status">
            <p className="flex items-start gap-2 text-[14px] font-medium text-ink"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" /> Every buyer went through the Guard: {outreach.line}.</p>
            <p className="mt-1 pl-[26px] text-[12px] text-muted">Vini briefs and CRM follow-up tasks were created through the adapters. {outreach.summary.holdout > 0 && `${outreach.summary.holdout} holdout buyers were not contacted.`} See the Compliance log for every check.</p>
          </div>
        )}
      </section>

      {inv.reshoot.get(unit.vin) && (() => {
        const r = inv.reshoot.get(unit.vin)!;
        return (
          <section className="card overflow-hidden">
            <div className="flex items-start gap-3 p-4">
              <Camera size={20} className="mt-0.5 shrink-0 text-info" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <h2 className="h3">Reshoot before the next cut</h2>
                <p className="mt-1 text-[13.5px] text-text">
                  Media score {r.score}/100: {r.gaps.join(", ")}. {r.reasons.join("; ")}. The {money(m.nextCut)} cut is due in {m.nextCutInDays} {m.nextCutInDays === 1 ? "day" : "days"}; fixing the listing may do the job a price cut would.
                </p>
                <p className="mt-1 text-[12px] text-muted">Advice only: it doesn&apos;t change the recommendation above, because a reshoot&apos;s lift is an estimate, not a measured number.</p>
              </div>
            </div>
            <div className="border-t border-line p-4">
              <Button variant="secondary" disabled={busy} onClick={async () => { setBusy(true); await requestReshoot(unit.vin); setBusy(false); }}>
                <Camera size={16} aria-hidden="true" /> Request reshoot in Spyne Studio
              </Button>
            </div>
          </section>
        );
      })()}
      {unit.reshootRequestedAt && (
        <p className="flex items-center gap-2 rounded-card bg-info-soft/60 p-3 text-[13px] text-ink"><Camera size={16} className="text-info" aria-hidden="true" /> Reshoot requested in Spyne Studio{unit.mediaQuality ? ` (media score ${mediaScore(unit.mediaQuality)}/100 today)` : ""}. Consider deferring the cut a few days.</p>
      )}

      {drop && drop.candidates.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex items-start gap-3 p-4">
            <BellRing size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="h3">{drop.candidates.length} {drop.candidates.length === 1 ? "buyer now fits" : "buyers now fit"} their budget</h2>
              <p className="mt-1 text-[13px] text-muted">
                The {money(drop.cut.amount ?? 0)} cut moved the list price from {money(drop.cut.fromPrice!)} to {money(drop.cut.toPrice!)}.
                Buyers already chatting get it as a reply; everyone else goes through the full Guard. A &quot;was&quot; price is only shown if it was a real price long enough (L14).
              </p>
              <p className="mt-2 text-[13px] text-ink">{drop.candidates.map((c) => `${c.firstName} ${c.lastNameInitial}.`).join(", ")}</p>
            </div>
          </div>
          <div className="border-t border-line p-4">
            {drop.cut.alertsSentAt ? (
              <p className="text-[13px] font-medium text-brand">Alerts sent {formatInTimeZone(new Date(drop.cut.alertsSentAt), rooftop.timezone, "MMM d, h:mm a")}. See the Compliance log.</p>
            ) : (
              <Button disabled={busy} onClick={async () => { setBusy(true); await sendPriceDropAlerts(unit.vin); setBusy(false); }}>
                <BellRing size={16} aria-hidden="true" /> Send price-drop alerts
              </Button>
            )}
          </div>
        </section>
      )}

      {m.transferOptions.length > 0 && (
        <section className="card p-4">
          <h2 className="h3 flex items-center gap-2"><Truck size={18} className="text-info" aria-hidden="true" /> Buyers at other stores</h2>
          <p className="mt-1 text-[12px] text-muted">Buyers only count if this car beats the best option already on their store&apos;s lot. Transport cost and days are estimates.</p>
          <ul className="mt-2 divide-y divide-line">
            {m.transferOptions.map((t) => (
              <li key={t.rooftopId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]">
                <span>
                  <b className="text-ink">{t.label}</b> · {t.buyers} {t.buyers === 1 ? "buyer" : "buyers"}
                  <span className="block text-[12px] text-muted">{t.roadMiles.toLocaleString("en-US")} road mi · {money(t.cost)} · {t.transitDays} {t.transitDays === 1 ? "day" : "days"} on the truck</span>
                </span>
                <span className={cn("text-[15px] font-semibold tabular-nums", t.ev < 0 ? "text-[#b42318]" : "text-ink")}>EV {money(t.ev)}</span>
              </li>
            ))}
          </ul>
          {transferBlocked && (
            <p className="mt-2 rounded-card bg-warning-soft p-2.5 text-[12.5px] text-[#b54708]">
              {transferBlocked === "no_transfer_engaged_here"
                ? "Not recommended: a buyer here is already in a conversation about this car."
                : "Not recommended: past day 90 the truck only adds days; cut or wholesale instead."}
            </p>
          )}
        </section>
      )}

      <MathAccordion decision={decision} rooftop={rooftop} unitCost={unit.unitCost} now={inv.now} />

      <section className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="h3 flex items-center gap-2"><Users size={18} className="text-brand" aria-hidden="true" /> Matched buyers</h2>
          <span className="text-[13px] tabular-nums text-muted">{row.matched} matched · {row.engaged} engaged</span>
        </div>
        <p className="mt-1 text-[12px] text-muted">Matched at {inv.matchedAtLabel} on stated preferences only (body, make/model, budget, year, miles, timing).</p>
        {live.length === 0 ? (
          <p className="mt-3 rounded-card bg-chip p-3 text-[14px]">No buyer in your CRM fits this car yet. That is a signal in itself: the ladder or wholesale is the honest call.</p>
        ) : (
          <ul className="divide-y divide-line">
            {live.map((mt) => {
              const c = contactById.get(mt.contactId);
              if (!c) return null;
              return <BuyerMatchRow key={mt.contactId} match={mt} contact={c} engagement={engagementFor(c.id)} suppressed={suppressed.has(personKey(c))} now={inv.now} />;
            })}
          </ul>
        )}
        {holdouts.length > 0 && (
          <p className="mt-2 border-t border-line pt-3 text-[12px] text-muted">
            + {holdouts.length} matched {holdouts.length === 1 ? "buyer is" : "buyers are"} in the 15% holdout: never contacted, used to measure true lift across the network.
          </p>
        )}
      </section>

      <section className="card p-4">
        <h2 className="h3">Price ladder</h2>
        <PriceLadder unit={unit} days={days} rooftop={rooftop} now={inv.now} decisions={decisions} />
      </section>
    </div>
  );
}
