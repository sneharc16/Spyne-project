"use client";
import type { CrmAdapter } from "./types";
import { useBaton } from "@/store/useBaton";

/** Writes into the mock CRM's own task list (VinSolutions / Tekion stand-in). */
export const mockCrm: CrmAdapter = {
  async createTask(t) {
    useBaton.getState().set((s) => ({ tasks: [t, ...s.tasks] }));
    useBaton.getState().toast("Task added to VinSolutions (mock)", "success");
  },
  async writeNote(leadId, note) {
    const s = useBaton.getState();
    s.set((st) => ({
      tasks: st.tasks.map((t) => (t.leadId === leadId && !t.done ? { ...t, note: `${t.note}\n${note}` } : t)),
    }));
  },
};
