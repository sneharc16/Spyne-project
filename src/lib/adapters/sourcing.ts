"use client";
import type { SourcingAdapter } from "./types";
import { useBaton } from "@/store/useBaton";

/** Auction watchlist stand-in (e.g. an auction platform's saved search). Writes into the demo store. */
export const mockSourcing: SourcingAdapter = {
  async addToWatchlist(item) {
    useBaton.getState().set((s) => ({ watchlist: [...new Set([...s.watchlist, item.clusterKey])] }));
    useBaton.getState().toast(
      `${item.label} added to the auction watchlist (mock): ${item.yearMin}+, under ${item.maxMiles.toLocaleString("en-US")} mi, bid ceiling $${item.bidCeiling.toLocaleString("en-US")}`,
      "success",
    );
  },
};
