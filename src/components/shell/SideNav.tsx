"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { MORE_NAV, PRIMARY_NAV, isActive, type NavItem } from "./nav";
import { Wordmark } from "./Wordmark";
import { SettingsButton } from "./SettingsSheet";
import { DemoModeBadge } from "@/components/common/DemoModeBadge";

function Item({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-pill px-3.5 min-h-[44px] text-[14px] font-medium transition-all duration-200",
        active ? "bg-brand-soft text-brand" : "text-text hover:translate-x-0.5 hover:bg-chip hover:text-ink",
      )}
    >
      {active && <span className="anim-pop absolute -left-4 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-pill bg-brand" aria-hidden="true" />}
      <Icon size={18} aria-hidden="true" strokeWidth={active ? 2.4 : 2} />
      {item.label}
    </Link>
  );
}

// Desktop console sidebar (≥1024px), PRD §9.
export function SideNav() {
  const pathname = usePathname();
  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 w-[248px] flex-col overflow-y-auto border-r border-line bg-surface px-4 py-5 print:hidden">
      <div className="flex items-center justify-between px-1.5 pb-6">
        <Wordmark id="bt-desktop" />
        <SettingsButton />
      </div>
      <nav aria-label="Primary" className="flex flex-col gap-1">
        <p className="eyebrow px-3.5 pb-1">Workspace</p>
        {PRIMARY_NAV.map((i) => (
          <Item key={i.href} item={i} pathname={pathname} />
        ))}
        <p className="eyebrow px-3.5 pb-1 pt-5">Tools &amp; reports</p>
        {MORE_NAV.map((i) => (
          <Item key={i.href} item={i} pathname={pathname} />
        ))}
      </nav>
      <div className="mt-auto rounded-card bg-brand-tint p-3.5 text-[12px] text-muted">
        <div className="mb-1.5"><DemoModeBadge /></div>
        Lakeside Motors group · 3 rooftops
        <br />
        Seeded demo data, no real PII
      </div>
    </aside>
  );
}
