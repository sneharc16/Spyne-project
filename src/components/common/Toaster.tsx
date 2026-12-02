"use client";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { useBaton } from "@/store/useBaton";
import { cn } from "@/lib/cn";

export function Toaster() {
  const toasts = useBaton((s) => s.toasts);
  const dismiss = useBaton((s) => s.dismissToast);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-auto lg:right-6 lg:items-end print:hidden">
      {toasts.map((t) => {
        const Icon = t.tone === "success" ? CheckCircle2 : t.tone === "danger" ? AlertCircle : Info;
        return (
          <div key={t.id} role="status" className={cn("pointer-events-auto flex w-full max-w-[420px] items-start gap-2.5 rounded-card bg-ink px-4 py-3 text-[14px] text-white shadow-card")}>
            <Icon size={18} className={cn("mt-0.5 shrink-0", t.tone === "success" ? "text-[#6ce9a6]" : t.tone === "danger" ? "text-[#fda29b]" : "text-white/80")} aria-hidden="true" />
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="-m-1 p-1 text-white/70 hover:text-white"><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}
