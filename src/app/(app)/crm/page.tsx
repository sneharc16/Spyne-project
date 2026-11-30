import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { CrmView } from "@/components/crm/CrmView";

export const metadata: Metadata = { title: "CRM lead" };

export default function Page() {
  return (
    <Ready>
      <CrmView />
    </Ready>
  );
}
