"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Moon } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { money, ymm } from "@/lib/format";
import { useInventory, type UnitRow } from "@/store/derived";
import { approveCut, approveHold, approveTransfer, sendToWholesale } from "@/store/actions";
import { UnitCard } from "./UnitCard";
import { UnitTable } from "./UnitTable";
import { UnitDetail } from "./UnitDetail";
import { takenLabel } from "./helpers";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "30", label: "30–44" },
  { id: "45", label: "45–59" },
  { id: "60", label: "60+" },
  { id: "zero", label: "Zero buyers" },
  { id: "engaged", label: "Has engaged buyer" },
  { id: "media", label: "Media gap" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

const SORTS = [
  { id: "risk", label: "Risk" },
  { id: "days", label: "Days in stock" },
  { id: "interest", label: "Interest paid" },
] as const;
type SortId = (typeof SORTS)[number]["id"];

function applyFilter(r: UnitRow, f: FilterId, reshoot?: Map<string, unknown>) {
  switch (f) {
    case "all": return true;
    case "30": return r.days < 45;
    case "45": return r.days >= 45 && r.days < 60;
    case "60": return r.days >= 60;
    case "zero": return r.matched === 0;
    case "engaged": return r.engaged > 0;
    case "media": return !!reshoot?.has(r.unit.vin);
  }
}

export function act(row: UnitRow) {
  const d = row.decision;
  if (d.action === "hold") approveHold(row.unit.vin, d.holdDays ?? 7);
  else if (d.action === "cut") approveCut(row.unit.vin);
  else if (d.action === "wholesale") sendToWholesale(row.unit.vin);
  else if (d.action === "transfer" && d.transfer) approveTransfer(row.unit.vin, d.transfer.rooftopId);
}

// Aged-Unit Review (PRD §11.2): replaces the Monday spreadsheet walk.
export function InventoryView() {
  const inv = useInventory();
  const router = useRouter();
  const [filter, setFilter] = useState<FilterId>("all");
  const [sort, setSort] = useState<SortId>("risk");
  const [openVin, setOpenVin] = useState<string | null>(null);
  const tz = inv.rooftopById.values().next().value!.timezone;

  const rows = useMemo(() => {
    const out = inv.rows.filter((r) => applyFilter(r, filter, inv.reshoot));
    const key = (r: UnitRow) => (sort === "risk" ? r.decision.risk : sort === "days" ? r.days : r.decision.math.interestToDate);
    return out.sort((a, b) => key(b) - key(a) || (a.unit.vin < b.unit.vin ? -1 : 1));
  }, [inv.rows, inv.reshoot, filter, sort]);
  const open = inv.rows.find((r) => r.unit.vin === openVin);
  const takenFor = (vin: string) => takenLabel(inv.latestDecision.get(vin), inv.now, tz);

  return (
    <>
      <div className="-mt-3 mb-5 flex flex-col gap-2 md:-mt-5 md:mb-7 md:flex-row md:items-center md:justify-between">
        <p className="text-muted">
          <span className="font-medium text-ink">{inv.rows.length} cars past 30 days</span> · {money(inv.interestPaid)} interest paid ·{" "}
          <span className="font-medium text-ink">{inv.needDecisionToday} need a decision today</span>
        </p>
        <span className="inline-flex items-center gap-1.5 self-start rounded-pill border border-line bg-surface px-3 py-2 text-[13px] text-muted">
          <Moon size={14} aria-hidden="true" /> Matched at {inv.matchedAtLabel}
        </span>
      </div>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filter">
          {FILTERS.map((f) => {
            const count = inv.rows.filter((r) => applyFilter(r, f.id, inv.reshoot)).length;
            return (
              <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
                className={cn("shrink-0 rounded-pill border px-3.5 min-h-[40px] text-[13px] font-medium transition-colors",
                  filter === f.id ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-text hover:bg-chip")}>
                {f.label} <span className="tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as SortId)} className="h-10 rounded-pill border border-line bg-surface px-3 text-[13px] font-medium text-ink">
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="card p-6 text-center text-muted">No cars in this view.</p>
      ) : (
        <>
          {/* Cards on phones, tablets and small laptops; the table from 1280px, where it fits beside the sidebar. */}
          <div className="grid gap-3 md:grid-cols-2 xl:hidden">
            {rows.map((r) => (
              <UnitCard key={r.unit.vin} row={r} rooftop={inv.rooftopById.get(r.unit.rooftopId)!} taken={takenFor(r.unit.vin)} reshoot={inv.reshoot.has(r.unit.vin)}
                onOpen={() => setOpenVin(r.unit.vin)} onAct={() => act(r)} />
            ))}
          </div>
          <div className="hidden xl:block">
            <UnitTable rows={rows} rooftopById={inv.rooftopById} takenFor={takenFor} now={inv.now} onAct={act} reshoot={inv.reshoot} />
          </div>
        </>
      )}

      <Sheet open={!!open} onClose={() => setOpenVin(null)} title={open ? ymm(open.unit, false) : ""}>
        {open && (
          <>
            <UnitDetail row={open} compact />
            <Link href={`/inventory/${open.unit.vin}`} onClick={() => setOpenVin(null)} className="mt-4 inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-brand"
              onMouseEnter={() => router.prefetch(`/inventory/${open.unit.vin}`)}>
              Open full page <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </>
        )}
      </Sheet>
    </>
  );
}
