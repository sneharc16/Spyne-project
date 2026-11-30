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
      <div className="h-8 w-2/3 animate-pulse rounded-card bg-chip" />
      <div className="h-4 w-1/2 animate-pulse rounded-card bg-chip" />
      <div className="mt-2 grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-card bg-chip" />)}
      </div>
    </div>
  );
}
