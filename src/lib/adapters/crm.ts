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
    // Attach to the newest open task for this lead (tasks are stored newest first).
    const target = s.tasks.find((t) => t.leadId === leadId && !t.done);
    if (!target) return;
    s.set((st) => ({ tasks: st.tasks.map((t) => (t.id === target.id ? { ...t, note: `${t.note}\n\n${note}` } : t)) }));
  },
};
