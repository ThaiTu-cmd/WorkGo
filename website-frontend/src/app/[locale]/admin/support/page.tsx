import { Suspense } from "react";
import AdminSupportCenter from "@/components/admin/AdminSupportCenter";

export default function AdminSupportPage() {
  return (
    <Suspense fallback={null}>
      <AdminSupportCenter />
    </Suspense>
  );
}
