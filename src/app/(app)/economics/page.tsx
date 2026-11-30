import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { EconomicsView } from "@/components/reports/EconomicsView";

export const metadata: Metadata = { title: "Unit economics" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Unit economics" title="Worth it for the dealer. Worth it for Spyne only as a Vini add-on." sub={"Conservative case by default. Every input is editable; the formulas are the ones in the PRD."} />
      <Ready>
      <EconomicsView />
      </Ready>
    </>
  );
}
