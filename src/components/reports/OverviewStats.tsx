"use client";
import Link from "next/link";
import { ArrowRight, Clock3 } from "lucide-react";
import { CountUp } from "@/components/common/CountUp";
import { CarPhoto } from "@/components/common/CarPhoto";
import { RecommendationPill } from "@/components/common/Pills";
import { useInventory } from "@/store/derived";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";

// PRD §11.1: three stat blocks from seed data, plus a swipeable rail of the cars that need a call today.
export function OverviewStats() {
  const inv = useInventory();
  const urgent = [...inv.rows].filter((r) => r.unit.status === "available").sort((a, b) => b.decision.risk - a.decision.risk).slice(0, 8);
  const stats = [
    { value: inv.rows.length, label: "Aging units", hint: "30+ days in stock", fmt: (n: number) => String(Math.round(n)) },
    { value: inv.interestPaid, label: "Floorplan interest paid", hint: "on those units, to date", fmt: (n: number) => money(n) },
    { value: inv.zeroBuyer, label: "Units with zero buyers", hint: "where the ladder is honest", fmt: (n: number) => String(Math.round(n)) },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s, i) => (
          <div key={s.label} className="card anim-fade-up p-4 md:p-5" style={{ ["--i" as string]: i }}>
            <div className="text-[30px] font-semibold leading-none tracking-tighter text-ink md:text-[36px]"><CountUp value={s.value} format={s.fmt} /></div>
            <div className="mt-2 text-[13px] font-medium text-ink">{s.label}</div>
            <div className="text-[12px] text-muted">{s.hint}</div>
          </div>
        ))}
      </div>

      <section aria-labelledby="today">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="today">Cars that need you today</h2>
          <Link href="/inventory" className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-brand">See all <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          {urgent.map((r, i) => {
            const rt = inv.rooftopById.get(r.unit.rooftopId)!;
            return (
              <Link key={r.unit.vin} href={`/inventory/${r.unit.vin}`} className="card lift press anim-fade-up group w-[260px] shrink-0 snap-start overflow-hidden" style={{ ["--i" as string]: i }}>
                <div className="relative">
                  <CarPhoto make={r.unit.make} model={r.unit.model} body={r.unit.body} colorHex={r.unit.colorHex} alt={ymm(r.unit)} className="aspect-[16/10] w-full" sizes="260px" credit="none" />
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-pill bg-black/55 px-2 py-0.5 text-[11.5px] font-semibold text-white backdrop-blur"><Clock3 size={11} aria-hidden="true" /> Day {r.days}</span>
                  <RecommendationPill action={r.decision.action} className="absolute right-2.5 top-2.5" />
                </div>
                <div className="p-3">
                  <p className="truncate text-[14.5px] font-semibold text-ink">{ymm(r.unit, false)}</p>
                  <p className="text-[13px] text-muted"><b className="text-ink tabular-nums">{money(totalPrice(r.unit, rt))}</b> · {r.matched} buyers · {rt.city}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
