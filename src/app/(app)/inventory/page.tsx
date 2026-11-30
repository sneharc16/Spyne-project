import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { InventoryView } from "@/components/inventory/InventoryView";

export const metadata: Metadata = { title: "Aged-Unit Review" };

export default function InventoryPage() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Aged-Unit Review" title="Who should buy these cars before you cut?" />
      <Ready>
      <InventoryView />
      </Ready>
    </>
  );
}
