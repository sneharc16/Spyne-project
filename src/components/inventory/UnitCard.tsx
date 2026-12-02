"use client";
import { Check } from "lucide-react";
import { CarImage } from "@/components/common/CarImage";
import { DaysBadge, RecommendationPill } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import type { Rooftop } from "@/lib/types";
import type { UnitRow } from "@/store/derived";
import { actionLabel } from "./helpers";

// Mobile card (PRD §11.2): photo, YMM trim, days, total price, interest, buyers, recommendation, action.
export function UnitCard({ row, rooftop, taken, onOpen, onAct, reshoot = false }: {
  row: UnitRow; rooftop: Rooftop; taken: string | null; onOpen: () => void; onAct: () => void; reshoot?: boolean;
}) {
  const { unit, decision, days, matched, engaged } = row;
  return (
    <article className="card overflow-hidden">
      <button onClick={onOpen} className="flex w-full gap-3 p-3 text-left">
        <CarImage body={unit.body} colorHex={unit.colorHex} label={unit.media[0]?.label} alt={`${unit.color} ${ymm(unit)}`} className="h-[72px] w-[88px] shrink-0 rounded-[14px] min-[360px]:h-[84px] min-[360px]:w-[112px]" showLabel={false} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="line-clamp-2 text-[15px] leading-5 md:text-[15px]">{ymm(unit, false)}</h2>
            <DaysBadge days={days} className="shrink-0" />
          </div>
          <p className="truncate text-[13px] text-muted">{unit.trim} · {rooftop.city}</p>
          {reshoot && <span className="mt-0.5 inline-block rounded-pill bg-info-soft px-1.5 py-0.5 text-[11px] font-medium text-info-strong">Media gap</span>}
          <p className="mt-1 text-[15px] font-semibold tabular-nums text-ink">{money(totalPrice(unit, rooftop))} <span className="text-[11px] font-normal text-muted">total</span></p>
          <p className="text-[12px] tabular-nums text-muted">{money(decision.math.interestToDate)} interest · {matched} matched · {engaged} engaged</p>
        </div>
      </button>
      <div className="border-t border-line px-3 py-2.5">
        <div className="flex items-start gap-2">
          <RecommendationPill action={decision.action} className="mt-0.5 shrink-0" />
          <p className="text-[13px] leading-5 text-text">{decision.reasonLine}</p>
        </div>
        <div className="mt-2.5">
          {taken ? (
            <span className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-brand"><Check size={16} aria-hidden="true" /> {taken}</span>
          ) : decision.action === "watch" ? (
            <Button variant="outline" className="w-full" onClick={onOpen}>View details</Button>
          ) : (
            <Button className="w-full" onClick={onAct}>{actionLabel(decision)}</Button>
          )}
        </div>
      </div>
    </article>
  );
}
