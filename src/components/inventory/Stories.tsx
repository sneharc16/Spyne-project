"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { X, Pause, Play } from "lucide-react";
import { photosFor, CarPhoto } from "@/components/common/CarPhoto";
import { RecommendationPill } from "@/components/common/Pills";
import { Button } from "@/components/ui/button";
import { money, ymm } from "@/lib/format";
import { totalPrice } from "@/lib/pricing";
import type { Rooftop } from "@/lib/types";
import type { UnitRow } from "@/store/derived";
import { actionLabel } from "./helpers";
import { cn } from "@/lib/cn";

// "Today" stories (Redesign): the Monday aged-inventory walk as Instagram-style stories. One story per
// car, grouped by what needs attention. Tap right/left to move, hold to pause, swipe down or Esc to close.

export interface StoryGroup {
  id: string;
  label: string;
  rows: UnitRow[];
}

const STORY_MS = 6000;
const seenKey = () => `baton-stories-seen-${new Date().toISOString().slice(0, 10)}`;
function readSeen(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(seenKey()) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function writeSeen(ids: string[]) {
  try {
    window.localStorage.setItem(seenKey(), JSON.stringify(ids));
  } catch {
    /* private mode: rings just stay "unseen" */
  }
}

export function StoriesBar({ groups, rooftopById, takenFor, onAct }: {
  groups: StoryGroup[]; rooftopById: Map<string, Rooftop>; takenFor: (vin: string) => string | null; onAct: (row: UnitRow) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => setSeen(readSeen()), []);
  const visible = groups.filter((g) => g.rows.length > 0);
  const markSeen = (id: string) => setSeen((s) => {
    const next = s.includes(id) ? s : [...s, id];
    writeSeen(next);
    return next;
  });
  if (visible.length === 0) return null;
  // One pass: each ring's cover is its first car whose model no earlier ring already shows.
  const used = new Set<string>();
  const covers = visible.map((g) => {
    const r = g.rows.find((x) => !used.has(`${x.unit.make}|${x.unit.model}`)) ?? g.rows[0]!;
    used.add(`${r.unit.make}|${r.unit.model}`);
    return r.unit;
  });
  return (
    <>
      <div className="no-scrollbar -mx-4 mb-5 flex gap-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="list" aria-label="Today's priorities">
        {visible.map((g, i) => {
          const cover = covers[i]!;
          const p = photosFor(cover.make, cover.model)[0];
          const isSeen = seen.includes(g.id);
          return (
            <button key={g.id} role="listitem" onClick={() => { setOpen(i); markSeen(g.id); }}
              className="press anim-fade-up flex w-[76px] shrink-0 flex-col items-center gap-1.5" style={{ ["--i" as string]: i }}
              aria-label={`${g.label}: ${g.rows.length} cars`}>
              <span className={cn("relative rounded-pill p-[3px]", isSeen ? "bg-line" : "bg-[conic-gradient(from_180deg,#4600F2,#8B5CF6,#EC6AB8,#F79009,#4600F2)]")}>
                <span className="block rounded-pill bg-surface p-[2px]">
                  <span className="relative block h-[62px] w-[62px] overflow-hidden rounded-pill bg-chip">
                    {p ? <Image src={p.src} alt="" fill sizes="64px" placeholder="blur" blurDataURL={p.blur} className="object-cover" /> : null}
                  </span>
                </span>
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-pill bg-brand px-1.5 text-[11px] font-bold leading-4 text-white ring-2 ring-surface tabular-nums">{g.rows.length}</span>
              </span>
              <span className="line-clamp-2 text-center text-[11.5px] font-medium leading-4 text-ink">{g.label}</span>
            </button>
          );
        })}
      </div>
      {open !== null && (
        <StoryViewer groups={visible} start={open} rooftopById={rooftopById} takenFor={takenFor} onAct={onAct}
          onClose={() => setOpen(null)} onGroup={(i) => markSeen(visible[i]!.id)} />
      )}
    </>
  );
}

function StoryViewer({ groups, start, rooftopById, takenFor, onAct, onClose, onGroup }: {
  groups: StoryGroup[]; start: number; rooftopById: Map<string, Rooftop>; takenFor: (vin: string) => string | null;
  onAct: (row: UnitRow) => void; onClose: () => void; onGroup: (i: number) => void;
}) {
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const group = groups[g]!;
  const row = group.rows[i]!;
  const rt = rooftopById.get(row.unit.rooftopId)!;
  const taken = takenFor(row.unit.vin);

  const next = useCallback(() => {
    if (i < group.rows.length - 1) setI(i + 1);
    else if (g < groups.length - 1) { setG(g + 1); setI(0); onGroup(g + 1); }
    else onClose();
  }, [i, g, group.rows.length, groups.length, onClose, onGroup]);
  const prev = () => {
    if (i > 0) setI(i - 1);
    else if (g > 0) { setG(g - 1); setI(groups[g - 1]!.rows.length - 1); }
  };

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(next, STORY_MS);
    return () => clearTimeout(t);
  }, [g, i, paused, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === " ") setPaused((p) => !p);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prevOverflow; };
  });

  // Portal to <body> so the full-screen viewer isn't trapped by the page's entrance animation.
  return createPortal(
    <div className="anim-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-black/90" role="dialog" aria-modal="true" aria-label={`${group.label} stories`}>
      <div
        className="relative h-[100dvh] w-full max-w-[460px] overflow-hidden bg-black md:h-[min(92dvh,820px)] md:rounded-[28px]"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, opacity: dragY ? Math.max(0.4, 1 - dragY / 400) : undefined }}
        onTouchStart={(e) => { touchY.current = e.touches[0]!.clientY; setPaused(true); }}
        onTouchMove={(e) => { if (touchY.current !== null) setDragY(Math.max(0, e.touches[0]!.clientY - touchY.current)); }}
        onTouchEnd={() => { if (dragY > 120) onClose(); setDragY(0); touchY.current = null; setPaused(false); }}
      >
        <CarPhoto key={row.unit.vin} make={row.unit.make} model={row.unit.model} body={row.unit.body} colorHex={row.unit.colorHex}
          alt={ymm(row.unit)} label={row.unit.media[0]?.label} className="anim-fade-in absolute inset-0" sizes="460px" credit="none" priority />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/85" />

        {/* progress */}
        <div className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex gap-1" aria-hidden="true">
          {group.rows.map((r, n) => (
            <span key={r.unit.vin} className="h-[3px] flex-1 overflow-hidden rounded-pill bg-white/30">
              <span className="block h-full origin-left rounded-pill bg-white"
                style={n < i ? { transform: "scaleX(1)" } : n === i ? { animation: `story-progress ${STORY_MS}ms linear both`, animationPlayState: paused ? "paused" : "running" } : { transform: "scaleX(0)" }} />
            </span>
          ))}
        </div>
        <div className="absolute inset-x-3 top-[calc(max(12px,env(safe-area-inset-top))+14px)] flex items-center justify-between text-white">
          <p className="text-[13px] font-semibold drop-shadow">{group.label} <span className="font-normal opacity-80">· {i + 1} of {group.rows.length}</span></p>
          <div className="flex items-center gap-1">
            <button aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused((p) => !p)} className="inline-flex h-11 w-11 items-center justify-center rounded-pill hover:bg-white/15">
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            <button aria-label="Close stories" onClick={onClose} className="inline-flex h-11 w-11 items-center justify-center rounded-pill hover:bg-white/15"><X size={22} /></button>
          </div>
        </div>

        {/* tap zones */}
        <button aria-label="Previous" className="absolute bottom-[45%] left-0 top-20 w-1/3" onClick={prev}
          onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} />
        <button aria-label="Next" className="absolute bottom-[45%] right-0 top-20 w-2/3" onClick={next}
          onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} />

        {/* car */}
        <div key={`${g}-${i}`} className="anim-fade-up absolute inset-x-0 bottom-0 p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-white">
          <div className="mb-2 flex items-center gap-2">
            <RecommendationPill action={row.decision.action} />
            <span className="rounded-pill bg-white/20 px-2.5 py-1 text-[12px] font-semibold backdrop-blur">Day {row.days}</span>
            <span className="rounded-pill bg-white/20 px-2.5 py-1 text-[12px] font-semibold backdrop-blur">{row.matched} matched · {row.engaged} engaged</span>
          </div>
          <h2 className="text-[24px] font-semibold leading-7 tracking-tight text-white">{ymm(row.unit, false)}</h2>
          <p className="text-[14px] opacity-85">{row.unit.trim} · {rt.city} · <b>{money(totalPrice(row.unit, rt))}</b> total</p>
          <p className="mt-3 text-[15px] leading-6">{row.decision.reasonLine}</p>
          <div className="mt-4 flex gap-2">
            {taken ? (
              <span className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-btn bg-white/15 text-[14px] font-semibold backdrop-blur">✓ {taken}</span>
            ) : row.decision.action !== "watch" ? (
              <Button className="press min-h-[48px] flex-1 bg-white text-ink hover:bg-white/90" onClick={() => { onAct(row); setPaused(true); }}>{actionLabel(row.decision)}</Button>
            ) : null}
            <Link href={`/inventory/${row.unit.vin}`} onClick={onClose}
              className="press inline-flex min-h-[48px] flex-1 items-center justify-center rounded-btn border border-white/40 text-[14px] font-semibold backdrop-blur hover:bg-white/10">
              Open details
            </Link>
          </div>
          <p className="mt-2 text-center text-[11px] opacity-60">Representative photo of this model</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
