import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminPayouts, AdminReconciliation, FeePolicies } from "@/components/admin/AdminFinance";
import { AdminAudit, OrderMonitoring } from "@/components/admin/AdminMonitoring";
import AdminModeration from "@/components/admin/AdminModeration";
import AdminSanctions from "@/components/admin/AdminSanctions";
import AdminEscrow from "@/components/admin/AdminEscrow";
import AdminScoreReviews from "@/components/admin/AdminScoreReviews";
import AdminRewardReviews from "@/components/admin/AdminRewardReviews";
import AdminOrderSupport from "@/components/admin/AdminOrderSupport";
import AdminServices from "@/components/admin/AdminServices";

export default async function AdminSection({ params }: { params: Promise<{ locale: string; section: string }> }) {
  const { section } = await params;
  if (section === "fees") return <FeePolicies />;
  if (section === "monitoring") return <Suspense fallback={null}><OrderMonitoring /></Suspense>;
  if (section === "audit") return <AdminAudit />;
  if (section === "reconciliation") return <AdminReconciliation />;
  if (section === "payouts") return <Suspense fallback={null}><AdminPayouts /></Suspense>;
  if (["jobs", "reviews", "reports", "disputes"].includes(section)) return <Suspense fallback={null}><AdminModeration key={section} section={section as "jobs" | "reviews" | "reports" | "disputes"} /></Suspense>;
  if (section === "sanctions") return <AdminSanctions />;
  if (section === "escrow") return <Suspense fallback={null}><AdminEscrow /></Suspense>;
  if (section === "score-reviews") return <AdminScoreReviews />;
  if (section === "reward-reviews") return <AdminRewardReviews />;
  if (section === "order-support") return <Suspense fallback={null}><AdminOrderSupport /></Suspense>;
  if (section === "services") return <AdminServices />;
  notFound();
}
