"use client";

import { Suspense } from "react";
import AdminProvidersWorkspace from "@/components/admin/AdminProvidersWorkspace";

export default function AdminVerificationsPage() {
  return (
    <Suspense fallback={null}>
      <AdminProvidersWorkspace initialTab="verifications" />
    </Suspense>
  );
}
