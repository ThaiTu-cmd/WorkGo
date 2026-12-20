import { Suspense } from "react";
import { notFound } from "next/navigation";
import CheckoutPage from "@/features/checkout/CheckoutPage";

// /checkout (chua chon dich vu) va /checkout/[serviceId]?addons=...; add-on doc tu URL nen boc Suspense.
export default async function Checkout({ params }: { params: Promise<{ serviceId?: string[] }> }) {
  const { serviceId = [] } = await params;
  if (serviceId.length > 1) notFound();
  const id = serviceId[0] ? decodeURIComponent(serviceId[0]) : undefined;
  return (
    <Suspense>
      <CheckoutPage key={id ?? "none"} serviceId={id} />
    </Suspense>
  );
}
