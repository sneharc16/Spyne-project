"use client";
import { useEffect } from "react";
import { useBaton } from "@/store/useBaton";
import { useNow } from "@/store/derived";
import { settleTransfers } from "@/store/actions";

/** Time-driven state changes (transfers arriving) when the clock moves, in real or demo time. */
export function ClockEffects() {
  const hydrated = useBaton((s) => s.hydrated);
  const now = useNow();
  useEffect(() => {
    if (hydrated) settleTransfers(now);
  }, [hydrated, now]);
  return null;
}
