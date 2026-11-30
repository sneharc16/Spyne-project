import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { ReceiptView } from "@/components/reports/ReceiptView";

export const metadata: Metadata = { title: "Weekly Receipt" };

export default function Page() {
  return (
    <Ready>
      <ReceiptView />
    </Ready>
  );
}
