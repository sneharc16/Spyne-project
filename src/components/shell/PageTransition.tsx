"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * A soft fade-up when the route changes. Not on the first load: an entrance fade there delays the
 * first paint of the biggest image (LCP). Off under reduced motion.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  return (
    <div key={pathname} className={first.current ? undefined : "anim-fade-up"} style={first.current ? undefined : { animationDuration: "0.35s" }}>
      {children}
    </div>
  );
}
