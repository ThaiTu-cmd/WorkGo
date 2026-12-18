import { canAccessAdminPath, canMutateAdminSection, getAdminRoles } from "./adminPolicy.js";

export const STATS_SOURCES = ["identity", "catalog", "job", "order", "payment", "trust"] as const;

export type StatsSource = (typeof STATS_SOURCES)[number];

export type ServiceHealthStatus = "loading" | "ok" | "error";

export type ServiceStatsEntry = {
  status: ServiceHealthStatus;
  data: Record<string, number>;
  error?: string;
};

export type AllStatsState = Record<StatsSource, ServiceStatsEntry>;

export type KpiTone = "default" | "warning" | "danger" | "success" | "info";

export type FinancialKpiItem = {
  key: "completedOrders" | "holdingEscrow" | "frozenEscrow" | "collectedPlatformFee" | "outstandingFee";
  kind: "count" | "money";
  value: number | null;
  status: ServiceHealthStatus;
  tone: KpiTone;
  path: string;
  query?: string;
  meta: Record<string, number>;
};

export type ActionQueueItem = {
  key:
    | "needsReconciliationDecisions"
    | "openDisputes"
    | "underReviewDisputes"
    | "inputSupportCount"
    | "revisionSupportCount"
    | "previewSupportCount"
    | "openOnsiteIncidents"
    | "pendingReports"
    | "pendingRewardReviews"
    | "hiddenJobs"
    | "hiddenServices"
    | "requestedPayoutCount"
    | "unknownPayoutCount"
    | "reconciliationCaseCount"
    | "escrowHoldings"
    | "pendingProviders"
    | "pendingVerifications"
    | "pendingSanctionAppeals"
    | "pendingScoreReviews"
    | "openSecuritySupport";
  source: StatsSource;
  path: string;
  query?: string;
  count: number | null;
  status: ServiceHealthStatus;
  tone: KpiTone;
  meta: Record<string, number>;
};

export type ActionQueueGroup = {
  key:
    | "disputesAndDecisions"
    | "orderSupportQueue"
    | "moderationAndTrust"
    | "financeOperations"
    | "identityAndGovernance";
  readOnly: boolean;
  items: ActionQueueItem[];
};

export type ServiceHealthItem = {
  service: StatsSource;
  status: ServiceHealthStatus;
  error?: string;
  primaryMetric: number | null;
  secondaryMetric: number | null;
};

export type DashboardGuideMode = "admin" | "superAdmin" | "dual" | "none";

export type StatsFetcher = (service: StatsSource) => Promise<{ result?: Record<string, unknown> }>;

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeStatsPayload(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const num = toFiniteNumber(value);
    if (num !== null) result[key] = num;
  }
  return result;
}

function readMetric(stats: AllStatsState, source: StatsSource, field: string): number | null {
  const entry = stats[source];
  if (!entry || entry.status !== "ok") return null;
  return entry.data[field] ?? 0;
}

function pickTone(count: number | null, activeTone: "warning" | "danger" | "info"): KpiTone {
  return count !== null && count > 0 ? activeTone : "default";
}

export function createInitialStatsState(): AllStatsState {
  return {
    identity: { status: "loading", data: {} },
    catalog: { status: "loading", data: {} },
    job: { status: "loading", data: {} },
    order: { status: "loading", data: {} },
    payment: { status: "loading", data: {} },
    trust: { status: "loading", data: {} },
  };
}

export async function loadAllAdminStats(fetchStats: StatsFetcher): Promise<AllStatsState> {
  const settled = await Promise.allSettled(STATS_SOURCES.map((service) => fetchStats(service)));
  const next = createInitialStatsState();
  settled.forEach((outcome, index) => {
    const service = STATS_SOURCES[index];
    if (outcome.status === "fulfilled") {
      next[service] = {
        status: "ok",
        data: normalizeStatsPayload(outcome.value?.result),
      };
    } else {
      const reason = outcome.reason;
      next[service] = {
        status: "error",
        data: {},
        error: reason instanceof Error ? reason.message : undefined,
      };
    }
  });
  return next;
}

export function buildFinancialKpis(stats: AllStatsState, token: string | null): FinancialKpiItem[] {
  const feeTarget = canAccessAdminPath(token, "fees") ? "fees" : "escrow";
  const orderEntry = stats.order;
  const paymentEntry = stats.payment;

  const completedOrders = readMetric(stats, "order", "completedOrders");
  const totalOrders = readMetric(stats, "order", "totalOrders") ?? 0;
  const inProgressOrders = readMetric(stats, "order", "inProgressOrders") ?? 0;
  const deliveredOrders = readMetric(stats, "order", "deliveredOrders") ?? 0;

  const holdingEscrowAmount = readMetric(stats, "payment", "holdingEscrowAmount");
  const holdingEscrowCount = readMetric(stats, "payment", "holdingEscrowCount") ?? 0;

  const frozenEscrowAmount = readMetric(stats, "payment", "frozenEscrowAmount");
  const frozenEscrowCount = readMetric(stats, "payment", "frozenEscrowCount") ?? 0;

  const collectedPlatformFeeAmount = readMetric(stats, "payment", "collectedPlatformFeeAmount");

  const outstandingFeeAmount = readMetric(stats, "payment", "outstandingFeeAmount");
  const outstandingFeeCount = readMetric(stats, "payment", "outstandingFeeCount") ?? 0;
  const financiallyRestrictedProviders = readMetric(stats, "payment", "financiallyRestrictedProviders") ?? 0;

  const allKpis: FinancialKpiItem[] = [
    {
      key: "completedOrders",
      kind: "count",
      value: completedOrders,
      status: orderEntry.status,
      tone: "info",
      path: "monitoring",
      meta: { totalOrders, inProgressOrders, deliveredOrders },
    },
    {
      key: "holdingEscrow",
      kind: "money",
      value: holdingEscrowAmount,
      status: paymentEntry.status,
      tone: holdingEscrowCount > 0 ? "info" : "default",
      path: "escrow",
      meta: { holdingEscrowCount },
    },
    {
      key: "frozenEscrow",
      kind: "money",
      value: frozenEscrowAmount,
      status: paymentEntry.status,
      tone: pickTone(frozenEscrowCount > 0 ? frozenEscrowCount : frozenEscrowAmount, "warning"),
      path: "escrow",
      query: "status=FROZEN",
      meta: { frozenEscrowCount },
    },
    {
      key: "collectedPlatformFee",
      kind: "money",
      value: collectedPlatformFeeAmount,
      status: paymentEntry.status,
      tone: collectedPlatformFeeAmount !== null && collectedPlatformFeeAmount > 0 ? "success" : "default",
      path: feeTarget,
      meta: {},
    },
    {
      key: "outstandingFee",
      kind: "money",
      value: outstandingFeeAmount,
      status: paymentEntry.status,
      tone:
        outstandingFeeCount > 0 || financiallyRestrictedProviders > 0 || (outstandingFeeAmount ?? 0) > 0
          ? "danger"
          : "default",
      path: feeTarget,
      meta: { outstandingFeeCount, financiallyRestrictedProviders },
    },
  ];

  return allKpis.filter((item) => canAccessAdminPath(token, item.path));
}

export function buildActionQueues(stats: AllStatsState, token: string | null): ActionQueueGroup[] {
  const mkItem = (
    key: ActionQueueItem["key"],
    source: StatsSource,
    field: string,
    path: string,
    activeTone: "warning" | "danger" | "info",
    options?: { query?: string; meta?: Record<string, number> },
  ): ActionQueueItem => {
    const count = readMetric(stats, source, field);
    return {
      key,
      source,
      path,
      query: options?.query,
      count,
      status: stats[source].status,
      tone: pickTone(count, activeTone),
      meta: options?.meta ?? {},
    };
  };

  const groups: ActionQueueGroup[] = [
    {
      key: "disputesAndDecisions",
      readOnly: false,
      items: [
        mkItem("needsReconciliationDecisions", "trust", "needsReconciliationDecisions", "disputes", "danger"),
        mkItem("openDisputes", "trust", "openDisputes", "disputes", "warning", { query: "status=OPEN" }),
        mkItem("underReviewDisputes", "trust", "underReviewDisputes", "disputes", "warning", {
          query: "status=UNDER_REVIEW",
        }),
      ],
    },
    {
      key: "orderSupportQueue",
      readOnly: false,
      items: [
        mkItem("inputSupportCount", "order", "inputSupportCount", "order-support", "warning", { query: "tab=input" }),
        mkItem("revisionSupportCount", "order", "revisionSupportCount", "order-support", "warning", {
          query: "tab=revision",
        }),
        mkItem("previewSupportCount", "order", "previewSupportCount", "order-support", "warning", {
          query: "tab=preview",
        }),
        mkItem("openOnsiteIncidents", "trust", "openOnsiteIncidents", "order-support", "danger", {
          query: "tab=onsite",
        }),
      ],
    },
    {
      key: "moderationAndTrust",
      readOnly: false,
      items: [
        mkItem("pendingReports", "trust", "pendingReports", "reports", "warning", {
          query: "status=PENDING",
          meta: { reviewingReports: readMetric(stats, "trust", "reviewingReports") ?? 0 },
        }),
        mkItem("pendingRewardReviews", "trust", "pendingRewardReviews", "reward-reviews", "warning"),
        mkItem("hiddenJobs", "job", "hiddenJobs", "jobs", "warning", {
          meta: { openJobs: readMetric(stats, "job", "openJobs") ?? 0 },
        }),
        mkItem("hiddenServices", "catalog", "hiddenServices", "services", "warning", {
          meta: {
            publishedServices: readMetric(stats, "catalog", "publishedServices") ?? 0,
            hiddenReviews: readMetric(stats, "trust", "hiddenReviews") ?? 0,
          },
        }),
      ],
    },
    {
      key: "financeOperations",
      readOnly: false,
      items: [
        mkItem("requestedPayoutCount", "payment", "requestedPayoutCount", "payouts", "warning", {
          query: "status=REQUESTED",
          meta: { requestedPayoutAmount: readMetric(stats, "payment", "requestedPayoutAmount") ?? 0 },
        }),
        mkItem("unknownPayoutCount", "payment", "unknownPayoutCount", "payouts", "danger", {
          query: "status=UNKNOWN",
        }),
        mkItem("reconciliationCaseCount", "payment", "reconciliationCaseCount", "reconciliation", "danger"),
        mkItem("escrowHoldings", "payment", "frozenEscrowCount", "escrow", "warning", {
          meta: { holdingEscrowCount: readMetric(stats, "payment", "holdingEscrowCount") ?? 0 },
        }),
      ],
    },
    {
      key: "identityAndGovernance",
      readOnly: false,
      items: [
        mkItem("pendingProviders", "identity", "pendingProviders", "providers", "warning", {
          query: "status=PENDING",
        }),
        mkItem("pendingVerifications", "identity", "pendingVerifications", "verifications", "warning", {
          query: "status=PENDING",
        }),
        mkItem("pendingSanctionAppeals", "identity", "pendingSanctionAppeals", "sanctions", "warning"),
        mkItem("pendingScoreReviews", "identity", "pendingScoreReviews", "score-reviews", "warning"),
        mkItem("openSecuritySupport", "identity", "openSecuritySupport", "support", "danger"),
      ],
    },
  ];

  return groups
    .map((group) => {
      const visibleItems = group.items.filter((item) => canAccessAdminPath(token, item.path));
      const hasMutableAction = visibleItems.some((item) => canMutateAdminSection(token, item.path));
      return {
        ...group,
        items: visibleItems,
        readOnly: visibleItems.length > 0 && !hasMutableAction,
      };
    })
    .filter((group) => group.items.length > 0);
}

export function buildServiceHealth(stats: AllStatsState): ServiceHealthItem[] {
  return STATS_SOURCES.map((service) => {
    const entry = stats[service];
    let primaryMetric: number | null = null;
    let secondaryMetric: number | null = null;

    if (entry.status === "ok") {
      if (service === "identity") {
        primaryMetric = entry.data.totalUsers ?? 0;
        secondaryMetric = entry.data.activeUsers ?? 0;
      } else if (service === "catalog") {
        primaryMetric = entry.data.publishedServices ?? 0;
        secondaryMetric = entry.data.totalCategories ?? 0;
      } else if (service === "job") {
        primaryMetric = entry.data.openJobs ?? 0;
        secondaryMetric = entry.data.totalJobs ?? 0;
      } else if (service === "order") {
        primaryMetric = entry.data.totalOrders ?? 0;
        secondaryMetric = entry.data.inProgressOrders ?? 0;
      } else if (service === "payment") {
        primaryMetric = entry.data.holdingEscrowCount ?? 0;
        secondaryMetric = entry.data.reconciliationCaseCount ?? 0;
      } else if (service === "trust") {
        primaryMetric = (entry.data.openDisputes ?? 0) + (entry.data.pendingReports ?? 0);
        secondaryMetric = entry.data.needsReconciliationDecisions ?? 0;
      }
    }

    return {
      service,
      status: entry.status,
      error: entry.error,
      primaryMetric,
      secondaryMetric,
    };
  });
}

export function resolveGuideMode(roles: readonly string[]): DashboardGuideMode {
  const isAdmin = roles.includes("ADMIN");
  const isSuperAdmin = roles.includes("SUPER_ADMIN");
  if (isAdmin && isSuperAdmin) return "dual";
  if (isAdmin) return "admin";
  if (isSuperAdmin) return "superAdmin";
  return "none";
}

export function getDashboardRoles(token: string | null): string[] {
  return getAdminRoles(token);
}
