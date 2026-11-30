"use client";
import { useState } from "react";
import Link from "next/link";
import { PlayCircle, ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useBaton } from "@/store/useBaton";
import { cn } from "@/lib/cn";

// "Take the 90-second tour" (PRD §11.1): five steps, pointing at the two demo moments.
export function Tour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const rav4 = useBaton((s) => s.units.find((u) => u.model === "RAV4" && u.rooftopId === "rt-dal")?.vin);
  const STEPS = [
    { title: "The Monday spreadsheet, replaced", body: "Every car past 30 days gets one call: hold, cut or wholesale, ranked by risk. Start with the 52-day RAV4.", href: "/inventory", cta: "Open Aged-Unit Review" },
    { title: "Hold instead of a $500 cut", body: "Two engaged buyers already exist. Open “Show the math”, then Hold 10 days and Launch outreach: every buyer goes through the Guard first.", href: rav4 ? `/inventory/${rav4}` : "/inventory", cta: "Open the RAV4" },
    { title: "Demo moment A: the car sells mid-chat", body: "In Maya's conversation, tap “Mark this car SOLD”, then “Is it still available?”. The Guard blocks the stale price and Vini pivots to the next match.", href: "/vini", cta: "Open Vini" },
    { title: "Demo moment B: a payment question", body: "Switch to Jordan and tap “Shopper asks about monthly payment”. The AI draft quoting $/mo is blocked and an F&I task lands in the CRM.", href: "/vini", cta: "Open Vini" },
    { title: "No new dashboard", body: "In the CRM, the BDC rep accepts a match and the task lands in the CRM's own list. Then check the compliance log: every attempt is there.", href: "/crm", cta: "Open the CRM" },
  ];
  const s = STEPS[step]!;
  return (
    <>
      <Button variant="secondary" onClick={() => { setStep(0); setOpen(true); }}>
        <PlayCircle size={17} aria-hidden="true" /> Take the 90-second tour
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Tour · ${step + 1} of ${STEPS.length}`}>
        <div className="flex gap-1.5 pb-4" aria-hidden="true">
          {STEPS.map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-pill", i <= step ? "bg-brand" : "bg-chip")} />)}
        </div>
        <h3 className="mb-2">{s.title}</h3>
        <p className="mb-5 text-[15px] text-text">{s.body}</p>
        <Link href={s.href} onClick={() => setOpen(false)} className={cn(buttonVariants(), "w-full")}>
          {s.cta} <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <div className="mt-3 flex justify-between">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep((x) => x - 1)}>Back</Button>
          {step < STEPS.length - 1
            ? <Button variant="outline" onClick={() => setStep((x) => x + 1)}>Next</Button>
            : <Button variant="outline" onClick={() => setOpen(false)}>Done</Button>}
        </div>
      </Sheet>
    </>
  );
}
