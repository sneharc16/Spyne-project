"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeDollarSign, Ban, MoonStar, OctagonX, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { CarPhoto } from "@/components/common/CarPhoto";
import { StatusChip } from "@/components/common/Pills";
import { GuardChecklist } from "@/components/common/GuardChecklist";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { ChatBubble } from "./ChatBubble";
import { useBaton } from "@/store/useBaton";
import { useNow } from "@/store/derived";
import { jumpToEvening, markSold, shopperSays } from "@/store/conversation";
import { contactLabel, money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import { cn } from "@/lib/cn";

const QUICK = ["Is it still available?", "Can I see it Saturday?", "How many owners has it had?", "Can you do any better on price?", "I have a trade-in", "I already bought one, thanks"];

// Vini conversation simulator with the live Guard (PRD §11.5). Both demo moments live here.
export function ViniView() {
  const threads = useBaton((s) => s.threads);
  const contacts = useBaton((s) => s.contacts);
  const units = useBaton((s) => s.units);
  const rooftops = useBaton((s) => s.rooftops);
  const audit = useBaton((s) => s.audit);
  const clock = useBaton((s) => s.clock);
  const setClock = useBaton((s) => s.setClock);
  const now = useNow();
  const [threadId, setThreadId] = useState<string>(() => (threads.some((t) => t.id === "th-maya") ? "th-maya" : threads[0]?.id ?? ""));
  const [selectedMsg, setSelectedMsg] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [checksOpen, setChecksOpen] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  const thread = threads.find((t) => t.id === threadId) ?? threads[0];
  const contact = contacts.find((c) => c.id === thread?.contactId);
  const unit = units.find((u) => u.vin === thread?.vin);
  const rooftop = rooftops.find((r) => r.id === contact?.rooftopId);

  const lastOutbound = useMemo(() => [...(thread?.messages ?? [])].reverse().find((m) => m.direction === "outbound"), [thread]);
  const shownId = selectedMsg && thread?.messages.some((m) => m.guardCheckId === selectedMsg) ? selectedMsg : lastOutbound?.guardCheckId;
  const entry = audit.find((a) => a.id === shownId);
  // The newest Guard decision for this contact (may be a block with no message).
  const latest = audit.find((a) => a.contactId === contact?.id);
  const checkEntry = selectedMsg ? entry : latest && (!entry || latest.at >= entry.at) ? latest : entry;

  // Braces matter: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup.
  useEffect(() => {
    // Scroll only the chat pane to the newest message; never move the page itself.
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread?.id, thread?.messages.length]);
  useEffect(() => {
    setSelectedMsg(null);
  }, [threadId]);

  if (!thread || !contact || !unit || !rooftop) return <p className="card p-6">No conversations yet.</p>;
  const optedOut = contact.suppression.status === "opted_out";
  const salesOff = !!contact.suppression.salesSuppressed;
  const tz = contact.timezone;

  const say = async (t: string, opts?: { simulateUnsafeDraft?: boolean }) => {
    if (!t.trim() || busy) return;
    setBusy(true);
    setText("");
    setSelectedMsg(null);
    try {
      await shopperSays(thread.id, t.trim(), opts);
    } finally {
      setBusy(false);
    }
  };

  const checksPanel = checkEntry ? (
    <>
      <p className="mb-2 text-[12px] text-muted">
        {checkEntry.result === "sent" ? "Sent" : checkEntry.result === "queued" ? "Queued" : checkEntry.result === "rewritten" ? "Rewritten, then sent" : "Blocked"} ·{" "}
        {formatInTimeZone(new Date(checkEntry.at), tz, "EEE h:mm a")} shopper time
      </p>
      <GuardChecklist checks={checkEntry.checks} compact />
    </>
  ) : <p className="text-[13px] text-muted">No outbound message yet.</p>;

  const controls = (
    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-col lg:overflow-visible">
      <Button variant="outline" size="sm" className="shrink-0 justify-start lg:h-auto lg:whitespace-normal lg:py-2.5 lg:text-left" disabled={unit.status === "sold"} onClick={() => markSold(unit.vin)}>
        <OctagonX size={15} aria-hidden="true" /> Mark this car SOLD
      </Button>
      <Button variant="outline" size="sm" className="shrink-0 justify-start lg:h-auto lg:whitespace-normal lg:py-2.5 lg:text-left" disabled={busy || optedOut || salesOff}
        onClick={() => say("What would my monthly payment be on this one?", { simulateUnsafeDraft: true })}>
        <BadgeDollarSign size={15} aria-hidden="true" /> Shopper asks about monthly payment
      </Button>
      <Button variant="outline" size="sm" className="shrink-0 justify-start lg:h-auto lg:whitespace-normal lg:py-2.5 lg:text-left" disabled={busy || optedOut} onClick={() => say("STOP")}>
        <Ban size={15} aria-hidden="true" /> Shopper texts STOP
      </Button>
      <Button variant="outline" size="sm" className="shrink-0 justify-start lg:h-auto lg:whitespace-normal lg:py-2.5 lg:text-left" onClick={() => jumpToEvening(tz)}>
        <MoonStar size={15} aria-hidden="true" /> Jump clock to 9:30 PM shopper time
      </Button>
      {clock.mode === "fixed" && (
        <Button variant="ghost" size="sm" className="shrink-0 justify-start lg:h-auto lg:whitespace-normal lg:py-2.5 lg:text-left" onClick={() => setClock({ mode: "real" })}>
          <RotateCcw size={15} aria-hidden="true" /> Back to real time
        </Button>
      )}
    </div>
  );

  return (
    <>
      {/* Phones/iPad portrait: one column. iPad landscape: chat + Guard panel. 1280+: list + chat + panel. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[240px_minmax(0,1fr)_300px]">
        {/* Lead + car picker */}
        <aside className="card hidden p-2 xl:block" aria-label="Conversations">
          <p className="eyebrow px-2 pb-1 pt-2">Conversations</p>
          <ul className="flex flex-col gap-0.5">
            {threads.map((t) => {
              const c = contacts.find((x) => x.id === t.contactId);
              const u = units.find((x) => x.vin === t.vin);
              const last = [...t.messages].reverse().find((m) => m.direction !== "system");
              return (
                <li key={t.id}>
                  <button onClick={() => setThreadId(t.id)} aria-current={t.id === thread.id}
                    className={cn("w-full rounded-[14px] px-3 py-2.5 text-left", t.id === thread.id ? "bg-brand-soft" : "hover:bg-chip")}>
                    <span className="flex items-center justify-between text-[14px] font-medium text-ink">
                      {c ? contactLabel(c) : t.contactId}
                      {c?.suppression.status === "opted_out" && <span className="text-[11px] font-medium text-[#b42318]">Opted out</span>}
                    </span>
                    <span className="block truncate text-[12px] text-muted">{u ? ymm(u, false) : ""}</span>
                    <span className="block truncate text-[12px] text-text">{last?.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Chat */}
        <section className="card flex min-h-[560px] flex-col overflow-hidden" aria-label="Chat">
          <div className="border-b border-line p-3 xl:hidden">
            <label className="sr-only" htmlFor="thread-pick">Conversation</label>
            <select id="thread-pick" value={thread.id} onChange={(e) => setThreadId(e.target.value)} className="h-11 w-full rounded-pill border border-line bg-surface px-3 text-[14px] font-medium">
              {threads.map((t) => {
                const c = contacts.find((x) => x.id === t.contactId);
                const u = units.find((x) => x.vin === t.vin);
                return <option key={t.id} value={t.id}>{c ? contactLabel(c) : t.contactId} · {u ? ymm(u, false) : ""}</option>;
              })}
            </select>
          </div>
          <div className="flex items-center gap-3 border-b border-line p-3">
            <CarPhoto make={unit.make} model={unit.model} body={unit.body} colorHex={unit.colorHex} alt={ymm(unit)} className="h-12 w-[72px] shrink-0 rounded-[10px]" sizes="72px" credit="none" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-ink">{ymm(unit)}</p>
              <p className="truncate text-[12px] text-muted">{contactLabel(contact)} · {contact.phoneMasked} · {rooftop.city} · {money(totalPrice(unit, rooftop))} total</p>
            </div>
            <StatusChip status={unit.status} />
          </div>
          <div className="border-b border-line bg-brand-tint px-3 py-2 lg:hidden">{controls}</div>

          <div ref={chatRef} className="flex max-h-[min(70dvh,720px)] min-h-[320px] flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain bg-[#fbfaff] p-3 md:p-4" aria-live="polite">
            {thread.messages.map((m) => (
              <ChatBubble key={m.id} m={m} tz={tz} selected={!!m.guardCheckId && m.guardCheckId === shownId && !!selectedMsg}
                onSelect={m.guardCheckId ? () => { setSelectedMsg(m.guardCheckId!); if (window.innerWidth < 1024) setChecksOpen(true); } : undefined} />
            ))}
            {busy && (
              <div className="anim-fade-in flex items-end justify-end gap-2" role="status" aria-label="Vini is drafting; the Guard is checking">
                <span className="text-[11.5px] text-muted">Guard checking…</span>
                <span className="inline-flex items-center gap-1 rounded-[18px] rounded-br-[6px] bg-brand px-4 py-3">
                  <span className="typing-dot h-2 w-2 rounded-pill bg-white" /><span className="typing-dot h-2 w-2 rounded-pill bg-white" /><span className="typing-dot h-2 w-2 rounded-pill bg-white" />
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-line p-3">
            {optedOut ? (
              <p className="rounded-card bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-[#b42318]">
                Opted out at {formatInTimeZone(new Date(contact.suppression.at ?? now.toISOString()), tz, "h:mm a")}. No further marketing messages.
              </p>
            ) : salesOff ? (
              <p className="rounded-card bg-chip px-3 py-2.5 text-[13px] font-medium text-muted">This shopper asked not to get sales messages. Conversation closed.</p>
            ) : (
              <>
                <div className="-mx-3 mb-2 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]">
                  {QUICK.map((q) => (
                    <button key={q} disabled={busy} onClick={() => say(q)} className="shrink-0 rounded-pill border border-line bg-surface px-3 py-2 text-[12.5px] text-ink hover:bg-chip">{q}</button>
                  ))}
                </div>
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void say(text); }}>
                  <label htmlFor="composer" className="sr-only">Message as the shopper</label>
                  <input id="composer" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type as the shopper…" className="h-11 min-w-0 flex-1 rounded-pill border border-line bg-surface px-4 text-[14px]" autoComplete="off" />
                  <Button type="submit" size="icon" disabled={busy || !text.trim()} aria-label="Send"><Send size={18} /></Button>
                </form>
              </>
            )}
            <button className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-brand lg:hidden" onClick={() => setChecksOpen(true)}>
              <ShieldCheck size={16} aria-hidden="true" /> Guard checks for the last message
            </button>
          </div>
        </section>

        {/* Guard + demo controls */}
        <aside className="hidden flex-col gap-4 lg:flex">
          <section className="card p-4">
            <p className="eyebrow mb-2">Demo controls</p>
            {controls}
            <p className="mt-2 text-[12px] text-muted">Clock: {formatInTimeZone(now, tz, "EEE h:mm a")} shopper time{clock.mode === "fixed" ? " (fixed)" : ""}</p>
          </section>
          <section className="card p-4">
            <h2 className="mb-1 flex items-center gap-2 text-[15px]"><ShieldCheck size={17} className="text-brand" aria-hidden="true" /> Guard checks</h2>
            {checksPanel}
          </section>
        </aside>
      </div>

      <Sheet open={checksOpen} onClose={() => setChecksOpen(false)} title="Guard checks">{checksPanel}</Sheet>
    </>
  );
}
