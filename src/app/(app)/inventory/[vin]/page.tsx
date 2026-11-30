import { Ready } from "@/components/common/Ready";
import { UnitDetailPage } from "@/components/inventory/UnitDetailPage";

export default function Page({ params }: { params: { vin: string } }) {
  return (
    <Ready>
      <UnitDetailPage vin={params.vin} />
    </Ready>
  );
}
