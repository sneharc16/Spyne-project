import Link from "next/link";
import { ArrowRight, Car, Contact, Receipt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ready } from "@/components/common/Ready";
import { OverviewStats } from "@/components/reports/OverviewStats";
import { Tour } from "@/components/reports/Tour";
import { HeroCollage } from "@/components/reports/HeroCollage";

// PRD §11.1 Overview: hero band, seed-driven stats, role cards, tour, Spyne fit strip.
const ROLES = [
  { href: "/inventory", icon: Car, role: "Used-car manager", line: "One call per aging VIN: hold, cut or wholesale, with the math shown." },
  { href: "/crm", icon: Contact, role: "BDC rep", line: "A matched car, a reason and a safe draft, right inside your CRM." },
  { href: "/receipt", icon: Receipt, role: "GM", line: "A weekly receipt in your inbox instead of another dashboard." },
];

const FIT = [
  { name: "Studio AI", does: "media by VIN" },
  { name: "Baton", does: "decide + guard", self: true },
  { name: "Vini", does: "converse" },
  { name: "CRM", does: "task + note" },
];

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <section className="-mx-4 -mt-5 grid items-center gap-8 overflow-hidden bg-hero px-4 pb-10 pt-8 md:mx-0 md:mt-0 md:rounded-card-lg md:px-10 md:pb-12 md:pt-12 lg:grid-cols-[1.1fr_1fr]">
        <div>
        <Badge tone="brand" className="mb-4">Vini add-on · concept</Badge>
        <h1 className="max-w-[720px] text-ink-hero">Every aging car might already have a buyer in your CRM.</h1>
        <p className="mt-3 max-w-[560px] text-[15px] md:text-[17px] text-text">
          Baton finds them before you cut the price, and hands them to Vini with a message that&apos;s safe to send.
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/inventory" className={buttonVariants()}>
            Open Aged-Unit Review <ArrowRight size={16} aria-hidden="true" />
          </Link>
          {/* Not gated on hydration: popping in after load used to wrap this row and shift the hero (CLS). */}
          <Tour />
        </div>
        </div>
        <HeroCollage />
      </section>

      {/* Reserve the real height (stats + rail) so nothing jumps when it hydrates (CLS). */}
      <Ready fallback={<div className="flex flex-col gap-6"><div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-[106px] rounded-card md:h-[122px]" />)}</div><div className="skeleton h-[44px] w-64 rounded-pill" /><div className="skeleton h-[250px] rounded-card" /></div>}>
        <OverviewStats />
      </Ready>

      <section aria-labelledby="roles">
        <h2 id="roles" className="mb-3">Pick your seat</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {ROLES.map(({ href, icon: Icon, role, line }) => (
            <Link key={href} href={href} className="card group flex flex-col gap-3 p-4 md:p-5 transition-colors hover:border-brand">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-pill bg-brand-soft text-brand">
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="h3">{role}</span>
              <span className="text-muted text-[14px]">{line}</span>
              <span className="mt-auto inline-flex items-center gap-1 text-[14px] font-medium text-brand">
                Open <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="fit" className="card p-4 md:p-6">
        <p className="eyebrow mb-1">How it fits Spyne</p>
        <h2 id="fit" className="mb-4">Baton decides. Vini talks. Your CRM keeps the record.</h2>
        <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {FIT.map((f, i) => (
            <li key={f.name} className={`relative rounded-card p-3.5 ${f.self ? "bg-brand text-white" : "bg-brand-tint text-ink"}`}>
              <span className={`text-[12px] ${f.self ? "text-white/80" : "text-muted"}`}>Step {i + 1}</span>
              <div className="text-[16px] font-semibold">{f.name}</div>
              <div className={`text-[13px] ${f.self ? "text-white/85" : "text-text"}`}>{f.does}</div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
