import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";

export default function Page({ params }: { params: { vin: string } }) {
  return (
    <>
      <PageHeader eyebrow="Unit detail" title={params.vin} />
      <EmptyState title="Arrives in Phase 3" body="Unit detail with recommendation, math and matched buyers." />
    </>
  );
}
