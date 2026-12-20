"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Banknote,
  Briefcase,
  CheckCircle2,
  CircleDollarSign,
  FileCheck2,
  Flag,
  GitCompareArrows,
  LifeBuoy,
  Lock,
  MessageSquareWarning,
  PackageX,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldQuestion,
  Sparkles,
  UserCheck,
  Vault,
  type LucideIcon,
} from "lucide-react";
import { adminApi, useAuthToken } from "@/components/shell/backend";
import { adminHref } from "@/components/admin/adminNav";
import {
  buildActionQueues,
  buildFinancialKpis,
  buildServiceHealth,
  createInitialStatsState,
  getDashboardRoles,
  loadAllAdminStats,
  resolveGuideMode,
  type ActionQueueItem,
  type AllStatsState,
  type DashboardGuideMode,
  type FinancialKpiItem,
  type ServiceHealthItem,
  type StatsSource,
} from "@/components/admin/commandCenterModel";
import { Notice, PageHeader, KpiCard, cx, formatMoney } from "@/components/admin/ui";
import styles from "@/components/admin/admin.module.css";

const KPI_ICONS: Record<FinancialKpiItem["key"], LucideIcon> = {
  completedOrders: CheckCircle2,
  holdingEscrow: Vault,
  frozenEscrow: Lock,
  collectedPlatformFee: CircleDollarSign,
  outstandingFee: AlertTriangle,
};

const QUEUE_ICONS: Record<ActionQueueItem["key"], LucideIcon> = {
  needsReconciliationDecisions: AlertTriangle,
  openDisputes: Scale,
  underReviewDisputes: MessageSquareWarning,
  inputSupportCount: LifeBuoy,
  revisionSupportCount: FileCheck2,
  previewSupportCount: Sparkles,
  openOnsiteIncidents: ShieldAlert,
  pendingReports: Flag,
  pendingRewardReviews: Award,
  hiddenJobs: Briefcase,
  hiddenServices: PackageX,
  requestedPayoutCount: Banknote,
  unknownPayoutCount: AlertTriangle,
  reconciliationCaseCount: GitCompareArrows,
  escrowHoldings: Vault,
  pendingProviders: BadgeCheck,
  pendingVerifications: UserCheck,
  pendingSanctionAppeals: ShieldAlert,
  pendingScoreReviews: Award,
  openSecuritySupport: ShieldQuestion,
};

const TOP_STRIP_PRIORITY: ActionQueueItem["key"][] = [
  "openDisputes",
  "needsReconciliationDecisions",
  "requestedPayoutCount",
  "pendingProviders",
  "pendingVerifications",
  "inputSupportCount",
  "pendingReports",
  "openSecuritySupport",
];

const GUIDE_STEP_KEYS: Record<Exclude<DashboardGuideMode, "none">, { title: string; steps: string[] }> = {
  admin: {
    title: "guideAdminTitle",
    steps: ["guideAdminStep1", "guideAdminStep2", "guideAdminStep3"],
  },
  superAdmin: {
    title: "guideSuperAdminTitle",
    steps: ["guideSuperAdminStep1", "guideSuperAdminStep2", "guideSuperAdminStep3"],
  },
  dual: {
    title: "guideDualTitle",
    steps: ["guideDualStep1", "guideDualStep2", "guideDualStep3", "guideDualStep4"],
  },
};

function buildHref(locale: string, path: string, query?: string): string {
  const base = adminHref(locale, path);
  return query ? `${base}?${query}` : base;
}

function formatKpiValue(kpi: FinancialKpiItem, locale: string): string {
  if (kpi.status === "loading") return "…";
  if (kpi.status === "error" || kpi.value === null) return "—";
  return kpi.kind === "money" ? formatMoney(locale, kpi.value) : String(kpi.value);
}

function formatKpiHint(
  kpi: FinancialKpiItem,
  t: ReturnType<typeof useTranslations<"adminOperations">>,
): string {
  if (kpi.key === "completedOrders") {
    return t("kpiCompletedOrdersHint", {
      total: kpi.meta.totalOrders ?? 0,
      inProgress: kpi.meta.inProgressOrders ?? 0,
      delivered: kpi.meta.deliveredOrders ?? 0,
    });
  }
  if (kpi.key === "holdingEscrow") {
    return t("kpiHoldingEscrowHint", { count: kpi.meta.holdingEscrowCount ?? 0 });
  }
  if (kpi.key === "frozenEscrow") {
    return t("kpiFrozenEscrowHint", { count: kpi.meta.frozenEscrowCount ?? 0 });
  }
  if (kpi.key === "collectedPlatformFee") {
    return t("kpiCollectedPlatformFeeHint");
  }
  return t("kpiOutstandingFeeHint", {
    count: kpi.meta.outstandingFeeCount ?? 0,
    restricted: kpi.meta.financiallyRestrictedProviders ?? 0,
  });
}

function formatQueueHint(
  item: ActionQueueItem,
  locale: string,
  t: ReturnType<typeof useTranslations<"adminOperations">>,
): string {
  if (item.key === "pendingReports") {
    return t("queue_pendingReports_hint", { count: item.meta.reviewingReports ?? 0 });
  }
  if (item.key === "hiddenJobs") {
    return t("queue_hiddenJobs_hint", { count: item.meta.openJobs ?? 0 });
  }
  if (item.key === "hiddenServices") {
    return t("queue_hiddenServices_hint", {
      published: item.meta.publishedServices ?? 0,
      reviews: item.meta.hiddenReviews ?? 0,
    });
  }
  if (item.key === "requestedPayoutCount") {
    const amount = item.status === "ok" ? formatMoney(locale, item.meta.requestedPayoutAmount ?? 0) : "—";
    return t("queue_requestedPayoutCount_hint", { amount });
  }
  if (item.key === "escrowHoldings") {
    return t("queue_escrowHoldings_hint", { holding: item.meta.holdingEscrowCount ?? 0 });
  }
  return t(`queue_${item.key}_hint`);
}

function formatHealthMeta(
  item: ServiceHealthItem,
  t: ReturnType<typeof useTranslations<"adminOperations">>,
): string {
  if (item.status === "loading") return t("loading");
  if (item.status === "error") {
    return t("healthLocalError", { error: item.error || t("failedRequest") });
  }
  return t(`healthMetric_${item.service}`, {
    primary: item.primaryMetric ?? 0,
    secondary: item.secondaryMetric ?? 0,
  });
}

export default function AdminDashboardPage() {
  const t = useTranslations("adminOperations");
  const token = useAuthToken() as string | null;
  const params = useParams<{ locale: string }>();
  const locale = params?.locale ?? "vi";

  const [stats, setStats] = useState<AllStatsState>(createInitialStatsState);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await loadAllAdminStats((service: StatsSource) => adminApi.getStats(service));
      setStats(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    loadAllAdminStats((service: StatsSource) => adminApi.getStats(service)).then((next) => {
      if (alive) setStats(next);
    });
    return () => {
      alive = false;
    };
  }, [token]);

  const roles = useMemo(() => getDashboardRoles(token), [token]);
  const financialKpis = useMemo(() => buildFinancialKpis(stats, token), [stats, token]);
  const actionQueueGroups = useMemo(() => buildActionQueues(stats, token), [stats, token]);
  const serviceHealth = useMemo(() => buildServiceHealth(stats), [stats]);
  const guideMode = useMemo(() => resolveGuideMode(roles), [roles]);

  // Surface top 4 priority queues for the active role in a clean architectural hairline strip.
  const priorityStrip = useMemo(() => {
    const allItems = actionQueueGroups.flatMap((group) => group.items);
    const byKey = new Map(allItems.map((item) => [item.key, item]));
    const picked: ActionQueueItem[] = [];
    for (const key of TOP_STRIP_PRIORITY) {
      const found = byKey.get(key);
      if (found) picked.push(found);
      if (picked.length === 4) break;
    }
    return picked.length > 0 ? picked : allItems.slice(0, 4);
  }, [actionQueueGroups]);

  const failedServices = serviceHealth.filter((item) => item.status === "error");
  const healthyCount = serviceHealth.filter((item) => item.status === "ok").length;

  return (
    <>
      <PageHeader title={t("commandCenterTitle")} sub={t("commandCenterSub")}>
        <button
          type="button"
          className={styles.btn}
          onClick={fetchStats}
          disabled={refreshing}
        >
          <RefreshCw size={15} className={refreshing ? styles.spin : undefined} aria-hidden="true" />
          {t("reload")}
        </button>
      </PageHeader>

      {failedServices.length > 0 && (
        <Notice tone="error">
          {t("commandCenterPartialFailure", {
            services: failedServices.map((item) => t(`serviceName_${item.service}`)).join(", "),
          })}
        </Notice>
      )}

      {/* 1. Action required first: hairline summary strip + grouped queues */}
      <section className={styles.ccSection} aria-labelledby="cc-queues-heading">
        <div className={styles.ccSectionHeader}>
          <h2 id="cc-queues-heading" className={styles.ccSectionTitle}>
            {t("commandCenterQueuesTitle")}
          </h2>
        </div>

        {priorityStrip.length > 0 && (
          <div className={styles.metricsStrip} style={{ marginBottom: 22 }}>
            {priorityStrip.map((item) => (
              <Link
                key={`strip-${item.key}`}
                href={buildHref(locale, item.path, item.query)}
                className={styles.metricCell}
              >
                <span className={styles.metricCellLabel}>{t(`queue_${item.key}_label`)}</span>
                <strong className={styles.metricCellValue}>
                  {item.status === "loading" ? "…" : item.status === "error" || item.count === null ? "—" : item.count}
                </strong>
                <span className={styles.metricCellHint}>{formatQueueHint(item, locale, t)}</span>
              </Link>
            ))}
          </div>
        )}

        <div className={styles.ccQueueGroups}>
          {actionQueueGroups.map((group) => (
            <div key={group.key} className={cx(styles.card, styles.ccQueueGroup)}>
              <div className={styles.ccQueueGroupHeader}>
                <h3 className={styles.ccQueueGroupTitle}>{t(`queueGroup_${group.key}`)}</h3>
                {group.readOnly && (
                  <span className={cx(styles.badge, styles.badgeInfo)}>{t("commandCenterOversightBadge")}</span>
                )}
              </div>
              <div className={styles.ccQueueGrid}>
                {group.items.map((item) => (
                  <KpiCard
                    key={item.key}
                    label={t(`queue_${item.key}_label`)}
                    value={item.status === "loading" ? "…" : item.status === "error" || item.count === null ? "—" : item.count}
                    hint={formatQueueHint(item, locale, t)}
                    href={buildHref(locale, item.path, item.query)}
                    icon={QUEUE_ICONS[item.key]}
                    tone={item.tone}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Financial snapshot */}
      <section className={styles.ccSection} aria-labelledby="cc-financial-heading">
        <div className={styles.ccSectionHeader}>
          <h2 id="cc-financial-heading" className={styles.ccSectionTitle}>
            {t("commandCenterFinancialTitle")}
          </h2>
        </div>
        <div className={styles.ccKpiGrid}>
          {financialKpis.map((kpi) => (
            <KpiCard
              key={kpi.key}
              label={t(`kpi${kpi.key.charAt(0).toUpperCase()}${kpi.key.slice(1)}Label`)}
              value={formatKpiValue(kpi, locale)}
              hint={formatKpiHint(kpi, t)}
              href={buildHref(locale, kpi.path, kpi.query)}
              icon={KPI_ICONS[kpi.key]}
              tone={kpi.tone}
            />
          ))}
        </div>
      </section>

      {/* 3. Service health */}
      <section className={styles.ccSection} aria-labelledby="cc-health-heading">
        <div className={styles.ccSectionHeader}>
          <h2 id="cc-health-heading" className={styles.ccSectionTitle}>
            {t("commandCenterHealthTitle")}
          </h2>
          <span className={cx(styles.badge, failedServices.length > 0 ? styles.badgeWarning : styles.badgeSuccess)}>
            {t("commandCenterHealthSummary", { ok: healthyCount, total: serviceHealth.length })}
          </span>
        </div>
        <div className={styles.ccHealthGrid}>
          {serviceHealth.map((item) => {
            const isError = item.status === "error";
            const isOk = item.status === "ok";
            return (
              <div
                key={item.service}
                data-service={item.service}
                className={cx(styles.card, styles.ccHealthChip, isError && styles.ccHealthChipError)}
              >
                <div className={styles.ccHealthTop}>
                  <span className={styles.ccHealthName}>
                    <span
                      className={cx(
                        styles.ccHealthDot,
                        isOk && styles.ccHealthDotOk,
                        isError && styles.ccHealthDotError,
                        item.status === "loading" && styles.ccHealthDotLoading,
                      )}
                      aria-hidden="true"
                    />
                    {t(`serviceName_${item.service}`)}
                  </span>
                  <span
                    className={cx(
                      styles.badge,
                      isOk && styles.badgeSuccess,
                      isError && styles.badgeDanger,
                      item.status === "loading" && styles.badgeWarning,
                    )}
                  >
                    {t(`healthStatus_${item.status}`)}
                  </span>
                </div>
                <p className={isError ? styles.ccHealthErrorText : styles.ccHealthMeta}>
                  {formatHealthMeta(item, t)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {guideMode !== "none" && (
        <section className={cx(styles.card, styles.cardPad)} data-guide-mode={guideMode}>
          <h2 className={styles.dialogTitle}>{t(GUIDE_STEP_KEYS[guideMode].title)}</h2>
          <ol className={styles.ccGuideList}>
            {GUIDE_STEP_KEYS[guideMode].steps.map((stepKey) => (
              <li key={stepKey}>{t(stepKey)}</li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
