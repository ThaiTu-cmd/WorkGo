import { Suspense } from "react";
import CatalogPage, { CatalogFallback } from "@/features/catalog/CatalogPage";

// Tim kiem / danh muc: bo loc doc tu URL (useSearchParams) nen boc Suspense.
export default function ServicesPage() {
  return (
    <Suspense fallback={<CatalogFallback />}>
      <CatalogPage />
    </Suspense>
  );
}
