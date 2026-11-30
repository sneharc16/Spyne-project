import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

// shadcn/ui-style Button, restyled to Spyne's extracted CTA: full pill, 500 weight, brand violet.
// NOTE: shadcn/ui is a copy-in component kit; components live here rather than via its CLI so the
// build needs no network step and stays small.
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-btn font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 min-h-[44px] text-[14px] md:text-[15px]",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white hover:bg-brand-strong",
        secondary: "bg-brand-soft text-brand hover:bg-[#e8deff]",
        outline: "border border-line bg-surface text-ink hover:bg-chip",
        ghost: "text-ink hover:bg-chip",
        danger: "bg-danger text-white hover:opacity-90",
      },
      size: {
        md: "px-[18px] py-3",
        sm: "px-4 py-2 min-h-[36px] text-[13px]",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = "Button";
