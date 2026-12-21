import { notFound, redirect } from "next/navigation";
import { adminHref, isAdminSection } from "@/features/admin/adminPolicy";
import AdminUsers from "@/features/admin/users/AdminUsers";
import ProvidersView from "@/features/admin/identity/ProvidersView";
import ScoreReviewsView from "@/features/admin/identity/ScoreReviewsView";
import ReputationView from "@/features/admin/identity/ReputationView";
import CategoriesSkillsView from "@/features/admin/moderation/CategoriesSkillsView";
import ServicesModerationView from "@/features/admin/moderation/ServicesModerationView";
import JobsModerationView from "@/features/admin/moderation/JobsModerationView";
import ReviewsModerationView from "@/features/admin/moderation/ReviewsModerationView";
import ReportsView from "@/features/admin/moderation/ReportsView";
import OrderMonitoringView from "@/features/admin/orders/OrderMonitoringView";
import OrderSupportView from "@/features/admin/orders/OrderSupportView";
import SupportCenterView from "@/features/admin/support/SupportCenterView";
import EscrowView from "@/features/admin/finance/EscrowView";
import PayoutsView from "@/features/admin/finance/PayoutsView";
import ReconciliationView from "@/features/admin/finance/ReconciliationView";
import FeeAssessmentsView from "@/features/admin/finance/FeeAssessmentsView";
import FeePoliciesView from "@/features/admin/finance/FeePoliciesView";
import AuditLogView from "@/features/admin/audit/AuditLogView";

const LEGACY_REDIRECTS = {
  disputes: "order-support",
  sanctions: "reputation",
  appeals: "reputation",
} as const;

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ locale: string; section: string }>;
}) {
  const { locale, section } = await params;

  if (section in LEGACY_REDIRECTS) {
    redirect(adminHref(locale, LEGACY_REDIRECTS[section as keyof typeof LEGACY_REDIRECTS]));
  }

  if (!isAdminSection(section) || section === "home") notFound();

  switch (section) {
    case "users":
      return <AdminUsers />;
    case "providers":
      return <ProvidersView />;
    case "score-reviews":
      return <ScoreReviewsView />;
    case "reputation":
      return <ReputationView />;
    case "categories":
      return <CategoriesSkillsView />;
    case "services":
      return <ServicesModerationView />;
    case "jobs":
      return <JobsModerationView />;
    case "reviews":
      return <ReviewsModerationView />;
    case "reports":
      return <ReportsView />;
    case "monitoring":
      return <OrderMonitoringView />;
    case "order-support":
      return <OrderSupportView />;
    case "support":
      return <SupportCenterView />;
    case "broadcast":
      return <SupportCenterView initialTab="broadcast" />;
    case "escrow":
      return <EscrowView />;
    case "payouts":
      return <PayoutsView />;
    case "reconciliation":
      return <ReconciliationView />;
    case "fees":
      return <FeeAssessmentsView />;
    case "fee-policies":
      return <FeePoliciesView />;
    case "audit":
      return <AuditLogView />;
    default:
      notFound();
  }
}
