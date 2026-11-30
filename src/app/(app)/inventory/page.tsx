import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { InventoryView } from "@/components/inventory/InventoryView";

export const metadata: Metadata = { title: "Aged-Unit Review" };

export default function InventoryPage() {
  return (
    <Ready>
      <InventoryView />
    </Ready>
  );
}
