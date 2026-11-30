"use client";
import { useState } from "react";
import { StatBlock } from "@/components/common/StatBlock";
import { economics, PRESETS, type EconInputs } from "@/lib/economics";
import { money, pct } from "@/lib/format";
import { cn } from "@/lib/cn";

type Field = { key: keyof EconInputs; label: string; unit: "count" | "pct" | "usd"; step: number; hint?: string };
const FIELDS: Field[] = [
  { key: "contacts", label: "Consented dormant contacts reachable / month", unit: "count", step: 100 },
  { key: "conv", label: "Attributed conversion per contact / month", unit: "pct", step: 0.0001 },
  { key: "incrementalShare", label: "Share of attributed sales that are incremental", unit: "pct", step: 0.05 },
  { key: "gross", label: "Gross per incremental sale (front + F&I)", unit: "usd", step: 100 },
  { key: "agingUnits", label: "Aging units / month", unit: "count", step: 1, hint: "Caps cuts avoided" },
  { key: "cutsAvoided", label: "Price cuts avoided / month", unit: "count", step: 1 },
  { key: "cutSize", label: "Average cut size", unit: "usd", step: 50 },
  { key: "interestSaved", label: "Cash floorplan interest saved / month", unit: "usd", step: 25 },
  { key: "price", label: "Baton price to dealer (Vini add-on) / rooftop / month", unit: "usd", step: 1 },
  { key: "cogs", label: "Spyne COGS (messaging + LLM + infra + 10DLC) / rooftop / month", unit: "usd", step: 10 },
];

// Unit economics (PRD §7, §11.8). Defaults are the conservative case; no headline above these defaults.
export function EconomicsView() {
  const [preset, setPreset] = useState<"base" | "pessimistic" | "custom">("base");
  const [inputs, setInputs] = useState<EconInputs>(PRESETS.base);
  const e = economics(inputs);
  const pick = (p: "base" | "pessimistic") => { setPreset(p); setInputs(PRESETS[p]); };

  return (
    <>
      <div className="mb-4 inline-flex rounded-pill border border-line bg-surface p-1" role="group" aria-label="Preset">
        {(["base", "pessimistic"] as const).map((p) => (
          <button key={p} onClick={() => pick(p)} aria-pressed={preset === p}
            className={cn("min-h-[40px] rounded-pill px-4 text-[13px] font-medium capitalize", preset === p ? "bg-brand text-white" : "text-text")}>
            {p === "base" ? "Base (conservative)" : "Pessimistic"}
          </button>
        ))}
        {preset === "custom" && <span className="self-center px-3 text-[13px] text-muted">Custom</span>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatBlock tone="brand" value={money(e.dealerValue)} label="Dealer value / month" hint="per rooftop" />
        <StatBlock value={`${e.dealerROI.toFixed(1)}×`} label="Dealer ROI" hint={`on ${money(inputs.price)} / month`} />
        <StatBlock value={pct(e.spyneMargin)} label="Spyne gross margin" hint={`${money(inputs.price - inputs.cogs)} / rooftop`} />
        <StatBlock value={e.incrementalSales.toFixed(2)} label="Incremental sales / month" hint="per rooftop" />
      </div>
      <p className="mb-6 rounded-card border border-brand-soft bg-brand-tint p-4 text-[15px] font-medium text-ink">
        Spyne&apos;s bigger payoff is lower Vini churn; standalone Baton would not be margin-viable.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card p-4 md:p-5" aria-labelledby="inputs">
          <h2 id="inputs" className="h3 mb-3">Inputs</h2>
          <div className="flex flex-col divide-y divide-line">
            {FIELDS.map((f) => {
              const v = inputs[f.key];
              const display = f.unit === "pct" ? Number((v * 100).toFixed(3)) : v;
              return (
                <label key={f.key} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-ink">{f.label}{f.hint && <span className="block text-[12px] text-muted">{f.hint}</span>}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {f.unit === "usd" && <span className="text-muted">$</span>}
                    <input type="number" inputMode="decimal" aria-label={f.label} value={display}
                      step={f.unit === "pct" ? f.step * 100 : f.step} min={0}
                      onChange={(ev) => {
                        const n = Number(ev.target.value);
                        if (!Number.isFinite(n) || n < 0) return;
                        setPreset("custom");
                        setInputs((s) => ({ ...s, [f.key]: f.unit === "pct" ? n / 100 : n }));
                      }}
                      className="h-11 w-[104px] rounded-btn border border-line bg-surface px-3 text-right tabular-nums" />
                    {f.unit === "pct" && <span className="text-muted">%</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="card p-4 md:p-5">
            <h2 className="h3 mb-2">The math</h2>
            <dl className="space-y-2 text-[13.5px]">
              <div><dt className="text-muted">Incremental sales</dt><dd className="tabular-nums">{inputs.contacts.toLocaleString("en-US")} × {pct(inputs.conv, 2)} × {pct(inputs.incrementalShare)} = <b>{e.incrementalSales.toFixed(2)}</b></dd></div>
              <div><dt className="text-muted">Dealer value</dt><dd className="tabular-nums">{e.incrementalSales.toFixed(2)} × {money(inputs.gross)} + {Math.min(inputs.cutsAvoided, inputs.agingUnits)} × {money(inputs.cutSize)} + {money(inputs.interestSaved)} = <b>{money(e.dealerValue)}</b></dd></div>
              <div><dt className="text-muted">Dealer ROI</dt><dd className="tabular-nums">{money(e.dealerValue)} ÷ {money(inputs.price)} = <b>{e.dealerROI.toFixed(1)}×</b></dd></div>
              <div><dt className="text-muted">Spyne margin</dt><dd className="tabular-nums">({money(inputs.price)} − {money(inputs.cogs)}) ÷ {money(inputs.price)} = <b>{pct(e.spyneMargin)}</b></dd></div>
            </dl>
          </section>
          <section className="card p-4 md:p-5">
            <h2 className="h3 mb-2">Assumptions</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-text">
              <li>Only consented, dormant contacts count; service-only and no-consent contacts are excluded by design.</li>
              <li>Conversion is attributed, then discounted to the incremental share the pooled holdout can defend.</li>
              <li>Most of the dealer value is avoided price cuts and interest, not new sales: the conservative case leans on the cheaper-to-prove half.</li>
              <li>COGS includes 10DLC registration, messaging, a small model for two short calls per conversation, and infrastructure.</li>
              <li>At {money(inputs.price)} with ~{money(inputs.cogs)} COGS the margin is thin on its own, which is why Baton ships as a Vini add-on.</li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
