import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { SourcingView } from "@/components/sourcing/SourcingView";

export const metadata: Metadata = { title: "Sourcing" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Sourcing" title="What your buyers want that you don't have" sub="The match engine, run in reverse: buyers in your CRM asking for cars none of your lots carry, and service customers who already own one." />
      <Ready>
        <SourcingView />
      </Ready>
    </>
  );
}
