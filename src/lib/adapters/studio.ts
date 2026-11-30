"use client";
import type { StudioAdapter } from "./types";
import { useBaton, nowOf } from "@/store/useBaton";

/** Studio AI media by VIN. L11: only media of this exact VIN is ever returned. */
export const mockStudio: StudioAdapter = {
  async getMedia(vin) {
    const u = useBaton.getState().units.find((x) => x.vin === vin);
    return (u?.media ?? []).filter((m) => m.vin === vin);
  },
  async requestReshoot(vin) {
    const now = nowOf(useBaton.getState().clock);
    const eta = new Date(now.getTime() + 86_400_000).toISOString();
    useBaton.getState().set((s) => ({ units: s.units.map((u) => (u.vin === vin ? { ...u, reshootRequestedAt: now.toISOString() } : u)) }));
    useBaton.getState().toast("Reshoot booked in Spyne Studio (mock): back within 24 hours", "success");
    return { jobId: `studio-${vin.slice(-6)}-${now.getTime().toString(36)}`, eta };
  },
};
