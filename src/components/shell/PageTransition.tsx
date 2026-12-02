"use client";
import { usePathname } from "next/navigation";

/** A soft fade-up whenever the route changes (re-keyed by path). Off under reduced motion. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <div key={pathname} className="anim-fade-up" style={{ animationDuration: "0.35s" }}>{children}</div>;
}
