"use client";
import { useState } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Check, ChevronDown, Gavel, ShieldCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBaton } from "@/store/useBaton";
import { addToWatchlist, createServiceTask, useDemand } from "@/store/demand";
import { contactLabel, money, pct } from "@/lib/format";
import { SOURCING } from "@/lib/policy";
import { CarPhoto } from "@/components/common/CarPhoto";
import { useProgressive } from "@/lib/useProgressive";
import { transferQuote } from "@/lib/transfer";
import { cn } from "@/lib/cn";

// Buy list + service lane (Build 2, docs/extensions.md §2A–2B).
export function SourcingView() {
  const { clusters, opportunities } = useDemand();
  const rooftops = useBaton((s) => s.rooftops);
  const units = useBaton((s) => s.units);
  /** A car of this model sitting at another store in the group: move it before buying one (Build 1 + 2). */
  // Only nearby stores: a cross-country move rarely pays (see Build 1), so it isn't suggested here.
  const elsewhere = (c: (typeof clusters)[number]) => {
    const here = rooftops.find((r) => r.id === c.rooftopId);
    for (const u of units) {
      if (u.rooftopId === c.rooftopId || u.status !== "available") continue;
      if (!(c.model ? u.model === c.model : u.make === c.make && u.body === c.body)) continue;
      const from = rooftops.find((r) => r.id === u.rooftopId);
      const q = from && here && from.groupId === here.groupId ? transferQuote(from, here) : null;
      if (q && q.roadMiles <= 300) return { u, q };
    }
    return null;
  };
  const watchlist = useBaton((s) => s.watchlist);
  const serviceTasked = useBaton((s) => s.serviceTasked);
  const [tab, setTab] = useState<"buy" | "service">("buy");
  const [store, setStore] = useState<string>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const city = (id: string) => rooftops.find((r) => r.id === id)?.city ?? id;
  const shown = clusters.filter((c) => store === "all" || c.rooftopId === store);
  const visibleCount = useProgressive(shown.length, 4);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-pill border border-line bg-surface p-1" role="tablist">
          {([["buy", `Buy list · ${clusters.length}`], ["service", `Service lane · ${opportunities.length}`]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cn("min-h-[40px] rounded-pill px-4 text-[13px] font-medium", tab === id ? "bg-brand text-white" : "text-text")}>{label}</button>
          ))}
        </div>
      </div>

      {tab === "buy" ? (
        <>
          <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0" role="group" aria-label="Store">
            {[{ id: "all", label: "All stores" }, ...rooftops.map((r) => ({ id: r.id, label: r.city }))].map((o) => (
              <button key={o.id} onClick={() => setStore(o.id)} aria-pressed={store === o.id}
                className={cn("shrink-0 rounded-pill border px-3.5 min-h-[40px] text-[13px] font-medium", store === o.id ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>
                {o.label}
              </button>
            ))}
          </div>
          <p className="mb-4 flex items-start gap-2 text-[12.5px] text-muted">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            Built from stated preferences only (L12), shown as counts. Groups smaller than {SOURCING.minClusterSize} buyers stay hidden. Nobody is contacted from this page.
          </p>
          {shown.length === 0 ? <p className="card p-6 text-center text-muted">No unmet demand at this store.</p> : (
            <div className="grid gap-3 md:grid-cols-2">
              {shown.slice(0, visibleCount).map((c) => {
                const on = watchlist.includes(c.key);
                return (
                  <article key={c.key} className="card lift anim-fade-up group flex flex-col overflow-hidden" style={{ ["--i" as string]: Math.min(shown.indexOf(c), 10) }}>
                    <div className="relative">
                      <CarPhoto make={c.make} model={c.model ?? ""} body={c.body} colorHex="#b8bcc4" alt={c.label} className="aspect-[16/7] w-full" sizes="(max-width: 768px) 100vw, 50vw" credit="compact" />
                      <span className="absolute left-3 top-3 rounded-pill bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-ink shadow-sm">Not on your lot</span>
                    </div>
                    <div className="flex flex-1 flex-col p-4 md:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="eyebrow">{city(c.rooftopId)}</p>
                        <h2 className="h3">{c.label}</h2>
                      </div>
                      <div className="text-right">
                        <p className="text-[26px] font-semibold leading-none tracking-tight tabular-nums text-brand">{c.askedGap}</p>
                        <p className="text-[12px] text-muted">buyers asking</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={c.strongGap > 0 ? "brand" : "neutral"}>{c.strongGap} with nothing else on the lot</Badge>
                      <Badge>{c.askedGap - c.strongGap} would take a substitute</Badge>
                      <Badge tone="info">{pct(c.timingShare)} lease ending or shopping now</Badge>
                    </div>
                    <p className="mt-3 text-[14px] text-ink">
                      {c.yearMin}+ · under {c.maxMiles.toLocaleString("en-US")} mi · budgets {money(c.budget.low)}–{money(c.budget.high)}
                    </p>
                    {(() => {
                      const hit = elsewhere(c);
                      return hit ? (
                        <p className="mt-2 rounded-card bg-info-soft/60 p-2.5 text-[13px] text-ink">
                          {city(hit.u.rooftopId)} has a {hit.u.year} {hit.u.make} {hit.u.model} on its lot, {hit.q.roadMiles} mi away (~{money(hit.q.cost)} to move): check a transfer before buying one.
                        </p>
                      ) : null;
                    })()}
                    <p className="mt-1 text-[14px]">
                      Bid ceiling <b className="tabular-nums text-ink">{money(c.bidCeiling)}</b> <span className="rounded-pill bg-chip px-1.5 py-0.5 text-[10.5px] font-medium text-muted">estimate</span>
                    </p>
                    <details className="group mt-1 text-[12.5px] text-muted">
                      <summary className="flex min-h-[36px] cursor-pointer list-none items-center gap-1 font-medium text-brand">How the ceiling is set <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
                      Median budget {money(c.budget.mid)} − recon {money(SOURCING.reconEstimate)} − target front gross {money(SOURCING.targetFrontGross)} − {SOURCING.carryDays} days of carry {money(c.carry30)} = {money(c.bidCeiling)}. A ceiling, not a price.
                    </details>
                    <div className="mt-auto pt-3">
                      {on ? (
                        <span className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-brand"><Check size={16} aria-hidden="true" /> On the auction watchlist · task created</span>
                      ) : (
                        <Button variant="secondary" className="w-full" disabled={busy === c.key} onClick={async () => { setBusy(c.key); await addToWatchlist(c); setBusy(null); }}>
                          <Gavel size={16} aria-hidden="true" /> Add to auction watchlist
                        </Button>
                      )}
                    </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 flex items-start gap-3 rounded-card border border-brand-soft bg-brand-tint p-4 text-[14px] text-ink">
            <Wrench size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <p>
              <b>No message will be sent.</b> These customers agreed to service messages only, so they can&apos;t get sales texts (L2).
              Baton tells the service advisor instead: ask in person, at a visit the customer already booked.
            </p>
          </div>
          {opportunities.length === 0 ? <p className="card p-6 text-center text-muted">No service visits in the next {SOURCING.serviceWindowDays} days match the buy list.</p> : (
            <ul className="card divide-y divide-line">
              {opportunities.map((o) => {
                const v = o.contact.ownedVehicle!;
                const done = serviceTasked.includes(o.contact.id);
                const tz = rooftops.find((r) => r.id === o.contact.rooftopId)?.timezone ?? "America/Chicago";
                return (
                  <li key={o.contact.id} className="grid gap-3 p-4 md:grid-cols-[96px_1fr_auto] md:items-center">
                    <CarPhoto make={v.make} model={v.model} body={v.body} colorHex="#b8bcc4" alt={`${v.year} ${v.make} ${v.model}`} className="hidden h-[64px] w-[96px] rounded-[12px] md:block" sizes="96px" credit="none" />
                    <div>
                      <p className="text-[15px] font-medium text-ink">{contactLabel(o.contact)} · {v.year} {v.make} {v.model} · {v.miles.toLocaleString("en-US")} mi</p>
                      <p className="text-[13px] text-muted">
                        Service visit {formatInTimeZone(new Date(v.nextServiceAt!), tz, "EEE MMM d")} ({o.daysToVisit === 0 ? "today" : `in ${o.daysToVisit} days`}) · {city(o.contact.rooftopId)}
                      </p>
                      <p className="mt-1 text-[13.5px] text-ink">
                        {o.cluster.askedGap} buyers want a {o.cluster.label}. Offer ceiling <b className="tabular-nums">{money(o.offerCeiling)}</b>{" "}
                        <span className="text-[12px] text-muted">(estimate: buy-list ceiling {o.mileageAdjustment >= 0 ? "+" : "−"} {money(Math.abs(o.mileageAdjustment))} for mileage)</span>
                      </p>
                    </div>
                    {done ? (
                      <span className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-brand"><Check size={16} aria-hidden="true" /> Task with the service advisor</span>
                    ) : (
                      <Button variant="secondary" disabled={busy === o.contact.id} onClick={async () => { setBusy(o.contact.id); await createServiceTask(o.contact.id); setBusy(null); }}>
                        Create service-advisor task
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}
