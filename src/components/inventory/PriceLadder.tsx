import { formatInTimeZone } from "date-fns-tz";
import type { Rooftop, Unit } from "@/lib/types";
import type { DecisionRecord } from "@/store/useBaton";
import { money } from "@/lib/format";
import { addDays } from "@/lib/time";
import { cn } from "@/lib/cn";

// Price ladder timeline (PRD §11.3): past cuts, next scheduled cut, "avoided" markers.
export function PriceLadder({ unit, days, rooftop, now, decisions }: {
  unit: Unit; days: number; rooftop: Rooftop; now: Date; decisions: DecisionRecord[];
}) {
  const taken = new Set(unit.cutsTaken.map((c) => c.day));
  const steps = [...unit.priceLadder].sort((a, b) => a.day - b.day);
  const next = steps.find((s) => !taken.has(s.day));
  const activeHold = [...decisions].reverse().find((d) => d.vin === unit.vin && d.action === "hold" && d.holdUntil && Date.parse(d.holdUntil) > now.getTime());
  const avoided = decisions.filter((d) => d.vin === unit.vin && d.action === "hold" && d.simulatedSale?.cutAvoided);
  const max = Math.max(100, days + 5);
  return (
    <div>
      <div className="relative mx-2 mb-3 mt-6 h-1.5 rounded-pill bg-chip">
        <div className="absolute inset-y-0 left-0 rounded-pill bg-brand/30" style={{ width: `${(Math.min(days, max) / max) * 100}%` }} />
        <div className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-brand" style={{ left: `${(days / max) * 100}%` }}>Today · day {days}</div>
        <div className="absolute -top-1 h-3.5 w-0.5 bg-brand" style={{ left: `${(days / max) * 100}%` }} />
        {steps.map((s) => (
          <div key={s.day} className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-surface",
            taken.has(s.day) ? "bg-muted" : s === next ? (activeHold ? "bg-brand" : "bg-warning") : "bg-line")} style={{ left: `${(s.day / max) * 100}%` }} />
        ))}
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => {
          const isTaken = taken.has(s.day);
          const isNext = s === next;
          const date = formatInTimeZone(addDays(now, s.day - days), rooftop.timezone, "MMM d");
          return (
            <li key={s.day} className={cn("rounded-[12px] border p-2.5 text-[12px]", isNext ? "border-warning bg-warning-soft/60" : "border-line")}>
              <div className="font-medium text-ink">Day {s.day} · {money(s.cut)}</div>
              <div className="text-muted">
                {isTaken ? <span className="line-through">Cut taken</span>
                  : isNext ? (activeHold ? `Deferred by hold until ${formatInTimeZone(new Date(activeHold.holdUntil!), rooftop.timezone, "MMM d")}` : s.day <= days ? "Due now" : `Next cut · ${date}`)
                  : `Scheduled · ${date}`}
              </div>
            </li>
          );
        })}
      </ol>
      {avoided.length > 0 && (
        <p className="mt-2 text-[12px] font-medium text-[#067647]">
          Avoided: {avoided.map((d) => money(d.simulatedSale!.cutAvoided)).join(", ")} (simulated outcome: sold during hold)
        </p>
      )}
    </div>
  );
}
