import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { PageHeader } from "@/components/common/PageHeader";
import { ViniView } from "@/components/vini/ViniView";

export const metadata: Metadata = { title: "Vini simulator" };

export default function Page() {
  // Static heading renders on the server (fast LCP); the data-driven view hydrates below it.
  return (
    <>
      <PageHeader eyebrow="Vini simulator" title="Type as the shopper. Watch the Guard." sub={"Vini owns the conversation. Every agent reply is a template filled from real data, then checked by the Compliance Guard before it can leave."} />
      <Ready>
      <ViniView />
      </Ready>
    </>
  );
}
