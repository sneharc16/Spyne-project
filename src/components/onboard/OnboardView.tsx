"use client";
import { useEffect, useMemo, useState } from "react";
import { Download, FileUp, Lock, Printer, SlidersHorizontal } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatBlock } from "@/components/common/StatBlock";
import { useBaton } from "@/store/useBaton";
import { importContacts, importHistory, type HistoryUnit, type ImportError, type ImportedContact } from "@/lib/importers";
import { replay, type Verdict } from "@/lib/replay";
import { consentReport, type Bucket } from "@/lib/consentReport";
import { money, pct } from "@/lib/format";
import { DAY_MS } from "@/lib/time";
import { cn } from "@/lib/cn";

// "Your data" (Build 3, docs/extensions.md §3): day-1 consent report + 90-day replay, run in the browser.

type Source = "sample" | "upload" | "demo";
interface Loaded<T> { rows: T[]; errors: ImportError[]; total: number; source: Source; name: string }

const BUCKETS: { id: Bucket; label: string; color: string }[] = [
  { id: "textable", label: "Textable today", color: "bg-success" },
  { id: "email_only", label: "Email only", color: "bg-info" },
  { id: "service_only", label: "Service only", color: "bg-warning" },
  { id: "no_consent", label: "No consent", color: "bg-[#98a2b3]" },
  { id: "opted_out", label: "Opted out", color: "bg-danger" },
];

const VERDICTS: Record<Verdict, { label: string; tone: "success" | "brand" | "neutral" | "danger" | "info" | "warning" }> = {
  agreed: { label: "Agreed: cut", tone: "neutral" },
  avoidable_cut: { label: "Avoidable cut", tone: "success" },
  unclear: { label: "Unclear", tone: "info" },
  failed_hold: { label: "Hold would have failed", tone: "danger" },
  earlier_wholesale: { label: "Wholesale earlier", tone: "brand" },
  too_pessimistic: { label: "Too pessimistic", tone: "warning" },
  transfer_na: { label: "Transfer (n/a)", tone: "neutral" },
};

async function fetchText(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return r.text();
}

function ErrorList({ errors, total }: { errors: ImportError[]; total: number }) {
  if (!errors.length) return null;
  const rows = new Set(errors.map((e) => e.row)).size;
  return (
    <details className="mt-2 rounded-card bg-warning-soft p-2.5 text-[12.5px] text-[#b54708]">
      <summary className="cursor-pointer font-medium">{rows} of {total} rows skipped: see why</summary>
      <ul className="mt-1 list-disc pl-5">
        {errors.slice(0, 8).map((e, i) => <li key={i}>Row {e.row}{e.field ? `, ${e.field}` : ""}: {e.message}</li>)}
      </ul>
    </details>
  );
}

export function OnboardView() {
  const demoContacts = useBaton((s) => s.contacts);
  const assumptions = useBaton((s) => s.assumptions);
  const setAssumptions = useBaton((s) => s.setAssumptions);
  const toast = useBaton((s) => s.toast);
  const [tab, setTab] = useState<"consent" | "replay">("consent");
  const [contacts, setContacts] = useState<Loaded<ImportedContact> | null>(null);
  const [history, setHistory] = useState<Loaded<HistoryUnit> | null>(null);
  const [consentSource, setConsentSource] = useState<"file" | "demo">("file");
  const [apr, setApr] = useState(8.5);
  const [verdictFilter, setVerdictFilter] = useState<Verdict | "all">("all");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    // Sample files are fetched and parsed through the same importers an upload uses.
    Promise.all([fetchText("/samples/contacts.csv"), fetchText("/samples/inventory-history.csv")])
      .then(([c, h]) => {
        const ic = importContacts(c);
        const ih = importHistory(h);
        setContacts((cur) => cur ?? { rows: ic.contacts, errors: ic.errors, total: ic.total, source: "sample", name: "contacts.csv (sample)" });
        setHistory((cur) => cur ?? { rows: ih.units, errors: ih.errors, total: ih.total, source: "sample", name: "inventory-history.csv (sample)" });
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const onFile = async (kind: "contacts" | "history", f: File | undefined) => {
    if (!f) return;
    const text = await f.text(); // read locally; never uploaded or stored
    if (kind === "contacts") {
      const r = importContacts(text);
      setContacts({ rows: r.contacts, errors: r.errors, total: r.total, source: "upload", name: f.name });
      setConsentSource("file");
    } else {
      const r = importHistory(text);
      setHistory({ rows: r.units, errors: r.errors, total: r.total, source: "upload", name: f.name });
    }
  };

  // "As of" = the export's own latest date, so the 90-day window lines up with the data, not today's clock.
  const asOf = useMemo(() => {
    if (!history?.rows.length) return new Date();
    const latest = Math.max(...history.rows.flatMap((u) => [Date.parse(u.disposedAt ?? u.acquiredAt), ...u.priceEvents.map((e) => Date.parse(e.at))]));
    return new Date(latest + DAY_MS);
  }, [history]);

  const report = useMemo(() => {
    const rows = consentSource === "demo" ? demoContacts : contacts?.rows ?? [];
    return rows.length ? consentReport(rows, consentSource === "demo" ? new Date() : asOf) : null;
  }, [consentSource, demoContacts, contacts, asOf]);

  const result = useMemo(() => {
    if (!history?.rows.length || !contacts?.rows.length) return null;
    return replay({ history: history.rows, contacts: contacts.rows, rooftop: { floorplanAPR: apr / 100 }, today: asOf, assumptions });
  }, [history, contacts, apr, asOf, assumptions]);

  const sample = contacts?.source === "sample" || history?.source === "sample";

  return (
    <>
      <section className="card mb-5 p-4 md:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="max-w-[560px]">
            <p className="flex items-center gap-2 text-[14px] font-medium text-ink"><Lock size={16} className="text-brand" aria-hidden="true" /> Your files stay in this browser.</p>
            <p className="mt-1 text-[13px] text-muted">
              They are read on this device, never uploaded or saved. Phone numbers are cut to their last 4 digits (plus a one-way hash to spot duplicates) and emails are masked as soon as they are read.
            </p>
            {sample && (
              <p className="mt-2 rounded-card bg-warning-soft p-2.5 text-[12.5px] text-[#b54708]">
                <b>Showing synthetic sample data.</b> The sample history is simulated with assumed buyer behaviour, so the replay below shows how to read the result, not evidence that Baton works. Load your own exports for that.
              </p>
            )}
            {loadError && <p className="mt-2 text-[12.5px] text-[#b42318]">{loadError}</p>}
          </div>
          <div className="grid shrink-0 gap-2 sm:grid-cols-2 md:w-[420px]">
            {([["contacts", "CRM contacts export", contacts], ["history", "Inventory history export", history]] as const).map(([kind, label, data]) => (
              <div key={kind} className="rounded-card border border-line p-3">
                <p className="text-[13px] font-medium text-ink">{label}</p>
                <p className="truncate text-[12px] text-muted">{data ? `${data.name} · ${data.rows.length} rows` : "Loading sample…"}</p>
                <label className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-pill bg-brand-soft px-3 text-[13px] font-medium text-brand hover:bg-[#e8deff]">
                  <FileUp size={15} aria-hidden="true" /> Load CSV
                  <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(kind, e.target.files?.[0])} />
                </label>
                <a href={kind === "contacts" ? "/samples/contacts.csv" : "/samples/inventory-history.csv"} download className="ml-2 inline-flex min-h-[40px] items-center gap-1 text-[12px] font-medium text-brand">
                  <Download size={14} aria-hidden="true" /> Template
                </a>
                {data && <ErrorList errors={data.errors} total={data.total} />}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="inline-flex rounded-pill border border-line bg-surface p-1" role="tablist">
          {([["consent", "Day-1 consent report"], ["replay", "90-day replay"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cn("min-h-[40px] rounded-pill px-4 text-[13px] font-medium", tab === id ? "bg-brand text-white" : "text-text")}>{label}</button>
          ))}
        </div>
        {tab === "consent" && <Button variant="outline" size="sm" onClick={() => window.print()}><Printer size={15} aria-hidden="true" /> Print report</Button>}
      </div>

      {tab === "consent" ? (
        <ConsentTab report={report} source={consentSource} setSource={setConsentSource} hasFile={!!contacts} />
      ) : !result ? (
        <p className="card p-6 text-center text-muted">Load both exports to run the replay.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-[13px] text-muted">
            <span>{result.summary.events} price cuts in the {result.summary.windowDays} days to {formatInTimeZone(asOf, "America/Chicago", "MMM d, yyyy")}</span>
            <label className="flex items-center gap-1.5">Floorplan APR
              <input type="number" step={0.25} min={0} max={30} value={apr} onChange={(e) => setApr(Math.max(0, Number(e.target.value) || 0))} className="h-9 w-20 rounded-btn border border-line bg-surface px-2 text-right tabular-nums text-ink" aria-label="Floorplan APR percent" />%
            </label>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatBlock value={`${result.summary.agreed} / ${result.summary.events}`} label="Cuts Baton agreed with" />
            <StatBlock tone="brand" value={money(result.summary.avoidable.dollars)} label={`Avoidable cuts (${result.summary.avoidable.count})`} hint="buyer was already matched in your CRM" />
            <StatBlock value={money(result.summary.failedHolds.dollars)} label={`Holds that would have failed (${result.summary.failedHolds.count})`} hint="extra carry, cut still needed" />
            <StatBlock value={`${money(result.summary.conservativeNet)} to ${money(result.summary.optimisticNet)}`} label="Net, as a range" hint={`upper end counts ${result.summary.unclear.count} unclear cases`} />
          </div>

          <section className="card mb-4 p-4 md:p-5">
            <h2 className="h3 flex items-center gap-2"><SlidersHorizontal size={18} className="text-brand" aria-hidden="true" /> Is Baton&apos;s sale estimate right on your data?</h2>
            <p className="mt-1 text-[14px] text-text">
              After these cuts, Baton expected <b>{pct(result.calibration.meanPredicted)}</b> of the cars to sell within 14 days. <b>{pct(result.calibration.observedRate)}</b> did
              {" "}(n = {result.calibration.n}, Brier score {result.calibration.brier.toFixed(2)}; lower is better).
            </p>
            <div className="mt-3 overflow-hidden rounded-card border border-line">
              <table className="w-full text-[13px]">
                <thead className="bg-brand-tint text-[12px] text-muted"><tr><th className="px-3 py-2 text-left font-medium">Predicted</th><th className="px-3 py-2 text-right font-medium">Cars</th><th className="px-3 py-2 text-right font-medium">Avg predicted</th><th className="px-3 py-2 text-right font-medium">Actually sold</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {result.calibration.bins.filter((b) => b.n > 0).map((b) => (
                    <tr key={b.label}><td className="px-3 py-2">{b.label}</td><td className="px-3 py-2 text-right tabular-nums">{b.n}</td><td className="px-3 py-2 text-right tabular-nums">{pct(b.predicted)}</td><td className="px-3 py-2 text-right tabular-nums">{pct(b.observed)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-[13px] text-muted">Suggested base 14-day sale probability: <b className="text-ink">{pct(result.calibration.suggestedBase)}</b> (now {pct(assumptions.baseSaleProb)}; moves at most 10 points at a time). Applying changes every recommendation in the app; Settings → Restore defaults undoes it.</p>
              <Button size="sm" variant="secondary" disabled={Math.abs(result.calibration.suggestedBase - assumptions.baseSaleProb) < 0.005}
                onClick={() => { setAssumptions({ baseSaleProb: result.calibration.suggestedBase }); toast(`Base sale probability set to ${pct(result.calibration.suggestedBase)}. Every recommendation now uses it.`, "success"); }}>
                Apply to my estimates
              </Button>
            </div>
          </section>

          <section className="card p-4 md:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="h3">Every cut, replayed</h2>
              <select value={verdictFilter} onChange={(e) => setVerdictFilter(e.target.value as Verdict | "all")} className="h-10 rounded-pill border border-line bg-surface px-3 text-[13px]" aria-label="Filter by verdict">
                <option value="all">All verdicts</option>
                {(Object.keys(VERDICTS) as Verdict[]).filter((v) => result.events.some((e) => e.verdict === v)).map((v) => <option key={v} value={v}>{VERDICTS[v].label}</option>)}
              </select>
            </div>
            <ul className="divide-y divide-line">
              {result.events.filter((e) => verdictFilter === "all" || e.verdict === verdictFilter).map((e) => (
                <li key={`${e.vin}-${e.at}`} className="grid gap-1 py-3 text-[13.5px] md:grid-cols-[150px_1fr_170px] md:items-center md:gap-3">
                  <span className="text-muted">{formatInTimeZone(new Date(e.at), "America/Chicago", "MMM d")} · day {e.daysInStock}</span>
                  <span>
                    <b className="text-ink">{e.label}</b> · dealer cut {money(e.cut)} · Baton: {e.decision.action === "hold" ? `hold ${e.decision.holdDays} days` : e.decision.action} ({e.matched} matched)
                    <span className="block text-[12.5px] text-muted">{e.note}</span>
                  </span>
                  <span className="md:text-right"><Badge tone={VERDICTS[e.verdict].tone}>{VERDICTS[e.verdict].label}{e.value ? ` · ${money(e.value)}` : ""}</Badge></span>
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-line pt-3 text-[12px] text-muted">
              No look-ahead: each decision uses only the cars in stock and the contacts known on that day, with engaged buyers set to zero. The actual buyer is used only to score the outcome. These are case counts, not a causal lift estimate.
            </p>
          </section>
        </>
      )}
    </>
  );
}

function ConsentTab({ report, source, setSource, hasFile }: {
  report: ReturnType<typeof consentReport> | null; source: "file" | "demo"; setSource: (s: "file" | "demo") => void; hasFile: boolean;
}) {
  return (
    <>
      <div className="mb-3 inline-flex rounded-pill border border-line bg-surface p-1 print:hidden" role="group" aria-label="Contacts to report on">
        {([["file", "Loaded contacts file"], ["demo", "Demo CRM (all stores)"]] as const).map(([id, label]) => (
          <button key={id} aria-pressed={source === id} disabled={id === "file" && !hasFile} onClick={() => setSource(id)}
            className={cn("min-h-[36px] rounded-pill px-3.5 text-[12.5px] font-medium", source === id ? "bg-brand-soft text-brand" : "text-text")}>{label}</button>
        ))}
      </div>
      {!report ? <p className="card p-6 text-center text-muted">Loading…</p> : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 md:grid-cols-[260px_1fr]">
            <StatBlock tone="brand" value={pct(report.buckets.textable / report.total)} label="of your contacts can be texted today" hint={`${report.buckets.textable} of ${report.total.toLocaleString("en-US")}`} />
            <div className="card p-4">
              <div className="flex h-4 overflow-hidden rounded-pill" role="img" aria-label="Consent breakdown">
                {BUCKETS.map((b) => report.buckets[b.id] > 0 && <span key={b.id} className={b.color} style={{ width: `${(report.buckets[b.id] / report.total) * 100}%` }} />)}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-3">
                {BUCKETS.map((b) => (
                  <li key={b.id} className="flex items-center gap-2"><span className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", b.color)} aria-hidden="true" />{b.label} <b className="ml-auto tabular-nums text-ink">{report.buckets[b.id]}</b></li>
                ))}
              </ul>
            </div>
          </div>

          <section className="card p-4 md:p-5">
            <h2 className="h3">Why the rest can&apos;t be texted, and the fix</h2>
            <ul className="mt-2 divide-y divide-line">
              {report.gaps.map((g) => (
                <li key={`${g.reason}-${g.source}`} className="grid gap-1 py-3 text-[13.5px] md:grid-cols-[60px_1fr]">
                  <b className="text-[20px] tabular-nums text-ink">{g.count}</b>
                  <span><b className="text-ink">{g.reason}</b> <span className="text-muted">· source: {g.source}</span><span className="block text-text">{g.fix}</span></span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid gap-3 md:grid-cols-2">
            <section className="card p-4">
              <h2 className="h3">Data quality</h2>
              <ul className="mt-2 space-y-2 text-[13.5px]">
                <li><b className="tabular-nums">{report.quality.missingTimestamp}</b> consent records with no timestamp: consent you can&apos;t date can&apos;t be proven.</li>
                <li>{report.quality.duplicatePhones === null
                  ? <>Duplicate phones: <span className="text-muted">not available (this data has masked numbers only).</span></>
                  : <><b className="tabular-nums">{report.quality.duplicatePhones}</b> records share a phone number with another record: merge them so an opt-out applies to the person, not one record.</>}</li>
                <li><b className="tabular-nums">{report.quality.staleConsent}</b> textable records with consent older than 12 months: check them against the FCC Reassigned Numbers Database before texting.</li>
              </ul>
            </section>
            <section className="card p-4">
              <h2 className="h3">Can Baton match them?</h2>
              <ul className="mt-2 space-y-2 text-[13.5px]">
                <li><b className="tabular-nums">{pct(report.coverage.withPreferences / report.total)}</b> of contacts have usable stated preferences (body or make, plus a budget).</li>
                <li><b className="tabular-nums">{report.coverage.matchable}</b> matchable buyers today: textable, with preferences, not contacted in the last 14 days.</li>
              </ul>
              <p className="mt-2 text-[12px] text-muted">Match coverage is the first number to check with a new dealer: if it&apos;s low, everything else waits.</p>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
