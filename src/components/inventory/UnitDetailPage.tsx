"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useBaton } from "@/store/useBaton";
import { useInventory } from "@/store/derived";
import { decide } from "@/lib/decisionEngine";
import { daysInStock } from "@/lib/matchEngine";
import { UnitDetail } from "./UnitDetail";

export function UnitDetailPage({ vin }: { vin: string }) {
  const inv = useInventory();
  const unit = useBaton((s) => s.units.find((u) => u.vin === vin));
  const assumptions = useBaton((s) => s.assumptions);
  let row = inv.rows.find((r) => r.unit.vin === vin);
  if (!row && unit) {
    // Not in the aging list (fresh, sold or wholesaled): still show the unit honestly.
    row = { unit, days: daysInStock(unit, inv.now), matched: 0, engaged: 0, holdout: 0, matches: [],
      decision: decide(unit, inv.rooftopById.get(unit.rooftopId)!, { matched: 0, engaged: 0 }, inv.now, assumptions) };
  }
  return (
    <div className="mx-auto max-w-[760px]">
      <Link href="/inventory" className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-brand">
        <ArrowLeft size={16} aria-hidden="true" /> Aged-Unit Review
      </Link>
      {row ? <UnitDetail row={row} /> : <p className="card p-6">No unit with VIN <span className="mono">{vin}</span>.</p>}
    </div>
  );
}
