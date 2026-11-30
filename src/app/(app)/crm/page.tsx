import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { CrmView } from "@/components/crm/CrmView";

export const metadata: Metadata = { title: "CRM lead" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="BDC rep" title="Baton lives inside your CRM" sub={"No new dashboard. The panel sits next to the lead you already have open; Accept writes into the CRM's own task list."} />
      <Ready>
      <CrmView />
      </Ready>
    </>
  );
}
