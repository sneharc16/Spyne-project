import { formatInTimeZone } from "date-fns-tz";
import type { Decision } from "@/lib/types";
import type { DecisionRecord } from "@/store/useBaton";
import { money } from "@/lib/format";

export function actionLabel(d: Decision): string {
  switch (d.action) {
    case "hold": return `Hold ${d.holdDays} days`;
    case "cut": return `Approve cut ${money(d.cutAmount ?? 0)}`;
    case "wholesale": return "Send to wholesale";
    case "transfer": return `Transfer to ${d.transfer?.label ?? "store"}`;
    case "watch": return "View details";
  }
}

/** A decision the manager already took that is still in force, as a short label. */
export function takenLabel(rec: DecisionRecord | undefined, now: Date, tz: string): string | null {
  if (!rec) return null;
  if (rec.action === "hold" && rec.holdUntil && Date.parse(rec.holdUntil) > now.getTime())
    return `Held until ${formatInTimeZone(new Date(rec.holdUntil), tz, "MMM d")}`;
  if (rec.action === "transfer" && rec.eta && Date.parse(rec.eta) > now.getTime())
    return `Transferring · arrives ${formatInTimeZone(new Date(rec.eta), tz, "MMM d")}`;
  if (rec.action === "cut" && now.getTime() - Date.parse(rec.at) < 7 * 86_400_000)
    return `${money(rec.amount ?? 0)} cut approved ${formatInTimeZone(new Date(rec.at), tz, "MMM d")}`;
  return null;
}
