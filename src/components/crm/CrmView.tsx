"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Sparkles, ThumbsDown, Send, ListPlus, CheckSquare, Square } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { CarImage } from "@/components/common/CarImage";
import { DaysBadge, StatusChip } from "@/components/common/Pills";
import { GuardChecklist } from "@/components/common/GuardChecklist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBaton } from "@/store/useBaton";
import { useNow } from "@/store/derived";
import { acceptMatch, featuredMatch, notAFit, previewOutreach, sendViaVini } from "@/store/conversation";
import { reasonChip } from "@/components/inventory/BuyerMatchRow";
import { daysInStock } from "@/lib/matchEngine";
import { explainTemplate } from "@/lib/explain";
import { contactLabel, money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import type { Contact, ReasonCode } from "@/lib/types";
import { cn } from "@/lib/cn";

// Five seeded leads (PRD §11.4), including one service-only (shows the block) and one opted-out.
const LEADS = ["c-rav4-3", "c-maya", "c-jordan", "c-rav4-7", "c-optout"];

function useExplanation(reasons: ReasonCode[], summary: string) {
  const [state, setState] = useState<{ text: string; source: "llm" | "template" }>({ text: explainTemplate(reasons), source: "template" });
  const key = reasons.join(",") + summary;
  useEffect(() => {
    let live = true;
    setState({ text: explainTemplate(reasons), source: "template" });
    fetch("/api/explain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reasons, unitSummary: summary }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { text: string; source: "llm" | "template" } | null) => { if (live && j) setState(j); })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function CrmView() {
  const contacts = useBaton((s) => s.contacts);
  const [idx, setIdx] = useState(0);
  const leads = LEADS.map((id) => contacts.find((c) => c.id === id)).filter((c): c is Contact => !!c);
  const lead = leads[idx % leads.length]!;
  const go = (d: number) => setIdx((i) => (i + d + leads.length) % leads.length);

  return (
    <>
      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow mb-1">BDC rep</p>
          <h1>Baton lives inside your CRM</h1>
          <p className="mt-2 max-w-[640px] text-muted">No new dashboard. The panel sits next to the lead you already have open; Accept writes into the CRM&apos;s own task list.</p>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Switch lead">
          <Button variant="outline" size="icon" onClick={() => go(-1)} aria-label="Previous lead"><ChevronLeft size={18} /></Button>
          <span className="min-w-[64px] text-center text-[13px] tabular-nums text-muted">Lead {idx % leads.length + 1} / {leads.length}</span>
          <Button variant="outline" size="icon" onClick={() => go(1)} aria-label="Next lead"><ChevronRight size={18} /></Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <MockCrm lead={lead} />
        <BatonPanel lead={lead} />
      </div>
    </>
  );
}

/** Deliberately plain, generic CRM chrome (grey, system font) so the Baton panel reads as an add-on. */
function MockCrm({ lead }: { lead: Contact }) {
  const tasks = useBaton((s) => s.tasks);
  const threads = useBaton((s) => s.threads);
  const set = useBaton((s) => s.set);
  const mine = tasks.filter((t) => t.leadId === lead.id);
  const activity = threads.filter((t) => t.contactId === lead.id).flatMap((t) => t.messages.filter((m) => m.direction !== "system")).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 6);
  return (
    <section className="overflow-hidden rounded-[6px] border border-[#cfd3da] bg-[#f3f4f6] font-[system-ui,Arial,sans-serif] text-[#2b2f36]" aria-label="Mock CRM lead screen">
      <div className="flex items-center justify-between bg-[#5b6472] px-3 py-1.5 text-[12px] text-white">
        <span>Your CRM (mock: VinSolutions / Tekion)</span>
        <span className="opacity-80">Leads › {lead.firstName}</span>
      </div>
      <div className="grid gap-3 p-3 md:grid-cols-2">
        <div className="rounded-[4px] border border-[#d6d9df] bg-white p-3">
          <p className="text-[18px] font-bold">{contactLabel(lead)}</p>
          <table className="mt-2 w-full text-[13px]">
            <tbody>
              {[
                ["Phone", lead.phoneMasked], ["Email", lead.emailMasked], ["Lead source", lead.consent.source || "Imported list"],
                ["Last viewed", lead.interest.lastVehicleViewed], ["Consent", lead.consent.type.replace("_", " ")],
                ["Status", lead.suppression.status === "opted_out" ? `Opted out (${lead.suppression.keyword ?? "STOP"})` : lead.suppression.salesSuppressed ? "No sales contact" : "Active"],
              ].map(([k, v]) => (
                <tr key={k} className="border-t border-[#eceef1]"><td className="py-1 pr-2 text-[#6b7280]">{k}</td><td className="py-1">{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-[4px] border border-[#d6d9df] bg-white p-3">
          <p className="text-[13px] font-bold">Activity</p>
          {activity.length === 0 ? <p className="mt-1 text-[13px] text-[#6b7280]">No activity logged.</p> : (
            <ul className="mt-1 space-y-1.5 text-[12.5px]">
              {activity.map((m) => (
                <li key={m.id} className="border-t border-[#eceef1] pt-1.5">
                  <span className="text-[#6b7280]">{formatInTimeZone(new Date(m.createdAt), lead.timezone, "MM/dd h:mm a")} · {m.direction === "inbound" ? "Inbound text" : "Outbound text"}</span>
                  <p className="line-clamp-2">{m.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-[4px] border border-[#d6d9df] bg-white p-3 md:col-span-2">
          <p className="text-[13px] font-bold">Tasks ({mine.length})</p>
          {mine.length === 0 ? <p className="mt-1 text-[13px] text-[#6b7280]">No open tasks.</p> : (
            <ul className="mt-1 text-[13px]">
              {mine.map((t) => (
                <li key={t.id} className="flex items-start gap-2 border-t border-[#eceef1] py-2">
                  <button aria-label={t.done ? "Mark not done" : "Mark done"} className="mt-0.5" onClick={() => set((s) => ({ tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) }))}>
                    {t.done ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  <div className={cn("min-w-0", t.done && "line-through opacity-60")}>
                    <p className="font-semibold">{t.title}</p>
                    <p className="whitespace-pre-wrap text-[12px] text-[#4b5563]">{t.note}</p>
                    <p className="text-[11px] text-[#6b7280]">Assigned: {t.assignee} · Due {formatInTimeZone(new Date(t.dueAt), lead.timezone, "MM/dd")} · via Baton</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function BatonPanel({ lead }: { lead: Contact }) {
  const units = useBaton((s) => s.units);
  const rooftops = useBaton((s) => s.rooftops);
  // Subscribe to the pieces featuredMatch/previewOutreach read, so the panel re-renders when they change.
  const notAFitList = useBaton((s) => s.notAFit);
  const threads = useBaton((s) => s.threads);
  const matchRun = useBaton((s) => s.matchRun);
  const engagements = useBaton((s) => s.engagements);
  const contacts = useBaton((s) => s.contacts);
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const m = useMemo(() => featuredMatch(lead.id), [lead.id, notAFitList, matchRun, engagements, contacts, units, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const unit = units.find((u) => u.vin === m?.vin);
  const rooftop = rooftops.find((r) => r.id === lead.rooftopId)!;
  const preview = useMemo(() => (m && unit ? previewOutreach(lead.id, unit.vin) : null), [m, unit, lead.id, threads, contacts, now]); // eslint-disable-line react-hooks/exhaustive-deps
  // Model names often contain digits (RAV4, F-150), so the model only ever sees make + body type.
  const summary = unit ? `${unit.make} ${unit.body === "suv" ? "SUV" : unit.body}`.replace(/[\d$]/g, "").trim() : "";
  const why = useExplanation(m?.reasons ?? [], summary);

  const shell = (children: React.ReactNode) => (
    <aside className="card overflow-hidden" aria-label="Baton panel">
      <div className="flex items-center gap-2 bg-hero px-4 py-3">
        <Sparkles size={16} className="text-brand" aria-hidden="true" />
        <span className="text-[14px] font-semibold text-ink">Baton</span>
        <span className="text-[12px] text-muted">matched car for this lead</span>
      </div>
      <div className="p-4">{children}</div>
    </aside>
  );

  if (lead.suppression.status === "opted_out") {
    return shell(
      <div className="rounded-card bg-danger-soft p-3 text-[14px] text-[#b42318]">
        <p className="font-semibold">Opted out{lead.suppression.at ? ` on ${formatInTimeZone(new Date(lead.suppression.at), lead.timezone, "MMM d")}` : ""} via &quot;{lead.suppression.keyword ?? "STOP"}&quot;.</p>
        <p className="mt-1">Suppressed for all marketing across every Lakeside Motors rooftop (L3). Baton will not suggest outreach.</p>
      </div>,
    );
  }
  if (!m || !unit) return shell(<p className="text-[14px] text-muted">No aging car fits this buyer&apos;s stated preferences right now.</p>);

  const blocked = preview && !preview.allowed;
  const failed = preview?.checks.find((c) => !c.pass && c.rule !== "L4");
  return shell(
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        <CarImage body={unit.body} colorHex={unit.colorHex} alt={ymm(unit)} className="h-[72px] w-[104px] shrink-0 rounded-[12px]" showLabel={false} />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-5 text-ink">{ymm(unit)}</p>
          <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{money(totalPrice(unit, rooftop))} <span className="text-[11px] font-normal text-muted">plus tax, title and registration</span></p>
          <div className="mt-1 flex flex-wrap gap-1.5"><DaysBadge days={daysInStock(unit, now)} /><StatusChip status={unit.status} /></div>
        </div>
      </div>

      <div>
        <p className="eyebrow mb-1.5">Why this buyer</p>
        <div className="flex flex-wrap gap-1.5">{m.reasons.map((r) => <Badge key={r}>{reasonChip(r, lead, now)}</Badge>)}</div>
        <p className="mt-2 text-[14px] text-ink">{why.text} <span className="text-[11px] text-muted">({why.source === "llm" ? "AI, digit-free" : "template"})</span></p>
      </div>

      <div>
        <p className="eyebrow mb-1.5">Guard-approved draft</p>
        {blocked ? (
          <div className="rounded-card bg-danger-soft p-3 text-[13px] text-[#b42318]">
            <p className="font-semibold">Blocked: no message can go to this buyer.</p>
            <p className="mt-0.5">{failed?.rule}: {failed?.detail}</p>
          </div>
        ) : (
          <div className="rounded-card border border-line bg-brand-tint p-3 text-[13.5px] leading-5 text-ink">
            {preview?.finalText}
            {preview?.scheduledFor && <p className="mt-1.5 text-[12px] font-medium text-[#b54708]">Quiet hours: would send {formatInTimeZone(preview.scheduledFor, lead.timezone, "EEE h:mm a")} shopper time</p>}
            {preview?.channel === "email" && <p className="mt-1.5 text-[12px] font-medium text-info">Email only: no complete written consent for texts</p>}
          </div>
        )}
        {preview && (
          <details className="group mt-2" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
            <summary className="flex min-h-[40px] cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-brand">
              Guard checks ({preview.checks.filter((c) => c.pass).length}/{preview.checks.length} passed) <ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <GuardChecklist checks={preview.checks} compact />
          </details>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Button disabled={busy || !!blocked} onClick={async () => { setBusy(true); await acceptMatch(lead.id, unit.vin, why.text); setBusy(false); }}>
          <ListPlus size={16} aria-hidden="true" /> Accept → add to my tasks
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={busy || !!blocked} onClick={async () => { setBusy(true); await sendViaVini(lead.id, unit.vin); setBusy(false); }}>
            <Send size={15} aria-hidden="true" /> Send via Vini
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => notAFit(lead.id, unit.vin)}>
            <ThumbsDown size={15} aria-hidden="true" /> Not a fit
          </Button>
        </div>
      </div>
    </div>,
  );
}
