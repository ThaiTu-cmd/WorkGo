import { Suspense } from "react";
import JobsPage from "@/features/jobs/JobsPage";

// Danh sach viec: bo loc doc tu URL (useSearchParams) nen boc Suspense.
export default function Jobs() {
  return (
    <Suspense fallback={null}>
      <JobsPage />
    </Suspense>
  );
}
