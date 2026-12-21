"use client";

import { useQuery } from "@tanstack/react-query";
import adminApi from "@/marketplace/api/adminApi";
import type { AdminRole, AdminSection } from "./adminPolicy";
import { shortCode } from "./adminFilter";
import { collectPages } from "./adminData";

export type LiveQueueItem = {
  id: string;
  code: string;
  section: AdminSection;
  kind: "disputes" | "providers" | "payouts" | "reports" | "support";
  actorName: string;
  actorId?: string;
  status: string;
  createdAt: string;
};

type DisputeRow = { disputeId: string; clientId?: string; openedBy?: string; status?: string; createdAt?: string };
type ProviderRow = { providerProfileId: string; userId?: string; businessName?: string; verificationStatus?: string; joinedAt?: string };
type PayoutRow = { payoutId: string; payoutCode?: string; userId?: string; accountName?: string; status?: string; createdAt?: string };
type ReportRow = { reportId: string; reporterId?: string; status?: string; createdAt?: string };
type SecurityRow = { id: string; contact?: string; status?: string; createdAt?: string };
type ActorSummary = { userId?: string; providerProfileId?: string; displayName?: string; userName?: string };

function readPageRows<T>(payload: unknown): T[] {
  const result = (payload as { result?: unknown })?.result;
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object") {
    const data = (result as { data?: unknown; content?: unknown }).data ?? (result as { content?: unknown }).content;
    if (Array.isArray(data)) return data as T[];
  }
  return [];
}

async function resolveActors(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(ids.filter(Boolean))].slice(0, 50);
  if (unique.length === 0) return map;
  try {
    const res = await adminApi.lookupActors(unique);
    const list = readPageRows<ActorSummary>(res);
    for (const actor of list) {
      const label = actor.displayName || actor.userName;
      if (!label) continue;
      if (actor.userId) map.set(actor.userId, label);
      if (actor.providerProfileId) map.set(actor.providerProfileId, label);
    }
  } catch {
    // Name enrichment is best-effort; fallback stays readable.
  }
  return map;
}

export function useAdminQueue(role: AdminRole | null, sessionKey: string) {
  return useQuery({
    queryKey: ["admin", sessionKey, "queue", role],
    enabled: Boolean(role && sessionKey),
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<LiveQueueItem[]> => {
      if (role === "SUPER_ADMIN") {
        try {
          const cases = await collectPages<SecurityRow>(async (page, size) => ({
            data: readPageRows<SecurityRow>(await adminApi.listSupportCases({ page, size })),
          }), signal);
          return cases
            .filter((row) => !["RESOLVED", "REJECTED"].includes((row.status ?? "").toUpperCase()))
            .map((row) => ({
              id: row.id,
              code: shortCode("SP", row.id),
              section: "support" as const,
              kind: "support" as const,
              actorName: row.contact || shortCode("SP", row.id),
              status: row.status || "ESCALATED",
              createdAt: row.createdAt || new Date().toISOString(),
            }))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        } catch {
          return [];
        }
      }

      const [disputeRes, providerRes, payoutRes, reportRes] = await Promise.allSettled([
        adminApi.listModerationDisputes(0, { size: 5 }),
        adminApi.listProviders({ status: "PENDING", page: 0, size: 5 }),
        adminApi.listPayouts({ status: "REQUESTED" }),
        adminApi.listModerationReports(0, { status: "PENDING", size: 5 }),
      ]);

      const disputes = disputeRes.status === "fulfilled"
        ? readPageRows<DisputeRow>(disputeRes.value).filter((r) => r.status === "OPEN" || r.status === "UNDER_REVIEW")
        : [];
      const providers = providerRes.status === "fulfilled"
        ? readPageRows<ProviderRow>(providerRes.value)
        : [];
      const payouts = payoutRes.status === "fulfilled"
        ? readPageRows<PayoutRow>(payoutRes.value).slice(0, 5)
        : [];
      const reports = reportRes.status === "fulfilled"
        ? readPageRows<ReportRow>(reportRes.value)
        : [];

      const actorIds = [
        ...disputes.map((r) => r.openedBy || r.clientId || ""),
        ...providers.map((r) => r.userId || r.providerProfileId),
        ...payouts.map((r) => r.userId || ""),
        ...reports.map((r) => r.reporterId || ""),
      ];
      const names = await resolveActors(actorIds);

      const items: LiveQueueItem[] = [
        ...disputes.map((row) => ({
          id: row.disputeId,
          code: shortCode("DS", row.disputeId),
          section: "order-support" as const,
          kind: "disputes" as const,
          actorId: row.openedBy || row.clientId,
          actorName: names.get(row.openedBy || "") || names.get(row.clientId || "") || shortCode("DS", row.disputeId),
          status: row.status || "OPEN",
          createdAt: row.createdAt || "",
        })),
        ...providers.map((row) => ({
          id: row.providerProfileId,
          code: shortCode("KYC", row.providerProfileId),
          section: "providers" as const,
          kind: "providers" as const,
          actorId: row.userId,
          actorName: names.get(row.userId || "") || row.businessName || shortCode("KYC", row.providerProfileId),
          status: row.verificationStatus || "PENDING",
          createdAt: row.joinedAt || "",
        })),
        ...payouts.map((row) => ({
          id: row.payoutId,
          code: row.payoutCode || shortCode("PO", row.payoutId),
          section: "payouts" as const,
          kind: "payouts" as const,
          actorId: row.userId,
          actorName: names.get(row.userId || "") || row.accountName || shortCode("PO", row.payoutId),
          status: row.status || "REQUESTED",
          createdAt: row.createdAt || "",
        })),
        ...reports.map((row) => ({
          id: row.reportId,
          code: shortCode("RP", row.reportId),
          section: "reports" as const,
          kind: "reports" as const,
          actorId: row.reporterId,
          actorName: names.get(row.reporterId || "") || shortCode("RP", row.reportId),
          status: row.status || "PENDING",
          createdAt: row.createdAt || "",
        })),
      ];

      return items.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    },
  });
}
