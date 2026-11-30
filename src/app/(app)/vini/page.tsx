import type { Metadata } from "next";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export const metadata: Metadata = { title: "Vini simulator" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Live Guard" title="Vini simulator" />
      <EmptyState title="Arrives in Phase 4" body="The shell, navigation and design tokens are in place. This screen is built in a later phase of the PRD §14 plan." />
    </>
  );
}
