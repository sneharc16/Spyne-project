"use client";
import Link from "next/link";
import { Check } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { CarPhoto } from "@/components/common/CarPhoto";
import { DaysBadge, RecommendationPill } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import { addDays } from "@/lib/time";
import type { Rooftop } from "@/lib/types";
import type { UnitRow } from "@/store/derived";
import { actionLabel } from "./helpers";

// Desktop table (PRD §11.2): card fields plus next scheduled cut and wholesale estimate.
// Shown from 1280px up; compact enough for a 1280 laptop with the sidebar (~970px of content).
// Below that, the same rows render as cards. It still scrolls sideways rather than clip if squeezed.
export function UnitTable({ rows, rooftopById, takenFor, now, onAct, reshoot }: {
  rows: UnitRow[]; rooftopById: Map<string, Rooftop>; takenFor: (vin: string) => string | null; now: Date; onAct: (row: UnitRow) => void; reshoot?: Map<string, unknown>;
}) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[940px] text-left text-[14px]">
          <thead className="bg-brand-tint text-[12px] uppercase tracking-wide text-muted">
            <tr>
              <th className="min-w-[220px] px-4 py-3 font-medium">Vehicle</th>
              <th className="px-2 py-3 font-medium">In stock</th>
              <th className="px-2 py-3 text-right font-medium">Total price</th>
              <th className="px-2 py-3 font-medium">Buyers</th>
              <th className="px-3 py-3 font-medium">Recommendation</th>
              <th className="px-2 py-3 font-medium">Next cut · Wholesale</th>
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
                    <Link href={`/inventory/${unit.vin}`} className="flex min-h-[44px] items-center gap-3 hover:text-brand">
                      <CarPhoto make={unit.make} model={unit.model} body={unit.body} colorHex={unit.colorHex} alt={`${unit.color} ${ymm(unit)}`} className="h-12 w-[72px] shrink-0 rounded-[10px]" sizes="72px" credit="none" />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{ymm(unit, false)}</span>
                        <span className="block text-[12px] text-muted">{unit.trim} · {rt.city}</span>
                        <span className="mono block text-[11px] text-muted">…{unit.vin.slice(-6)}</span>
                        {reshoot?.has(unit.vin) && <span className="mt-0.5 inline-block rounded-pill bg-info-soft px-1.5 py-0.5 text-[11px] font-medium text-info-strong">Media gap</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="px-2 py-3"><DaysBadge days={days} /></td>
                  <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                    <span className="font-medium text-ink">{money(totalPrice(unit, rt))}</span>
                    <span className="block text-[12px] text-muted">{money(m.interestToDate)} interest</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 tabular-nums">{row.matched} matched<br /><span className="text-muted">{row.engaged} engaged</span></td>
                  <td className="min-w-[220px] px-3 py-3">
                    <RecommendationPill action={decision.action} />
                    <p className="mt-1 line-clamp-3 text-[13px] leading-5" title={decision.reasonLine}>{decision.reasonLine}</p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-[13px] tabular-nums">
                    {m.nextCutDay !== null
                      ? <>{money(m.nextCut)} · {m.nextCutInDays === 0 ? "due now" : formatInTimeZone(addDays(now, m.nextCutInDays ?? 0), rt.timezone, "MMM d")}</>
                      : "No cut scheduled"}
                    <span className="block text-muted">Wholesale {money(unit.wholesaleEstimate)}</span>
                  </td>
                  <td className="w-[150px] px-4 py-3 text-right">
                    {taken ? (
                      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-brand"><Check size={15} aria-hidden="true" />{taken}</span>
                    ) : decision.action === "watch" ? (
                      <Link href={`/inventory/${unit.vin}`} className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-brand">View</Link>
                    ) : (
                      <Button size="sm" className="h-auto min-h-[44px] whitespace-normal leading-tight" onClick={() => onAct(row)}>{actionLabel(decision)}</Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
