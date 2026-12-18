import { adminUserDraftValid, adminUserUpdate } from "./adminUserUpdate.js";

export const USER_STATUS_FILTERS = ["ALL", "ACTIVE", "DISABLE"] as const;
export const USER_ROLE_FILTERS = ["ALL", "CLIENT", "PROVIDER", "ADMIN", "SUPER_ADMIN"] as const;
export const PROVIDER_STATUS_FILTERS = ["ALL", "PENDING", "VERIFIED", "REJECTED", "SUSPENDED"] as const;
export const KYC_STATUS_FILTERS = ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED"] as const;
export const SANCTION_SCOPES = ["PROVIDER", "ACCOUNT", "SECURITY"] as const;
export const MANAGED_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;

export type UserStatusFilter = (typeof USER_STATUS_FILTERS)[number];
export type UserRoleFilter = (typeof USER_ROLE_FILTERS)[number];
export type ProviderStatusFilter = (typeof PROVIDER_STATUS_FILTERS)[number];
export type SanctionScope = (typeof SANCTION_SCOPES)[number];
export type ManagedRole = (typeof MANAGED_ROLES)[number];

export type ReputationBandKey =
  | "band80"
  | "band80New"
  | "band60"
  | "band40"
  | "band20"
  | "band5"
  | "band0"
  | "unknown";

export type ReputationBand = {
  key: ReputationBandKey;
  maxOrders: number | null;
  tone: "success" | "info" | "warning" | "danger" | "default";
  isNew: boolean;
};

export function getReputationBand(
  score: number | null | undefined,
  completedOrderCount?: number | null,
): ReputationBand {
  const isNew = typeof completedOrderCount === "number" && completedOrderCount < 3;
  if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 100) {
    return { key: "unknown", maxOrders: null, tone: "default", isNew };
  }
  if (score >= 80) {
    return isNew
      ? { key: "band80New", maxOrders: 1, tone: "success", isNew: true }
      : { key: "band80", maxOrders: 5, tone: "success", isNew: false };
  }
  if (score >= 60) return { key: "band60", maxOrders: 3, tone: "info", isNew };
  if (score >= 40) return { key: "band40", maxOrders: 2, tone: "warning", isNew };
  if (score >= 20) return { key: "band20", maxOrders: 1, tone: "warning", isNew };
  if (score >= 5) return { key: "band5", maxOrders: 0, tone: "danger", isNew };
  return { key: "band0", maxOrders: 0, tone: "danger", isNew };
}

export type SanctionState = "ACTIVE" | "REVOKED" | "EXPIRED" | "SCHEDULED";

export function getSanctionStatus(
  sanction: { effectiveAt?: string | null; expiresAt?: string | null; revokedAt?: string | null },
  now = Date.now(),
): SanctionState {
  if (sanction.revokedAt) return "REVOKED";
  if (sanction.expiresAt) {
    const exp = Date.parse(sanction.expiresAt);
    if (Number.isFinite(exp) && exp <= now) return "EXPIRED";
  }
  if (sanction.effectiveAt) {
    const eff = Date.parse(sanction.effectiveAt);
    if (Number.isFinite(eff) && eff > now) return "SCHEDULED";
  }
  return "ACTIVE";
}

export function buildSanctionsQueryParams({
  status = "ACTIVE",
  scope = "ALL",
  providerId = "",
  page = 0,
  size = 15,
}: {
  status?: "ACTIVE" | "ALL";
  scope?: string;
  providerId?: string;
  page?: number;
  size?: number;
}): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = { page, size };
  if (status === "ACTIVE") params.activeOnly = true;
  if (scope && scope !== "ALL" && (SANCTION_SCOPES as readonly string[]).includes(scope)) {
    params.scope = scope;
  }
  if (providerId && providerId.trim()) params.providerId = providerId.trim();
  return params;
}

export type SanctionCreatePayload = {
  scope: SanctionScope;
  reason: string;
  reference: string;
  effectiveAt: string;
  expiresAt: string | null;
};

export function buildSanctionPayload({
  scope,
  reason,
  reference,
  expiryMode,
  expiresAt,
  nowIso,
}: {
  scope: string;
  reason: string;
  reference: string;
  expiryMode: "INDEFINITE" | "TIMED";
  expiresAt?: string | null;
  nowIso?: string;
}): SanctionCreatePayload | null {
  if (!(SANCTION_SCOPES as readonly string[]).includes(scope)) return null;
  const cleanReason = reason.trim();
  const cleanRef = reference.trim();
  if (!cleanReason || cleanReason.length > 1000) return null;
  if (!cleanRef || cleanRef.length > 200) return null;
  const effectiveAt = nowIso ?? new Date().toISOString();
  const effectiveMs = Date.parse(effectiveAt);
  if (!Number.isFinite(effectiveMs)) return null;

  let resolvedExpiry: string | null = null;
  if (expiryMode === "TIMED") {
    if (!expiresAt || !expiresAt.trim()) return null;
    const expMs = Date.parse(expiresAt.trim());
    if (!Number.isFinite(expMs) || expMs <= effectiveMs) return null;
    resolvedExpiry = new Date(expMs).toISOString();
  }

  return {
    scope: scope as SanctionScope,
    reason: cleanReason,
    reference: cleanRef,
    effectiveAt,
    expiresAt: resolvedExpiry,
  };
}

export function isProviderFinanciallyRestricted(
  provider?: { financiallyRestricted?: boolean | null; isFinanciallyRestricted?: boolean | null } | null,
  actor?: { isFinanciallyRestricted?: boolean | null } | null,
): boolean {
  if (typeof provider?.financiallyRestricted === "boolean") return provider.financiallyRestricted;
  if (typeof provider?.isFinanciallyRestricted === "boolean") return provider.isFinanciallyRestricted;
  return Boolean(actor?.isFinanciallyRestricted);
}

export type ProviderVerificationItem = {
  providerVerificationId: string;
  verificationType?: string;
  documentType?: string;
  verificationStatus: string;
  submittedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  providerProfileId?: string;
};

type ListVerificationsFn = (params: {
  status: string;
  page: number;
  size: number;
}) => Promise<{ result?: { data?: ProviderVerificationItem[]; totalPages?: number } }>;

export async function fetchVerificationsForProvider(
  providerProfileId: string,
  listVerifications: ListVerificationsFn,
  options: { size?: number; maxPages?: number } = {},
): Promise<{ items: ProviderVerificationItem[]; partialError: boolean }> {
  const size = options.size ?? 50;
  const maxPages = options.maxPages ?? 5;
  const target = providerProfileId.toLowerCase();
  const seen = new Map<string, ProviderVerificationItem>();
  let partialError = false;

  const results = await Promise.allSettled(
    KYC_STATUS_FILTERS.map(async (status) => {
      for (let page = 0; page < maxPages; page += 1) {
        const res = await listVerifications({ status, page, size });
        const rows = res?.result?.data ?? [];
        for (const row of rows) {
          if (row?.providerProfileId?.toLowerCase() === target && row.providerVerificationId) {
            if (!seen.has(row.providerVerificationId)) {
              seen.set(row.providerVerificationId, row);
            }
          }
        }
        const totalPages = res?.result?.totalPages ?? 0;
        if (page + 1 >= totalPages || rows.length === 0) return;
        if (page + 1 === maxPages) partialError = true;
      }
    }),
  );

  for (const res of results) {
    if (res.status === "rejected") partialError = true;
  }

  const items = Array.from(seen.values()).sort((a, b) => {
    const tA = a.submittedAt ? Date.parse(a.submittedAt) : 0;
    const tB = b.submittedAt ? Date.parse(b.submittedAt) : 0;
    return tB - tA;
  });

  return { items, partialError };
}

export type AccountTarget = {
  userId: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  status?: string;
  version?: number;
};

export type AccountDraft = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

export type AccountActionSelection<T extends AccountTarget = AccountTarget> = { user: T } & (
  | { action: "lock" | "unlock" | "edit" }
  | { action: "grant" | "revoke"; role: ManagedRole }
);

export type AccountMutationApi = {
  deleteUser: (userId: string, body: { reason: string; version: number }) => Promise<unknown>;
  unlockUser: (userId: string, body: { reason: string; version: number }) => Promise<unknown>;
  updateUser: (userId: string, body: Record<string, unknown>) => Promise<unknown>;
  grantUserRole: (userId: string, body: { reason: string; version: number; roleName: ManagedRole }) => Promise<unknown>;
  revokeUserRole: (userId: string, body: { reason: string; version: number; roleName: ManagedRole }) => Promise<unknown>;
};

export async function executeAccountAction(
  selection: AccountActionSelection,
  payload: { reason: string; draft: AccountDraft },
  api: AccountMutationApi,
): Promise<boolean> {
  const cleanReason = payload.reason.trim();
  const { user, action } = selection;
  if (!cleanReason || user.version == null) return false;

  const body = { reason: cleanReason, version: user.version };
  if (action === "lock") {
    await api.deleteUser(user.userId, body);
    return true;
  }
  if (action === "unlock") {
    await api.unlockUser(user.userId, body);
    return true;
  }
  if (action === "edit") {
    const update = adminUserUpdate(user, payload.draft, cleanReason);
    if (!update || !adminUserDraftValid(payload.draft)) return false;
    await api.updateUser(user.userId, update);
    return true;
  }
  if (action === "grant") {
    await api.grantUserRole(user.userId, { ...body, roleName: selection.role });
    return true;
  }
  if (action === "revoke") {
    await api.revokeUserRole(user.userId, { ...body, roleName: selection.role });
    return true;
  }
  return false;
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildProviderWorkspaceUrlParams(
  current: URLSearchParams | string,
  patch: { status?: string; query?: string | null },
): URLSearchParams {
  const params = new URLSearchParams(typeof current === "string" ? current : current.toString());
  if (patch.status !== undefined) {
    params.set("status", patch.status);
  }
  if (patch.query !== undefined) {
    const clean = (patch.query ?? "").trim();
    if (clean) {
      params.set("query", clean);
    } else {
      params.delete("query");
    }
  }
  return params;
}

export function shouldCloseDrawer({
  hasDialogOpen,
  busy,
}: {
  hasDialogOpen: boolean;
  busy: boolean;
}): boolean {
  return !hasDialogOpen && !busy;
}

export function shouldShowEmptyState({
  loading,
  error,
  count,
}: {
  loading: boolean;
  error?: string | boolean | null;
  count: number;
}): boolean {
  return !loading && !error && count === 0;
}
