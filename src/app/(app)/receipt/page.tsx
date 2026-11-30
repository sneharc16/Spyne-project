import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { ReceiptView } from "@/components/reports/ReceiptView";

export const metadata: Metadata = { title: "Weekly Receipt" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the email preview hydrates below it.
  return (
    <div className="mx-auto max-w-[680px]">
      <PageHeader eyebrow="GM · Weekly Receipt" title="What the GM gets every Monday" sub="An email instead of a dashboard: leading indicators per store, and sold-unit lift only where it can be measured honestly." />
      <Ready>
        <ReceiptView />
      </Ready>
    </div>
  );
}
