import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { OnboardView } from "@/components/onboard/OnboardView";

export const metadata: Metadata = { title: "Your data" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Your data" title="Does this work on your store?" sub="Load a CRM export and an inventory history export. In seconds: how many customers you can legally text, and what Baton would have done with every price cut you made in the last 90 days." />
      <Ready>
        <OnboardView />
      </Ready>
    </>
  );
}
