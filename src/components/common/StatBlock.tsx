import { cn } from "@/lib/cn";

// Big number + short label (PRD §9), mirroring Spyne's "Measurable Results" stat style.
export function StatBlock({ value, label, hint, tone = "default", className }: {
  value: React.ReactNode; label: string; hint?: string; tone?: "default" | "brand"; className?: string;
}) {
  return (
    <div className={cn("card p-4 md:p-5", tone === "brand" && "bg-brand-tint border-brand-soft", className)}>
      <div className={cn("text-[26px] md:text-[32px] font-semibold tracking-tighter leading-none", tone === "brand" ? "text-brand" : "text-ink")}>{value}</div>
      <div className="mt-2 text-[13px] font-medium text-ink">{label}</div>
      {hint && <div className="mt-0.5 text-[12px] text-muted">{hint}</div>}
    </div>
  );
}
