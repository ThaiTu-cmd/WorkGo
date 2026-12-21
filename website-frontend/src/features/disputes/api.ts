"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { adminApi } from "@/marketplace/api/adminApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { decodeToken } from "@/marketplace/utils/jwt";
import { type Dispute, unwrap } from "@/features/orders/api";

type Page<T> = { data?: T[]; totalPages?: number; currentPage?: number };

// Khoa bat dau bang ["order","list"] de useRefreshOrder (rut su co trong trang don) lam moi luon danh sach nay.
export const disputeKeys = {
  mine: ["order", "list", "my-disputes"] as const,
  reports: ["trust", "my-reports"] as const,
  reputation: (providerId: string) => ["trust", "reputation", providerId] as const,
  ledger: (providerId: string) => ["trust", "ledger", providerId] as const,
  scoreReviews: (providerId: string) => ["trust", "score-reviews", providerId] as const,
  sanctions: (providerId: string) => ["identity", "sanctions", providerId] as const,
  appeals: ["identity", "appeals"] as const,
};

/** providerId trong token (null neu tai khoan chua la nguoi ban). */
export function accountOf(token: string | null): { userId: string | null; providerId: string | null } {
  const claims = (token ? decodeToken(token) : null) as { userId?: string; sub?: string; providerId?: string } | null;
  return { userId: claims?.userId || claims?.sub || null, providerId: claims?.providerId || null };
}

export function providerIdOf(token: string | null): string | null {
  const claims = (token ? decodeToken(token) : null) as { providerId?: string } | null;
  return claims?.providerId || null;
}

export function useMyDisputes() {
  return useQuery({
    queryKey: disputeKeys.mine,
    queryFn: async () => unwrap<Page<Dispute>>(await trustApi.getMyDisputes({ size: 50 }))?.data ?? [],
    meta: { silent: true },
  });
}

// ---------- Bao cao vi pham ----------
export type ReportTargetType = "USER" | "POST" | "JOB" | "SERVICE" | "MESSAGE" | "ORDER" | "REVIEW";
export const REPORT_TARGETS: ReportTargetType[] = ["USER", "SERVICE", "JOB", "ORDER", "REVIEW", "MESSAGE"];
export type Report = {
  reportId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  description?: string | null;
  status: "PENDING" | "REVIEWING" | "RESOLVED" | "REJECTED";
  createdAt?: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
};

export function useMyReports() {
  return useQuery({
    queryKey: disputeKeys.reports,
    queryFn: async () => unwrap<Page<Report>>(await trustApi.getMyReports({ size: 50 }))?.data ?? [],
    meta: { silent: true },
  });
}

// ---------- Uy tin nguoi ban ----------
export type LedgerEntry = {
  id: string;
  orderId?: string | null;
  decisionId?: string | null;
  kind: string;
  appliedDelta: number;
  requestedDelta: number;
  afterScore: number;
  reason: string;
  createdAt: string;
};
export type ScoreReview = {
  reviewId: string;
  score: number;
  outcome: "KEEP_RESTRICTED" | "BAN_PROVIDER" | "RECOVERY_APPROVED" | "RECOVERY_REJECTED";
  reason: string;
  reference: string;
  reviewedAt: string;
  sanctionId?: string | null;
};

export function useReputation(providerId: string | null) {
  return useQuery({
    queryKey: disputeKeys.reputation(providerId ?? ""),
    queryFn: async () => unwrap<{ score: number }>(await trustApi.getReputation(providerId))?.score ?? null,
    enabled: !!providerId,
    meta: { silent: true },
  });
}

export function useLedger(providerId: string | null) {
  return useInfiniteQuery({
    queryKey: disputeKeys.ledger(providerId ?? ""),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      unwrap<{ content: LedgerEntry[]; last?: boolean; number: number; totalPages?: number }>(
        await trustApi.getReputationLedger(providerId, { page: pageParam }),
      ),
    getNextPageParam: (last) => (last && !last.last && (last.totalPages ?? 0) > last.number + 1 ? last.number + 1 : undefined),
    enabled: !!providerId,
    meta: { silent: true },
  });
}

export function useScoreReviews(providerId: string | null) {
  return useQuery({
    queryKey: disputeKeys.scoreReviews(providerId ?? ""),
    queryFn: async () => unwrap<ScoreReview[]>(await adminApi.providerScoreReviews(providerId)) ?? [],
    enabled: !!providerId,
    meta: { silent: true },
  });
}

/** Bac uy tin theo diem (giong trang cu): A>=80, B>=60, C>=40, D>=20, con lai E. */
export function reputationTier(score: number): "A" | "B" | "C" | "D" | "E" {
  if (score >= 80) return "A";
  if (score >= 60) return "B";
  if (score >= 40) return "C";
  if (score >= 20) return "D";
  return "E";
}

// ---------- Che tai va khang nghi ----------
export type Sanction = {
  id: string;
  scope: string;
  reason: string;
  reference?: string | null;
  effectiveAt: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
};
export type Appeal = {
  id: string;
  sanctionId: string;
  explanation: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  submittedAt: string;
  reviewedAt?: string | null;
  decisionReason?: string | null;
};
export const APPEAL_WINDOW_MS = 7 * 86_400_000;

export function useSanctions(providerId: string | null) {
  return useQuery({
    queryKey: disputeKeys.sanctions(providerId ?? ""),
    queryFn: async () => unwrap<Sanction[]>(await trustApi.getSanctions(providerId)) ?? [],
    enabled: !!providerId,
    meta: { silent: true },
  });
}

export function useAppeals(enabled: boolean) {
  return useQuery({
    queryKey: disputeKeys.appeals,
    queryFn: async () => unwrap<Appeal[]>(await trustApi.getMyAppeals()) ?? [],
    enabled,
    meta: { silent: true },
  });
}
