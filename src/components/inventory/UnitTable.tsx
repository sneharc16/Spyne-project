"use client";
import Link from "next/link";
import { Check } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { CarImage } from "@/components/common/CarImage";
import { DaysBadge, RecommendationPill } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import { addDays } from "@/lib/time";
import type { Rooftop } from "@/lib/types";
import type { UnitRow } from "@/store/derived";
import { actionLabel } from "./helpers";

// Desktop table (PRD §11.2): card fields plus next scheduled cut and wholesale estimate.
export function UnitTable({ rows, rooftopById, takenFor, now, onAct, reshoot }: {
  rows: UnitRow[]; rooftopById: Map<string, Rooftop>; takenFor: (vin: string) => string | null; now: Date; onAct: (row: UnitRow) => void; reshoot?: Map<string, unknown>;
}) {
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-left text-[14px]">
        <thead className="bg-brand-tint text-[12px] uppercase tracking-wide text-muted">
          <tr>
            <th className="min-w-[230px] px-4 py-3 font-medium">Vehicle</th>
            <th className="px-3 py-3 font-medium">In stock</th>
            <th className="px-3 py-3 text-right font-medium">Total price</th>
            <th className="px-3 py-3 text-right font-medium">Interest</th>
            <th className="px-3 py-3 font-medium">Buyers</th>
            <th className="px-3 py-3 font-medium">Recommendation</th>
            <th className="px-3 py-3 font-medium">Next cut</th>
            <th className="px-3 py-3 text-right font-medium">Wholesale est.</th>
            <th className="px-4 py-3"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { unit, decision, days } = row;
            const rt = rooftopById.get(unit.rooftopId)!;
            const m = decision.math;
            const taken = takenFor(unit.vin);
            return (
              <tr key={unit.vin} className="border-t border-line align-top hover:bg-[#fcfbff]">
                <td className="px-4 py-3">
                  <Link href={`/inventory/${unit.vin}`} className="flex items-center gap-3 hover:text-brand">
                    <CarImage body={unit.body} colorHex={unit.colorHex} alt={`${unit.color} ${ymm(unit)}`} className="h-11 w-16 shrink-0 rounded-[10px]" showLabel={false} />
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{ymm(unit, false)}</span>
                      <span className="block text-[12px] text-muted">{unit.trim} · {rt.city} · <span className="mono">…{unit.vin.slice(-6)}</span></span>
                      {reshoot?.has(unit.vin) && <span className="mt-0.5 inline-block rounded-pill bg-info-soft px-1.5 py-0.5 text-[11px] font-medium text-info-strong">Media gap</span>}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-3"><DaysBadge days={days} /></td>
                <td className="px-3 py-3 text-right font-medium tabular-nums text-ink">{money(totalPrice(unit, rt))}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(m.interestToDate)}</td>
                <td className="px-3 py-3 whitespace-nowrap tabular-nums">{row.matched} matched<br /><span className="text-muted">{row.engaged} engaged</span></td>
                <td className="min-w-[220px] max-w-[280px] px-3 py-3">
                  <RecommendationPill action={decision.action} />
                  <p className="mt-1 text-[13px] leading-5">{decision.reasonLine}</p>
                </td>
                <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                  {m.nextCutDay !== null ? (<>{money(m.nextCut)}<br /><span className="text-muted">{m.nextCutInDays === 0 ? "due now" : formatInTimeZone(addDays(now, m.nextCutInDays ?? 0), rt.timezone, "MMM d")}</span></>) : "—"}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{money(unit.wholesaleEstimate)}</td>
                <td className="px-4 py-3 text-right">
                  {taken ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-brand"><Check size={15} aria-hidden="true" />{taken}</span>
                  ) : decision.action === "watch" ? (
                    <Link href={`/inventory/${unit.vin}`} className="text-[13px] font-medium text-brand">View</Link>
                  ) : (
                    <Button size="sm" onClick={() => onAct(row)}>{actionLabel(decision)}</Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
