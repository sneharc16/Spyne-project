import type { Metadata } from "next";
import { Ready } from "@/components/common/Ready";
import { ViniView } from "@/components/vini/ViniView";

export const metadata: Metadata = { title: "Vini simulator" };

export default function Page() {
  return (
    <Ready>
      <ViniView />
    </Ready>
  );
}
