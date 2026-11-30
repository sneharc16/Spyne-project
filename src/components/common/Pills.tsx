import { Badge } from "@/components/ui/badge";
import type { DecisionAction, UnitStatus } from "@/lib/types";
import { cn } from "@/lib/cn";

// RecommendationPill (PRD §9): Hold = violet, Cut = amber, Wholesale = red, Watch = grey; Transfer = blue (Build 1).
const REC: Record<DecisionAction, { label: string; tone: "brand" | "warning" | "danger" | "neutral" | "info" }> = {
  hold: { label: "Hold", tone: "brand" },
  cut: { label: "Cut", tone: "warning" },
  wholesale: { label: "Wholesale", tone: "danger" },
  transfer: { label: "Transfer", tone: "info" },
  watch: { label: "Watch", tone: "neutral" },
};
export function RecommendationPill({ action, className }: { action: DecisionAction; className?: string }) {
  const r = REC[action];
  return <Badge tone={r.tone} className={className}>{r.label}</Badge>;
}

// DaysBadge (PRD §9): 30–44 grey, 45–59 amber, 60+ red.
export function DaysBadge({ days, className }: { days: number; className?: string }) {
  const tone = days >= 60 ? "danger" : days >= 45 ? "warning" : "neutral";
  return <Badge tone={tone} className={cn("tabular-nums", className)}>{days} days</Badge>;
}

const STATUS: Record<UnitStatus, { label: string; tone: "success" | "warning" | "danger" | "info" }> = {
  available: { label: "Available", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  sold: { label: "Sold", tone: "danger" },
  in_transit: { label: "In transit", tone: "info" },
};
export function StatusChip({ status }: { status: UnitStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
