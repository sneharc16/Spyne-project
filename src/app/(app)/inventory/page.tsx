import type { Metadata } from "next";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export const metadata: Metadata = { title: "Aged-Unit Review" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Used-car manager" title="Aged-Unit Review" />
      <EmptyState title="Arrives in Phase 3" body="The shell, navigation and design tokens are in place. This screen is built in a later phase of the PRD §14 plan." />
    </>
  );
}
