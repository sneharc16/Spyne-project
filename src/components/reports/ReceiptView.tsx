"use client";
import { useMemo } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Badge } from "@/components/ui/badge";
import { useBaton } from "@/store/useBaton";
import { useInventory } from "@/store/derived";
import { simulateNetwork } from "@/lib/network";
import { money } from "@/lib/format";
import { DAY_MS } from "@/lib/time";

// Weekly Receipt (PRD §11.7): replaces a GM dashboard. Leading indicators per rooftop only;
// sold-unit lift only at network level, with a confidence interval.
export function ReceiptView() {
  const inv = useInventory();
  const decisions = useBaton((s) => s.decisions);
  const engagements = useBaton((s) => s.engagements);
  const units = useBaton((s) => s.units);
  const rooftops = useBaton((s) => s.rooftops);
  const tz = rooftops[0]!.timezone;
  const end = inv.now;
  const start = new Date(end.getTime() - 6 * DAY_MS);
  const range = `${formatInTimeZone(start, tz, "MMM d")}–${formatInTimeZone(end, tz, formatInTimeZone(start, tz, "MMM") === formatInTimeZone(end, tz, "MMM") ? "d" : "MMM d")}`;
  const net = useMemo(() => simulateNetwork(), []);

  const rows = rooftops.map((r) => {
    const vins = new Set(units.filter((u) => u.rooftopId === r.id).map((u) => u.vin));
    const inWindow = (at: string) => Date.parse(at) >= start.getTime() - DAY_MS && Date.parse(at) <= end.getTime();
    const dec = decisions.filter((d) => vins.has(d.vin) && inWindow(d.at));
    const eng = engagements.filter((e) => vins.has(e.vin) && inWindow(e.at));
    return {
      rooftop: r,
      decided: new Set(dec.map((d) => d.vin)).size,
      aging: inv.rows.filter((x) => x.unit.rooftopId === r.id).length,
      cutsAvoided: dec.reduce((s, d) => s + (d.simulatedSale?.cutAvoided ?? 0), 0),
      matched: inv.pool.filter((m) => m.rooftopId === r.id && !m.holdout).length,
      engaged: eng.filter((e) => e.state !== "contacted").length,
      appointments: eng.filter((e) => e.state === "appointment" || e.state === "showed").length,
      shows: eng.filter((e) => e.state === "showed").length,
      // A transferred car changes store, so count transfers by origin and destination, not by current lot.
      transfersOut: decisions.filter((d) => d.action === "transfer" && d.fromRooftopId === r.id && inWindow(d.at)).length,
      transfersIn: decisions.filter((d) => d.action === "transfer" && d.toRooftopId === r.id && inWindow(d.at)).length,
    };
  });
  const pts = (x: number) => `${x >= 0 ? "" : "−"}${Math.abs(x * 100).toFixed(1)}`;

  return (
    <div className="mx-auto max-w-[680px]">
      <p className="eyebrow mb-2">GM · Weekly Receipt (email preview)</p>
      <article className="card overflow-hidden" aria-label="Weekly receipt email">
        <header className="border-b border-line bg-[#fafafa] px-4 py-3 text-[13px] md:px-6">
          <p><span className="text-muted">From:</span> Baton for Vini &lt;receipts@baton.example&gt;</p>
          <p><span className="text-muted">To:</span> General Manager, Lakeside Motors</p>
          <p className="mt-1 text-[15px] font-semibold text-ink">Baton weekly receipt · Lakeside Motors · {range}</p>
        </header>
        <div className="px-4 py-5 md:px-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge tone="warning">Simulated data</Badge>
            <span className="text-[12px] text-muted">Leading indicators per rooftop. Sold-unit lift is network-only.</span>
          </div>
          {rows.map((r) => (
            <section key={r.rooftop.id} className="mb-5">
              <h2 className="h3 mb-2">{r.rooftop.name}, {r.rooftop.city}</h2>
              <table className="w-full text-[14px]">
                <tbody className="divide-y divide-line">
                  {[
                    ["Aging units decided", `${r.decided} of ${r.aging}`],
                    ["Price cuts avoided", money(r.cutsAvoided)],
                    ["Buyers matched", r.matched],
                    ["Engaged", r.engaged],
                    ["Appointments", r.appointments],
                    ["Shows", r.shows],
                    ["Cars transferred in / out", `${r.transfersIn} / ${r.transfersOut}`],
                  ].map(([k, v]) => (
                    <tr key={String(k)}><td className="py-2 text-text">{k}</td><td className="py-2 text-right font-semibold tabular-nums text-ink">{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          <section className="rounded-card bg-brand-tint p-4">
            <p className="eyebrow mb-1">Network</p>
            <p className="text-[15px] leading-6 text-ink">
              Across {net.rooftops} simulated Spyne rooftops, contacted buyers bought at <b>{(net.contacted.rate * 100).toFixed(1)}%</b> vs{" "}
              <b>{(net.holdout.rate * 100).toFixed(1)}%</b> in the holdout (95% CI {pts(net.ci[0])} to {pts(net.ci[1])} pts).{" "}
              {net.significant ? <b>Significant.</b> : <b>Not yet significant.</b>}
            </p>
            <p className="mt-1 text-[12px] text-muted">{net.contacted.n.toLocaleString("en-US")} contacted, {net.holdout.n.toLocaleString("en-US")} in the 15% holdout this week.</p>
          </section>
          <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">
            Sold-unit lift is not shown per rooftop: one store&apos;s holdout is too small to measure honestly.
          </p>
        </div>
      </article>
    </div>
  );
}
