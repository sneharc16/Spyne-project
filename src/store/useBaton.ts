"use client";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { SEED } from "@/data/seed";
import type {
  Assumptions, AuditEntry, Contact, CrmTask, Engagement, Match, Message, Rooftop, SeedData, Thread, Unit,
} from "@/lib/types";
import { DEFAULT_ASSUMPTIONS, DEFAULT_POLICY } from "@/lib/policy";
import { match } from "@/lib/matchEngine";
import { DAY_MS } from "@/lib/time";

// App state (PRD §13.3): Zustand, hydrated from the seed, persisted to localStorage (wrapped in
// try/catch) so a reviewer's demo actions survive refresh. "Reset demo" restores the seed.

export type Clock = { mode: "real" } | { mode: "fixed"; at: string };

export interface DecisionRecord {
  vin: string;
  action: "hold" | "cut" | "wholesale" | "transfer";
  at: string;
  holdDays?: number;
  holdUntil?: string;
  amount?: number; // cut applied, or ladder cut deferred by a hold
  /** Simulated outcome for a hold (PRD §12.2 cutsAvoided): did the car sell inside the hold? */
  simulatedSale?: { soldOnDay: number; cutAvoided: number } | null;
  /** Cuts: list price before and after (for price-drop alerts). */
  fromPrice?: number;
  toPrice?: number;
  alertsSentAt?: string;
  /** Transfers: destination store and arrival. */
  toRooftopId?: string;
  fromRooftopId?: string;
  eta?: string;
}

export interface Toast {
  id: string;
  text: string;
  tone?: "default" | "success" | "danger";
}

export interface MatchRun {
  at: string;
  matches: Match[];
}

interface Data {
  version: number;
  rooftops: Rooftop[];
  units: Unit[];
  contacts: Contact[];
  engagements: Engagement[];
  threads: Thread[];
  audit: AuditEntry[];
  tasks: CrmTask[];
  decisions: DecisionRecord[];
  notAFit: { contactId: string; vin: string; at: string }[];
  suppressedPeople: string[]; // L3 group-wide suppression list (person keys)
  watchlist: string[]; // buy-list cluster keys on the auction watchlist (Build 2)
  serviceTasked: string[]; // contact ids with a service-lane acquisition task (Build 2)
  matchRun: MatchRun;
  clock: Clock;
  assumptions: Assumptions;
  feedVersionAt: string;
}

export interface BatonState extends Data {
  hydrated: boolean;
  toasts: Toast[];
  settingsOpen: boolean;
  openSettings: (open: boolean) => void;
  set: (fn: (s: BatonState) => Partial<Data>) => void;
  setClock: (c: Clock) => void;
  setAssumptions: (a: Partial<Assumptions>) => void;
  runNightlyMatch: () => void;
  resetDemo: () => void;
  toast: (text: string, tone?: Toast["tone"]) => void;
  dismissToast: (id: string) => void;
}

// Bump when the seed shape changes: older saved demos reset to the new seed instead of breaking.
const STATE_VERSION = 3;

// ---------- Seed rebasing ----------

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Shift every timestamp by whole days so the seed's "today" is the real today (keeps ages stable). */
export function rebaseSeed(seed: SeedData, realNow: Date): SeedData {
  const shiftDays = Math.floor((realNow.getTime() - Date.parse(seed.anchor)) / DAY_MS);
  const shift = shiftDays * DAY_MS;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return ISO_RE.test(v) ? new Date(Date.parse(v) + shift).toISOString() : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(seed) as SeedData;
}

/** The nightly match runs at 2:00 AM in the first rooftop's timezone. */
export function lastNightlyRun(now: Date, tz: string): Date {
  const today = formatInTimeZone(now, tz, "yyyy-MM-dd");
  const run = fromZonedTime(`${today}T02:00:00`, tz);
  return run.getTime() <= now.getTime() ? run : new Date(run.getTime() - DAY_MS);
}

function computeRun(units: Unit[], contacts: Contact[], rooftops: Rooftop[], now: Date): MatchRun {
  const at = lastNightlyRun(now, rooftops[0]!.timezone);
  return { at: at.toISOString(), matches: match(units, contacts, at, DEFAULT_POLICY) };
}

function freshData(): Data {
  const now = new Date();
  const seed = rebaseSeed(SEED, now);
  return {
    version: STATE_VERSION,
    rooftops: seed.rooftops,
    units: seed.units,
    contacts: seed.contacts,
    engagements: seed.engagements,
    threads: seed.threads,
    audit: [...seed.audit].sort((a, b) => (a.at < b.at ? 1 : -1)),
    tasks: [],
    decisions: [],
    notAFit: [],
    suppressedPeople: [],
    watchlist: [],
    serviceTasked: [],
    matchRun: computeRun(seed.units, seed.contacts, seed.rooftops, now),
    clock: { mode: "real" },
    assumptions: DEFAULT_ASSUMPTIONS,
    feedVersionAt: new Date(now.getTime() - 37 * 60_000).toISOString(),
  };
}

const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* storage full or blocked: demo still works in memory */
    }
  },
  removeItem: (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

let toastSeq = 0;

export const useBaton = create<BatonState>()(
  persist(
    (set, get) => ({
      ...freshData(),
      hydrated: false,
      toasts: [],
      settingsOpen: false,
      openSettings: (settingsOpen) => set({ settingsOpen }),
      set: (fn) => set((s) => fn(s)),
      setClock: (clock) => set({ clock }),
      setAssumptions: (a) => set((s) => ({ assumptions: { ...s.assumptions, ...a } })),
      runNightlyMatch: () => {
        const s = get();
        set({ matchRun: computeRun(s.units, s.contacts, s.rooftops, nowOf(s.clock)) });
      },
      resetDemo: () => {
        set({ ...freshData() });
        get().toast("Demo reset to seed data", "success");
      },
      toast: (text, tone = "default") => {
        const id = `t${++toastSeq}`;
        set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
        setTimeout(() => get().dismissToast(id), 3800);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: "baton-demo-v1",
      version: STATE_VERSION,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => {
        const { hydrated: _h, toasts: _t, settingsOpen: _so, openSettings: _os, set: _s, setClock: _c, setAssumptions: _a, runNightlyMatch: _r, resetDemo: _d, toast: _to, dismissToast: _dt, ...data } = s;
        return data;
      },
      migrate: () => freshData(),
      onRehydrateStorage: () => (state) => {
        // localStorage is synchronous, so this can run while `useBaton` is still being created:
        // defer one microtask before touching the store.
        queueMicrotask(() => {
          if (state) {
            // A new day since the last visit: run the nightly match again (live statuses are re-checked at send).
            const now = nowOf(state.clock);
            if (Date.parse(state.matchRun.at) < lastNightlyRun(now, state.rooftops[0]!.timezone).getTime()) state.runNightlyMatch();
          }
          useBaton.setState({ hydrated: true });
        });
      },
    },
  ),
);

export function nowOf(clock: Clock): Date {
  return clock.mode === "fixed" ? new Date(clock.at) : new Date();
}

// ---------- Small helpers used by actions ----------

export const msgId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function appendMessage(threads: Thread[], threadId: string, m: Message, pricedVin?: string): Thread[] {
  return threads.map((t) =>
    t.id === threadId
      ? { ...t, messages: [...t.messages, m], pricedVins: pricedVin && !t.pricedVins.includes(pricedVin) ? [...t.pricedVins, pricedVin] : t.pricedVins }
      : t,
  );
}
