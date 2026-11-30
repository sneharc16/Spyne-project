"use client";
import { useMemo } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { useBaton, nowOf } from "./useBaton";
import { useNow } from "./derived";
import { buyList, serviceOpportunities, type DemandCluster } from "@/lib/sourcing";
import { mockSourcing } from "@/lib/adapters/sourcing";
import { mockStudio } from "@/lib/adapters/studio";
import { mockCrm } from "@/lib/adapters/crm";
import { addDays } from "@/lib/time";
import { contactLabel, money } from "@/lib/format";

// Demand-side state and actions (Build 2).

export function useDemand() {
  const now = useNow();
  const units = useBaton((s) => s.units);
  const contacts = useBaton((s) => s.contacts);
  const rooftops = useBaton((s) => s.rooftops);
  return useMemo(() => {
    const clusters = buyList(units, contacts, rooftops, now);
    return { now, clusters, opportunities: serviceOpportunities(contacts, clusters, now) };
  }, [now, units, contacts, rooftops]);
}

const slug = (s: string) => s.toLowerCase().split("").filter((ch) => /[a-z0-9]/.test(ch)).join("");

export async function addToWatchlist(c: DemandCluster) {
  const s = useBaton.getState();
  const now = nowOf(s.clock);
  const rt = s.rooftops.find((r) => r.id === c.rooftopId)!;
  await mockSourcing.addToWatchlist({ clusterKey: c.key, label: `${c.label} · ${rt.city}`, yearMin: c.yearMin, maxMiles: c.maxMiles, bidCeiling: c.bidCeiling, buyers: c.askedGap });
  await mockCrm.createTask({
    id: `task-src-${slug(c.key)}-${now.getTime().toString(36)}`, leadId: "", kind: "acquisition",
    title: `Source a ${c.label} for ${rt.city}`,
    note: `${c.askedGap} buyers asked for it (${c.strongGap} with nothing else on the lot). Target ${c.yearMin}+, under ${c.maxMiles.toLocaleString("en-US")} mi, retail around ${money(c.budget.mid)}. Bid ceiling ${money(c.bidCeiling)} (estimate). When it lands, the nightly match pre-matches these buyers.`,
    createdAt: now.toISOString(), dueAt: addDays(now, 7).toISOString(), assignee: `Used-car manager · ${rt.city}`, done: false, source: "baton",
  });
}

/** Service-lane acquisition: a task for the service advisor. Nothing is drafted or sent (L2). */
export async function createServiceTask(contactId: string) {
  const s = useBaton.getState();
  const now = nowOf(s.clock);
  const clusters = buyList(s.units, s.contacts, s.rooftops, now);
  const o = serviceOpportunities(s.contacts, clusters, now).find((x) => x.contact.id === contactId);
  if (!o) return;
  const v = o.contact.ownedVehicle!;
  const rt = s.rooftops.find((r) => r.id === o.contact.rooftopId)!;
  const visit = formatInTimeZone(new Date(v.nextServiceAt!), rt.timezone, "EEE MMM d");
  await mockCrm.createTask({
    id: `task-svc-${contactId}-${now.getTime().toString(36)}`, leadId: contactId, kind: "acquisition",
    title: `At ${contactLabel(o.contact)}'s service visit (${visit}): ask about their ${v.year} ${v.make} ${v.model}`,
    note: `${o.cluster.askedGap} buyers in your CRM want a ${o.cluster.label}. In person only: this customer's consent covers service, so no sales message is sent (L2). Offer ceiling ${money(o.offerCeiling)} (estimate, ${o.mileageAdjustment >= 0 ? "+" : "−"}${money(Math.abs(o.mileageAdjustment))} for mileage).`,
    createdAt: now.toISOString(), dueAt: v.nextServiceAt!, assignee: `Service advisor · ${rt.city}`, done: false, source: "baton",
  });
  useBaton.getState().set((st) => ({ serviceTasked: [...new Set([...st.serviceTasked, contactId])] }));
}

export async function requestReshoot(vin: string) {
  await mockStudio.requestReshoot(vin);
}
