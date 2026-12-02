"use client";
import { ShieldCheck, Users } from "lucide-react";
import { CarPhoto } from "@/components/common/CarPhoto";

// Overview hero art: real photos of three demo cars with floating "live" cards that tell the story.
export function HeroCollage() {
  return (
    <div className="relative mx-auto h-[300px] w-full max-w-[460px] md:h-[360px]" aria-hidden="true">
      {/* Main photo paints immediately (LCP); only the small cards animate in. */}
      <div className="absolute left-0 top-4 h-[220px] w-[72%] overflow-hidden rounded-[24px] shadow-[0_20px_50px_-12px_rgba(70,0,242,0.35)] md:h-[260px]">
        <CarPhoto make="Toyota" model="RAV4" body="suv" colorHex="#5d6168" alt="" className="h-full w-full" sizes="340px" credit="compact" priority />
      </div>
      <div className="anim-fade-up absolute bottom-0 right-0 h-[150px] w-[52%] overflow-hidden rounded-[20px] border-4 border-white shadow-card md:h-[170px]" style={{ ["--i" as string]: 2 }}>
        <CarPhoto make="Honda" model="Accord" body="sedan" colorHex="#9b1c24" alt="" className="h-full w-full" sizes="240px" credit="compact" />
      </div>
      <div className="anim-fade-up absolute right-2 top-0 flex items-center gap-2 rounded-[16px] bg-white px-3 py-2 shadow-card" style={{ ["--i" as string]: 4 }}>
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-pill bg-brand-soft text-brand"><Users size={16} /></span>
        <span className="text-[12px] leading-4"><b className="block text-[13px] text-ink">2 engaged buyers</b><span className="text-muted">Hold 10 days, skip the $500 cut</span></span>
      </div>
      <div className="anim-fade-up absolute bottom-6 left-2 flex items-center gap-2 rounded-[16px] bg-white px-3 py-2 shadow-card md:bottom-10" style={{ ["--i" as string]: 6 }}>
        <span className="anim-shield inline-flex h-8 w-8 items-center justify-center rounded-pill bg-danger-soft text-[#b42318]"><ShieldCheck size={16} /></span>
        <span className="text-[12px] leading-4"><b className="block text-[13px] text-ink">Guard blocked “$389/mo”</b><span className="text-muted">Sent to F&amp;I instead</span></span>
      </div>
    </div>
  );
}
