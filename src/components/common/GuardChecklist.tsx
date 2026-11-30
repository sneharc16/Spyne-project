"use client";
import { Check, X, Clock } from "lucide-react";
import type { GuardCheck, RuleId } from "@/lib/types";
import { cn } from "@/lib/cn";

export const RULE_NAMES: Record<RuleId, string> = {
  L1: "Written consent for texts", L2: "Consent covers sales", L3: "Not opted out", L4: "Quiet hours",
  L5: "Frequency cap", L6: "Full total price", L7: "First-message price, kept 2 years", L8: "Live VIN status",
  L9: "No payment or finance terms", L10: "Bot disclosure", L11: "Honest media", L12: "Fair matching",
  L13: "No personal data in text", L14: "Honest former-price claim", NUM: "No free numbers in AI text",
};

// GuardChecklist (PRD §9): each rule as a row with ✓ / ✕ and the reason.
export function GuardChecklist({ checks, compact = false }: { checks: GuardCheck[]; compact?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {checks.map((c, i) => {
        const queued = c.rule === "L4" && !c.pass;
        return (
          <li key={`${c.rule}-${i}`} className={cn("flex gap-2.5", compact ? "py-2" : "py-2.5")}>
            <span className={cn("mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-pill",
              c.pass ? "bg-success-soft text-[#067647]" : queued ? "bg-warning-soft text-[#b54708]" : "bg-danger-soft text-[#b42318]")}
              aria-label={c.pass ? "Pass" : queued ? "Queued" : "Fail"}>
              {c.pass ? <Check size={13} /> : queued ? <Clock size={12} /> : <X size={13} />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink"><span className="mono text-[11px] text-muted">{c.rule}</span> {RULE_NAMES[c.rule]}</p>
              <p className="text-[12px] leading-4 text-muted">{c.detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
