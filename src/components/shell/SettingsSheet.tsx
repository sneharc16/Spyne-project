"use client";
import { useEffect, useState } from "react";
import { Settings2, RotateCcw, Clock3, RefreshCw } from "lucide-react";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useBaton } from "@/store/useBaton";
import { useNow } from "@/store/derived";
import { DEFAULT_ASSUMPTIONS } from "@/lib/policy";
import type { Assumptions } from "@/lib/types";

// Every decision-engine estimate is editable here (PRD §11.3), plus the demo clock and reset.
const FIELDS: { key: keyof Assumptions; label: string; step: number; min: number; max: number; pct?: boolean }[] = [
  { key: "monthlyDepRate", label: "Monthly depreciation", step: 0.001, min: 0, max: 0.05, pct: true },
  { key: "baseSaleProb", label: "Base 14-day sale probability", step: 0.01, min: 0, max: 0.8, pct: true },
  { key: "engagedLift", label: "Lift per engaged buyer", step: 0.01, min: 0, max: 0.5, pct: true },
  { key: "matchedLift", label: "Lift per matched buyer", step: 0.01, min: 0, max: 0.2, pct: true },
  { key: "cutLift", label: "Lift from a price cut", step: 0.01, min: 0, max: 0.5, pct: true },
];

export function SettingsButton({ className }: { className?: string }) {
  const open = useBaton((s) => s.openSettings);
  return (
    <button onClick={() => open(true)} className={className ?? "tap inline-flex items-center justify-center rounded-pill text-ink hover:bg-chip"} aria-label="Settings">
      <Settings2 size={20} aria-hidden="true" />
    </button>
  );
}

export function SettingsSheet() {
  const open = useBaton((s) => s.settingsOpen);
  const setOpen = useBaton((s) => s.openSettings);
  const assumptions = useBaton((s) => s.assumptions);
  const setAssumptions = useBaton((s) => s.setAssumptions);
  const clock = useBaton((s) => s.clock);
  const setClock = useBaton((s) => s.setClock);
  const resetDemo = useBaton((s) => s.resetDemo);
  const runNightlyMatch = useBaton((s) => s.runNightlyMatch);
  const toast = useBaton((s) => s.toast);
  const tz = useBaton((s) => s.rooftops[0]?.timezone ?? "America/Chicago");
  const now = useNow();
  const [local, setLocal] = useState("");
  useEffect(() => {
    setLocal(formatInTimeZone(now, tz, "yyyy-MM-dd'T'HH:mm"));
  }, [now, tz]);

  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="Settings">
      <section className="mb-6">
        <h3 className="mb-1 text-[15px]">Decision estimates</h3>
        <p className="mb-3 text-[13px] text-muted">Every value here is an estimate. Calibrate on network data before relying on it.</p>
        <div className="flex flex-col gap-3">
          {FIELDS.map((f) => (
            <label key={f.key} className="flex items-center justify-between gap-3 text-[14px]">
              <span className="text-ink">{f.label} <span className="text-[11px] text-muted">estimate</span></span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  className="h-11 w-24 rounded-btn border border-line bg-surface px-3 text-right tabular-nums"
                  step={f.pct ? f.step * 100 : f.step}
                  min={f.min * 100}
                  max={f.max * 100}
                  value={Number(((assumptions[f.key] as number) * 100).toFixed(2))}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100;
                    if (Number.isFinite(v)) setAssumptions({ [f.key]: Math.min(f.max, Math.max(f.min, v)) });
                  }}
                  aria-label={f.label}
                />
                <span className="text-muted">%</span>
              </span>
            </label>
          ))}
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setAssumptions(DEFAULT_ASSUMPTIONS)}>Restore defaults</Button>
        </div>
      </section>

      <section className="mb-6">
        <h3 className="mb-1 flex items-center gap-2 text-[15px]"><Clock3 size={16} aria-hidden="true" /> Demo clock</h3>
        <p className="mb-3 text-[13px] text-muted">
          {clock.mode === "real" ? "Real time." : "Fixed for the demo."} Now: {formatInTimeZone(now, tz, "EEE MMM d, h:mm a")} Dallas time.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} className="h-11 rounded-btn border border-line bg-surface px-3" aria-label="Set demo time (Dallas)" />
          <Button variant="outline" size="sm" disabled={!local} onClick={() => {
            // The picked value is Dallas local time.
            setClock({ mode: "fixed", at: fromZonedTime(`${local}:00`, tz).toISOString() });
          }}>Set</Button>
          {clock.mode === "fixed" && <Button variant="ghost" size="sm" onClick={() => setClock({ mode: "real" })}>Back to real time</Button>}
        </div>
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-5">
        <Button variant="outline" onClick={() => { runNightlyMatch(); toast("Nightly match re-run", "success"); }}>
          <RefreshCw size={16} aria-hidden="true" /> Run nightly match now
        </Button>
        <Button variant="danger" onClick={() => { resetDemo(); setOpen(false); }}>
          <RotateCcw size={16} aria-hidden="true" /> Reset demo
        </Button>
        <p className="text-[12px] text-muted">Reset restores the seed: inventory, contacts, threads, log and tasks.</p>
      </section>
    </Sheet>
  );
}
