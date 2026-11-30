import type { Metadata } from "next";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export const metadata: Metadata = { title: "CRM lead" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="BDC rep" title="CRM lead" />
      <EmptyState title="Arrives in Phase 4" body="The shell, navigation and design tokens are in place. This screen is built in a later phase of the PRD §14 plan." />
    </>
  );
}
