"use client";
import { StatBlock } from "@/components/common/StatBlock";
import { useInventory } from "@/store/derived";
import { money } from "@/lib/format";

// PRD §11.1: three stat blocks from seed data.
export function OverviewStats() {
  const inv = useInventory();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <StatBlock value={inv.rows.length} label="Aging units" hint="30+ days in stock, both rooftops" />
      <StatBlock value={money(inv.interestPaid)} label="Floorplan interest paid to date" hint="on those aging units" />
      <StatBlock value={inv.zeroBuyer} label="Units with zero matched buyers" hint="where the ladder or wholesale is honest" />
    </div>
  );
}
