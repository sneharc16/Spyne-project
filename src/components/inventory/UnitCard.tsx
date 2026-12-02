"use client";
import Link from "next/link";
import { Check, ChevronRight, Clock3, Users } from "lucide-react";
import { CarPhoto } from "@/components/common/CarPhoto";
import { RecommendationPill } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import type { Rooftop } from "@/lib/types";
import type { UnitRow } from "@/store/derived";
import { actionLabel } from "./helpers";
import { cn } from "@/lib/cn";

// Listing card (Redesign): photo first, price bold, one clear action. Tap the photo or title to open.
export function UnitCard({ row, rooftop, taken, onOpen, onAct, reshoot = false, index = 0, priority = false }: {
  row: UnitRow; rooftop: Rooftop; taken: string | null; onOpen: () => void; onAct: () => void; reshoot?: boolean; index?: number; priority?: boolean;
}) {
  const { unit, decision, days, matched, engaged } = row;
  const tone = days >= 60 ? "bg-danger" : days >= 45 ? "bg-warning" : "bg-ink/70";
  return (
    // The first row is above the fold: no entrance fade there, so the photo paints at once (LCP).
    <article className={cn("card lift group flex flex-col overflow-hidden", index >= 3 && "anim-fade-up")} style={{ ["--i" as string]: Math.min(index - 3, 12) }}>
      <button onClick={onOpen} className="press relative block text-left" aria-label={`Open ${ymm(unit)}`}>
        <CarPhoto make={unit.make} model={unit.model} body={unit.body} colorHex={unit.colorHex} alt={`${unit.color} ${ymm(unit)}`}
          label={unit.media[0]?.label} className="aspect-[16/10] w-full" sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw" credit="compact" priority={priority} />
        <span className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent" />
        <span className={cn("absolute left-3 top-3 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-[12px] font-semibold text-white shadow-sm backdrop-blur", tone)}>
          <Clock3 size={12} aria-hidden="true" /> Day {days}
        </span>
        <RecommendationPill action={decision.action} className="absolute right-3 top-3 shadow-sm" />
        {reshoot && <span className="absolute bottom-2 right-2 rounded-pill bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-info-strong">Media gap</span>}
      </button>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <button onClick={onOpen} className="min-w-0 text-left">
            <h2 className="line-clamp-1 text-[16px] font-semibold leading-6 tracking-tight text-ink md:text-[16px]">{ymm(unit, false)}</h2>
            <p className="truncate text-[13px] text-muted">{unit.trim} · {unit.miles.toLocaleString("en-US")} mi · {rooftop.city}</p>
          </button>
          <div className="shrink-0 text-right">
            <p className="text-[18px] font-bold leading-6 tracking-tight tabular-nums text-ink">{money(totalPrice(unit, rooftop))}</p>
            <p className="text-[11px] text-muted">total price</p>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[12.5px]">
          <span className="inline-flex items-center gap-1 rounded-pill bg-brand-tint px-2 py-1 font-medium text-brand"><Users size={13} aria-hidden="true" /> {matched} matched</span>
          {engaged > 0 && <span className="inline-flex items-center gap-1 rounded-pill bg-success-soft px-2 py-1 font-medium text-[#067647]"><span className="h-1.5 w-1.5 animate-pulse rounded-pill bg-success" /> {engaged} engaged</span>}
          <span className="ml-auto text-muted tabular-nums">{money(decision.math.interestToDate)} interest</span>
        </div>

        <p className="mt-3 line-clamp-2 text-[13.5px] leading-5 text-text">{decision.reasonLine}</p>

        <div className="mt-auto flex items-center gap-2 pt-4">
          {taken ? (
            <span className="inline-flex min-h-[44px] flex-1 items-center gap-1.5 text-[13px] font-medium text-brand"><Check size={16} aria-hidden="true" /> {taken}</span>
          ) : decision.action === "watch" ? (
            <Link href={`/inventory/${unit.vin}`} className="inline-flex min-h-[44px] flex-1 items-center text-[14px] font-medium text-brand">View details</Link>
          ) : (
            <Button className="press flex-1" onClick={onAct}>{actionLabel(decision)}</Button>
          )}
          <button onClick={onOpen} aria-label="Details" className="press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-line text-ink hover:bg-chip">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}
