import { Car, Contact, MessageSquareText, ShieldCheck, Receipt, Calculator, LayoutGrid, Gavel, FileUp, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

// PRD §10. Mobile tabs: Inventory · CRM · Vini · Compliance · More (Receipt, Economics, Overview).
export const PRIMARY_NAV: NavItem[] = [
  { href: "/inventory", label: "Inventory", icon: Car },
  { href: "/crm", label: "CRM", icon: Contact },
  { href: "/vini", label: "Vini", icon: MessageSquareText },
  { href: "/compliance", label: "Compliance", icon: ShieldCheck },
];

export const MORE_NAV: NavItem[] = [
  { href: "/sourcing", label: "Sourcing", icon: Gavel },
  { href: "/onboard", label: "Your data", icon: FileUp },
  { href: "/receipt", label: "Weekly Receipt", icon: Receipt },
  { href: "/economics", label: "Economics", icon: Calculator },
  { href: "/", label: "Overview", icon: LayoutGrid },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
