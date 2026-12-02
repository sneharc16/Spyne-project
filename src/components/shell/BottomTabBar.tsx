"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { Sheet } from "@/components/ui/sheet";
import { MORE_NAV, PRIMARY_NAV, isActive } from "./nav";

// Mobile bottom tab bar (<1024px), 5 tabs, PRD §9/§10.
export function BottomTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_NAV.some((i) => isActive(pathname, i.href));

  // Short landscape phones: icons only and a 44px bar, so content keeps the little height there is.
  const tab = "flex flex-1 flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium short:min-h-[44px]";
  return (
    <>
      <nav
        aria-label="Primary"
        className="safe-x lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)] print:hidden"
      >
        <div className="mx-auto flex max-w-[560px]">
          {PRIMARY_NAV.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={cn(tab, active ? "text-brand" : "text-muted")}>
                <span className={cn("inline-flex h-7 w-12 items-center justify-center rounded-pill transition-all duration-300", active ? "bg-brand-soft" : "bg-transparent")}>
                  <Icon size={21} aria-hidden="true" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className="short:sr-only">{item.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setMoreOpen(true)} className={cn(tab, moreActive ? "text-brand" : "text-muted")} aria-haspopup="dialog">
            <MoreHorizontal size={21} aria-hidden="true" />
            <span className="short:sr-only">More</span>
          </button>
        </div>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="flex flex-col gap-1">
          {MORE_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-card px-3 min-h-[52px] text-[15px] font-medium text-ink hover:bg-chip">
                <Icon size={20} className="text-brand" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
