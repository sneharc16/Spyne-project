"use client";
import { useBaton } from "@/store/useBaton";

/** Renders children once the persisted demo state has loaded (avoids SSR/localStorage mismatch). */
export function Ready({ children, fallback }: { children: React.ReactNode; fallback?: React.ReactNode }) {
  const hydrated = useBaton((s) => s.hydrated);
  if (!hydrated) return <>{fallback ?? <Skeleton />}</>;
  return <>{children}</>;
}

export function Skeleton() {
  return (
    // Viewport-tall so the footer is already below the fold: swapping in content causes no layout shift.
    <div className="flex min-h-[100dvh] flex-col gap-3" aria-busy="true" aria-label="Loading">
      <div className="no-scrollbar flex gap-4 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-[68px] w-[68px] shrink-0 rounded-pill" />)}
      </div>
      <div className="skeleton h-10 w-full rounded-pill md:w-2/3" />
      <div className="mt-2 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card overflow-hidden">
            <div className="skeleton aspect-[16/10] w-full" />
            <div className="space-y-2 p-4"><div className="skeleton h-4 w-2/3 rounded-pill" /><div className="skeleton h-3 w-1/2 rounded-pill" /><div className="skeleton mt-4 h-11 w-full rounded-pill" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
