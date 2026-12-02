"use client";
import { ChevronDown } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import type { Decision, Rooftop } from "@/lib/types";
import { money, moneyCents, pct } from "@/lib/format";
import { addDays } from "@/lib/time";
import { useBaton } from "@/store/useBaton";
import { cn } from "@/lib/cn";

// "Show the math" (PRD §11.3, §12.2): every intermediate, EVs side by side, estimates labelled.
function Est() {
  return <span className="ml-1 rounded-pill bg-chip px-1.5 py-0.5 text-[10.5px] font-medium text-muted">estimate</span>;
}

export function MathAccordion({ decision, rooftop, unitCost, now, defaultOpen = false }: {
  decision: Decision; rooftop: Rooftop; unitCost: number; now: Date; defaultOpen?: boolean;
}) {
  const m = decision.math;
  const a = useBaton((s) => s.assumptions);
  const openSettings = useBaton((s) => s.openSettings);
  const rows: [React.ReactNode, React.ReactNode][] = [
    [<>Daily floorplan interest <span className="text-muted">({pct(rooftop.floorplanAPR, 1)} APR on {money(unitCost)} cost)</span></>, moneyCents(m.dailyInterest)],
    [<>Interest paid to date <span className="text-muted">({m.daysInStock} days)</span></>, money(m.interestToDate)],
    [<>Daily depreciation <span className="text-muted">({pct(m.monthlyDepRate, 1)}/mo)</span><Est /></>, moneyCents(m.dailyDep)],
    ["Front gross now", money(m.frontGross)],
    ["Next ladder cut", m.nextCutDay !== null ? <>{money(m.nextCut)} <span className="text-muted">on day {m.nextCutDay} · {formatInTimeZone(addDays(now, m.nextCutInDays ?? 0), rooftop.timezone, "MMM d")}</span></> : "None scheduled"],
    ["Wholesale estimate", money(m.wholesaleEstimate)],
    [<>Chance of sale in {m.horizonDays} days<Est /><br /><span className="text-[12px] text-muted">{pct(a.baseSaleProb)} base + {pct(a.engagedLift)} × {m.engaged} engaged + {pct(a.matchedLift)} × {m.matched} matched</span></>, pct(m.pSale14)],
  ];
  const evs = [
    { key: "hold", label: `Hold ${m.horizonDays} days`, ev: m.evHold, f: `${pct(m.pSale14)} × ${money(m.frontGross)} − ${m.horizonDays} × ${moneyCents(m.carryPerDay)}` },
    { key: "cut", label: `Cut ${money(m.nextCut)}`, ev: m.evCut, f: `${pct(m.pSaleAfterCut)} × ${money(m.frontGross - m.nextCut)} − ${m.horizonDays} × ${moneyCents(m.carryPerDay)}` },
    { key: "wholesale", label: "Wholesale now", ev: m.evWholesale, f: `${money(m.wholesaleEstimate)} − ${money(unitCost)} unit cost` },
    ...(m.transferOptions[0]
      ? [{
          key: "transfer", label: `Transfer to ${m.transferOptions[0].label}`, ev: m.transferOptions[0].ev,
          f: `${pct(Math.min(a.pSaleCap, a.baseSaleProb + a.matchedLift * m.transferOptions[0].buyers))} × (${money(m.frontGross)} − ${money(m.transferOptions[0].cost)}) − ${m.horizonDays + m.transferOptions[0].transitDays} × ${moneyCents(m.carryPerDay)}`,
        }]
      : []),
  ];
  return (
    <details className="card group" open={defaultOpen}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between px-4 md:px-5">
        <span className="text-[15px] font-semibold text-ink">Show the math</span>
        <ChevronDown size={18} className="transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-line px-4 pb-4 pt-2 md:px-5">
        <dl className="divide-y divide-line">
          {rows.map(([k, v], i) => (
            <div key={i} className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
              <dt className="text-text">{k}</dt>
              <dd className="shrink-0 text-right font-medium tabular-nums text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="eyebrow mb-2 mt-4">Expected value of each option</p>
        <div className={cn("grid gap-2", evs.length === 4 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
          {evs.map((o) => {
            const chosen = decision.action === o.key;
            const ruled = (o.key === "hold" && decision.guardrails.includes("never_hold_90"))
              || (o.key === "wholesale" && decision.guardrails.includes("no_wholesale_engaged_under_60"))
              || (o.key === "transfer" && decision.guardrails.some((g) => g.startsWith("no_transfer")));
            return (
              <div key={o.key} className={cn("rounded-card border p-3", chosen ? "border-brand bg-brand-tint" : "border-line")}>
                <div className="flex items-center justify-between text-[13px] font-medium text-ink">
                  {o.label}
                  {chosen && <span className="text-[11px] text-brand">Recommended</span>}
                </div>
                <div className={cn("mt-1 text-[20px] font-semibold tabular-nums tracking-tight", o.ev < 0 ? "text-[#b42318]" : "text-ink")}>{money(o.ev)}</div>
                <div className="mt-1 text-[11.5px] leading-4 text-muted">{o.f}</div>
                {ruled && <div className="mt-1.5 text-[11.5px] font-medium text-[#b54708]">Ruled out by guardrail</div>}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[12px] text-muted">
          Carry cost = interest + depreciation = {moneyCents(m.carryPerDay)}/day. Guardrails: never hold past day 90; never wholesale under day 60 with an engaged buyer; never transfer a car with an engaged buyer here or past day 90.
        </p>
        <button className="mt-1 inline-flex min-h-[44px] items-center text-[13px] font-medium text-brand underline-offset-2 hover:underline" onClick={() => openSettings(true)}>Edit estimates in Settings</button>
      </div>
    </details>
  );
}
