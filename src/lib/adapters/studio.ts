"use client";
import type { StudioAdapter } from "./types";
import { useBaton } from "@/store/useBaton";

/** Studio AI media by VIN. L11: only media of this exact VIN is ever returned. */
export const mockStudio: StudioAdapter = {
  async getMedia(vin) {
    const u = useBaton.getState().units.find((x) => x.vin === vin);
    return (u?.media ?? []).filter((m) => m.vin === vin);
  },
};
