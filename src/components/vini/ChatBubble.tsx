import { Bot, Clock, ShieldAlert } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import type { Message } from "@/lib/types";
import { cn } from "@/lib/cn";

// ChatBubble (PRD §9): agent / shopper / system-block.
export function ChatBubble({ m, tz, onSelect, selected }: { m: Message; tz: string; onSelect?: () => void; selected?: boolean }) {
  const time = formatInTimeZone(new Date(m.createdAt), tz, "EEE h:mm a");
  if (m.direction === "system") {
    return (
      <div className={cn("anim-pop mx-auto flex max-w-[92%] items-start gap-2 rounded-card px-3 py-2 text-[12.5px] leading-5",
        m.tone === "block" ? "bg-danger-soft text-[#b42318]" : m.tone === "queue" ? "bg-warning-soft text-[#b54708]" : "bg-chip text-muted")} role="note">
        {m.tone === "queue"
          ? <Clock size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          : <span className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-pill", m.tone === "block" && "anim-shield")}><ShieldAlert size={14} aria-hidden="true" /></span>}
        <span>{m.text}</span>
      </div>
    );
  }
  const agent = m.direction === "outbound";
  return (
    <div className={cn("anim-fade-up flex", agent ? "justify-end" : "justify-start")}>
      <button
        type="button"
        onClick={onSelect}
        disabled={!agent || !onSelect}
        className={cn("max-w-[85%] rounded-[18px] px-3.5 py-2.5 text-left text-[14px] leading-5 disabled:cursor-default",
          agent ? "rounded-br-[6px] bg-brand text-white" : "rounded-bl-[6px] bg-surface text-ink border border-line",
          selected && "ring-2 ring-brand/40 ring-offset-2")}
      >
        {agent && <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-white/90"><Bot size={12} aria-hidden="true" /> Vini · {m.channel.toUpperCase()}</span>}
        <span className="whitespace-pre-wrap">{m.text}</span>
        <span className={cn("mt-1 block text-[11px]", agent ? "text-white/90" : "text-muted")}>
          {m.scheduledFor ? `Scheduled · ${formatInTimeZone(new Date(m.scheduledFor), tz, "EEE h:mm a")}` : time}
        </span>
      </button>
    </div>
  );
}
