import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { ComplianceView } from "@/components/compliance/ComplianceView";

export const metadata: Metadata = { title: "Compliance log" };

export default function Page() {
  return (
    <Ready>
      <ComplianceView />
    </Ready>
  );
}
