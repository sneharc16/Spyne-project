import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { ComplianceView } from "@/components/compliance/ComplianceView";

export const metadata: Metadata = { title: "Compliance log" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Compliance" title="Every send attempt, every check" sub={"Kept for two years from the send time (CA CARS Act). Prices shown come only from price tokens resolved against the live inventory feed."} />
      <Ready>
      <ComplianceView />
      </Ready>
    </>
  );
}
