import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

// Pill badge, mirroring Spyne's extracted pills (12px/500, full radius, tinted bg).
export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-[12px] font-medium leading-4 whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-chip text-ink",
        brand: "bg-brand-soft text-brand",
        info: "bg-info-soft text-info-strong",
        success: "bg-success-soft text-[#067647]",
        warning: "bg-warning-soft text-[#b54708]",
        danger: "bg-danger-soft text-[#b42318]",
        solid: "bg-brand text-white",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
