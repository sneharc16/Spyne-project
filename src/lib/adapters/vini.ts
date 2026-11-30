"use client";
import type { ViniAdapter } from "./types";

/** Hands Vini a brief. In the prototype the thread is created by the store; this returns its id. */
export const mockVini: ViniAdapter = {
  async sendBrief(b) {
    return { threadId: `th-${b.contactId}-${b.vin.slice(-6)}` };
  },
};
