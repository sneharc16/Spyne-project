import type { Metadata } from "next";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export const metadata: Metadata = { title: "Weekly Receipt" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="GM" title="Weekly Receipt" />
      <EmptyState title="Arrives in Phase 5" body="The shell, navigation and design tokens are in place. This screen is built in a later phase of the PRD §14 plan." />
    </>
  );
}
