"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { PageHeader } from "@/components/common/PageHeader";
import { GuardChecklist, RULE_NAMES } from "@/components/common/GuardChecklist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBaton } from "@/store/useBaton";
import { contactLabel, money } from "@/lib/format";
import type { AuditEntry, RuleId } from "@/lib/types";
import { cn } from "@/lib/cn";

const RESULTS = ["all", "sent", "blocked", "queued", "rewritten"] as const;
type ResultFilter = (typeof RESULTS)[number];
const RESULT_TONE = { sent: "success", blocked: "danger", queued: "warning", rewritten: "info" } as const;
const TZ = "America/Chicago";

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(rows: AuditEntry[]) {
  const header = ["time", "contact", "rooftop", "vin", "channel", "result", "failed_rules", "price_shown", "price_source", "scheduled_for", "retain_until", "final_text"];
  const lines = rows.map((r) => [r.at, r.contactMasked, r.rooftopId, r.vin, r.channel, r.result, r.failedRules.join(" "), r.priceShown ?? "", r.priceSource ?? "", r.scheduledFor ?? "", r.retainUntil, r.finalText ?? ""].map(csvCell).join(","));
  const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `baton-guard-log-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Compliance (PRD §11.6): every send attempt, every check, price source, retention date; consent ledger.
export function ComplianceView() {
  const audit = useBaton((s) => s.audit);
  const contacts = useBaton((s) => s.contacts);
  const [tab, setTab] = useState<"log" | "ledger">("log");
  const [result, setResult] = useState<ResultFilter>("all");
  const [rule, setRule] = useState<RuleId | "all">("all");
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(
    () => audit.filter((a) => (result === "all" || a.result === result) && (rule === "all" || a.failedRules.includes(rule))),
    [audit, result, rule],
  );
  const failedRuleSet = useMemo(() => [...new Set(audit.flatMap((a) => a.failedRules))].sort(), [audit]);
  const counts = Object.fromEntries(RESULTS.map((r) => [r, r === "all" ? audit.length : audit.filter((a) => a.result === r).length]));

  return (
    <>
      <PageHeader
        eyebrow="Compliance"
        title="Every send attempt, every check"
        sub="Kept for two years from the send time (CA CARS Act). Prices shown come only from price tokens resolved against the live inventory feed."
        actions={tab === "log" ? <Button variant="outline" size="sm" onClick={() => exportCsv(rows)}><Download size={15} aria-hidden="true" /> Export CSV</Button> : undefined}
      />
      <div className="mb-4 inline-flex rounded-pill border border-line bg-surface p-1" role="tablist">
        {(["log", "ledger"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn("min-h-[40px] rounded-pill px-4 text-[13px] font-medium", tab === t ? "bg-brand text-white" : "text-text")}>
            {t === "log" ? "Guard audit log" : "Consent ledger"}
          </button>
        ))}
      </div>

      {tab === "log" ? (
        <>
          <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0" role="group" aria-label="Filter by result">
              {RESULTS.map((r) => (
                <button key={r} onClick={() => setResult(r)} aria-pressed={result === r}
                  className={cn("shrink-0 rounded-pill border px-3.5 min-h-[40px] text-[13px] font-medium capitalize", result === r ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>
                  {r} <span className="opacity-70 tabular-nums">{counts[r]}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[13px] text-muted">
              Failed rule
              <select value={rule} onChange={(e) => setRule(e.target.value as RuleId | "all")} className="h-10 rounded-pill border border-line bg-surface px-3 text-[13px] text-ink">
                <option value="all">Any</option>
                {failedRuleSet.map((r) => <option key={r} value={r}>{r} · {RULE_NAMES[r]}</option>)}
              </select>
            </label>
          </div>
          {rows.length === 0 ? <p className="card p-6 text-center text-muted">No entries match.</p> : (
            <ul className="card divide-y divide-line">
              {rows.map((a) => {
                const isOpen = open === a.id;
                return (
                  <li key={a.id}>
                    <button className="grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-1 p-3 text-left md:grid-cols-[150px_1.2fr_1fr_90px_110px_1fr_24px] md:items-center md:px-4" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen}>
                      <span className="text-[12px] tabular-nums text-muted md:text-[13px]">{formatInTimeZone(new Date(a.at), TZ, "MMM d, h:mm:ss a")}</span>
                      <span className="justify-self-end md:hidden"><Badge tone={RESULT_TONE[a.result]} className="capitalize">{a.result}</Badge></span>
                      <span className="col-span-2 text-[14px] font-medium text-ink md:col-span-1">{a.contactMasked}</span>
                      <span className="mono col-span-2 truncate text-[12px] text-muted md:col-span-1">{a.vin || "—"}</span>
                      <span className="hidden text-[13px] uppercase md:block">{a.channel}</span>
                      <span className="hidden md:block"><Badge tone={RESULT_TONE[a.result]} className="capitalize">{a.result}</Badge></span>
                      <span className="col-span-2 flex flex-wrap gap-1 md:col-span-1">
                        {a.failedRules.length ? a.failedRules.map((r) => <Badge key={r} tone={r === "L4" ? "warning" : "danger"}>{r}</Badge>) : <span className="text-[12px] text-muted">All checks passed</span>}
                      </span>
                      <ChevronDown size={16} className={cn("hidden transition-transform md:block", isOpen && "rotate-180")} aria-hidden="true" />
                    </button>
                    {isOpen && (
                      <div className="grid gap-4 border-t border-line bg-[#fcfbff] p-3 md:grid-cols-2 md:px-4">
                        <div className="text-[13px]">
                          <dl className="grid grid-cols-[120px_1fr] gap-y-1">
                            <dt className="text-muted">Price shown</dt><dd>{a.priceShown !== null ? `${money(a.priceShown)} (total)` : "—"}</dd>
                            <dt className="text-muted">Price source</dt><dd>{a.priceSource ?? "—"}</dd>
                            <dt className="text-muted">Scheduled for</dt><dd>{a.scheduledFor ? formatInTimeZone(new Date(a.scheduledFor), TZ, "MMM d, h:mm a") + " CT" : "—"}</dd>
                            <dt className="text-muted">Retain until</dt><dd>{formatInTimeZone(new Date(a.retainUntil), TZ, "MMM d, yyyy")}</dd>
                          </dl>
                          <p className="eyebrow mb-1 mt-3">Final text</p>
                          <p className="rounded-card border border-line bg-surface p-2.5 text-[13px]">{a.finalText ?? "Nothing was sent."}</p>
                        </div>
                        <GuardChecklist checks={a.checks} compact />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <ul className="card divide-y divide-line">
          {contacts.map((c) => (
            <li key={c.id} className="grid gap-1 p-3 text-[13px] md:grid-cols-[170px_150px_1fr_160px] md:gap-3 md:px-4">
              <div>
                <p className="font-medium text-ink">{contactLabel(c)}</p>
                <p className="text-[12px] text-muted">{c.phoneMasked}</p>
              </div>
              <div>
                <Badge tone={c.consent.type === "marketing_written" ? (c.consent.disclosureText ? "success" : "warning") : c.consent.type === "service_only" ? "info" : "neutral"}>
                  {c.consent.type === "marketing_written" ? (c.consent.disclosureText ? "Written marketing" : "Written, incomplete") : c.consent.type === "service_only" ? "Service only" : "None"}
                </Badge>
                <p className="mt-1 text-[12px] text-muted">{c.consent.source || "No source"}{c.consent.timestamp ? ` · ${formatInTimeZone(new Date(c.consent.timestamp), c.timezone, "MMM d, yyyy")}` : ""}</p>
              </div>
              <p className="line-clamp-2 text-[12px] text-text">{c.consent.disclosureText || <span className="text-muted">No disclosure text on file</span>}</p>
              <div>
                {c.suppression.status === "opted_out" ? (
                  <Badge tone="danger">Opted out{c.suppression.at ? ` · ${formatInTimeZone(new Date(c.suppression.at), c.timezone, "MMM d")}` : ""}</Badge>
                ) : c.suppression.salesSuppressed ? <Badge tone="neutral">No sales contact</Badge> : <Badge tone="success">Active</Badge>}
                {c.suppression.keyword && <p className="mt-1 text-[12px] text-muted">Keyword: {c.suppression.keyword}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
