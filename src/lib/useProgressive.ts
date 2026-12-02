"use client";
import { useEffect, useState } from "react";

/**
 * Render the first `initial` items right away and the rest once the browser is idle, so a long
 * photo grid doesn't block the main thread in one long task after hydration (TBT).
 */
export function useProgressive(total: number, initial = 6): number {
  const [n, setN] = useState(Math.min(total, initial));
  useEffect(() => {
    if (n >= total) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const id = w.requestIdleCallback ? w.requestIdleCallback(() => setN(total), { timeout: 600 }) : window.setTimeout(() => setN(total), 200);
    return () => (w.cancelIdleCallback ? w.cancelIdleCallback(id) : window.clearTimeout(id));
  }, [n, total]);
  return Math.max(n, Math.min(total, initial));
}
