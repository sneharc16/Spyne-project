"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, X } from "lucide-react";
import { PHOTOS, type CarPhoto as Photo } from "@/data/photos";
import type { BodyType } from "@/lib/types";
import { CarImage } from "./CarImage";
import { cn } from "@/lib/cn";

// Real photographs (Wikimedia Commons, open licenses) with a blurred placeholder while they load.
// They show the MODEL, not this exact car, so every photo says "Representative photo" (L11 honest media)
// and carries a tappable credit (author + license), as the licenses require.

export function photosFor(make: string, model: string): Photo[] {
  return PHOTOS[`${make}|${model}`] ?? [];
}

function Credit({ p, compact }: { p: Photo; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute bottom-0 left-0 z-10 max-w-full" onClick={(e) => e.stopPropagation()}>
      {open ? (
        <div className="anim-pop m-2 flex items-start gap-2 rounded-[12px] bg-black/75 px-2.5 py-2 text-[11px] leading-4 text-white backdrop-blur">
          <span>
            Representative photo of this model, not this exact car.<br />
            Photo: {p.author} ·{" "}
            <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="underline">{p.license}</a> · Wikimedia Commons
          </span>
          <button aria-label="Close photo credit" className="-m-1 p-1" onClick={() => setOpen(false)}><X size={14} /></button>
        </div>
      ) : (
        // Visually a small chip, but the button itself is a full 44px tap target.
        <button
          onClick={() => setOpen(true)}
          aria-label={`Photo credit: ${p.author}, ${p.license}`}
          className="group/credit inline-flex min-h-[44px] min-w-[44px] items-center p-2"
        >
          <span className="inline-flex min-h-[28px] items-center gap-1 rounded-pill bg-black/45 px-2 text-[10.5px] font-medium text-white backdrop-blur transition group-hover/credit:bg-black/60">
            <Camera size={12} aria-hidden="true" /> {compact ? "Photo" : "Representative photo"}
          </span>
        </button>
      )}
    </div>
  );
}

export function CarPhoto({
  make, model, body, colorHex, alt, index = 0, sizes = "(max-width: 768px) 100vw, 50vw", priority = false, className, credit = "full", label,
}: {
  make: string; model: string; body: BodyType; colorHex: string; alt: string; index?: number; sizes?: string; priority?: boolean;
  className?: string; credit?: "full" | "compact" | "none"; label?: string;
}) {
  const photos = photosFor(make, model);
  const p = photos[index] ?? photos[0];
  if (!p) return <CarImage body={body} colorHex={colorHex} alt={alt} label={label ?? "Studio AI preview"} className={className} />;
  return (
    <div className={cn("relative overflow-hidden bg-[#eeeaf6]", className)}>
      <Image src={p.src} alt={`${alt} (representative photo)`} fill sizes={sizes} priority={priority} placeholder="blur" blurDataURL={p.blur}
        className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
      {label === "Placeholder image" && (
        <span className="absolute right-2 top-2 z-10 rounded-pill bg-warning-soft px-2 py-0.5 text-[10.5px] font-medium text-[#b54708]">In transit · placeholder</span>
      )}
      {credit !== "none" && <Credit p={p} compact={credit === "compact"} />}
    </div>
  );
}

/** Swipeable gallery: scroll-snap on touch, arrows on desktop, dots everywhere. */
export function CarGallery({ make, model, body, colorHex, alt, label, className }: {
  make: string; model: string; body: BodyType; colorHex: string; alt: string; label?: string; className?: string;
}) {
  const photos = photosFor(make, model);
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  if (photos.length === 0) return <CarImage body={body} colorHex={colorHex} alt={alt} label={label} className={cn("aspect-[16/10] w-full", className)} />;
  const go = (n: number) => {
    const el = ref.current;
    if (!el) return;
    const next = Math.max(0, Math.min(photos.length - 1, n));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className={cn("group relative overflow-hidden", className)}>
      <div ref={ref} className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} aria-label="Photos" role="region">
        {photos.map((p, n) => (
          <div key={p.src} className="relative aspect-[16/10] w-full shrink-0 snap-center">
            <Image src={p.src} alt={`${alt}, photo ${n + 1} of ${photos.length} (representative)`} fill priority={n === 0} placeholder="blur" blurDataURL={p.blur}
              sizes="(max-width: 1024px) 100vw, 760px" className="object-cover" />
            <Credit p={p} />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <button aria-label="Previous photo" onClick={() => go(i - 1)} disabled={i === 0}
            className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-pill bg-white/90 text-ink shadow-card transition hover:bg-white disabled:opacity-0 md:inline-flex"><ChevronLeft size={20} /></button>
          <button aria-label="Next photo" onClick={() => go(i + 1)} disabled={i === photos.length - 1}
            className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-pill bg-white/90 text-ink shadow-card transition hover:bg-white disabled:opacity-0 md:inline-flex"><ChevronRight size={20} /></button>
          <div className="absolute bottom-3 right-3 flex gap-1.5" aria-hidden="true">
            {photos.map((p, n) => <span key={p.src} className={cn("h-1.5 rounded-pill bg-white transition-all duration-300", n === i ? "w-5 opacity-100" : "w-1.5 opacity-60")} />)}
          </div>
        </>
      )}
      {label === "Placeholder image" && (
        <span className="absolute right-3 top-3 rounded-pill bg-warning-soft px-2.5 py-1 text-[12px] font-medium text-[#b54708]">In transit · placeholder photo</span>
      )}
    </div>
  );
}
