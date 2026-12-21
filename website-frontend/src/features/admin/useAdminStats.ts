"use client";

import { useQuery } from "@tanstack/react-query";
import adminApi from "@/marketplace/api/adminApi";
import type { AdminRole } from "./adminPolicy";

export type AdminStatsBundle = {
  identity: Record<string, number>;
  order: Record<string, number>;
  payment: Record<string, number>;
  trust: Record<string, number>;
  activeFeeVersions: number;
  unavailable: boolean;
  refreshedAt: Date;
};

type FeePolicyRow = {
  effectiveFrom?: string | null;
  status?: string | null;
};

function readNumbers(payload: unknown): Record<string, number> {
  if (!payload || typeof payload !== "object") return {};
  const result = (payload as { result?: unknown }).result;
  if (!result || typeof result !== "object") return {};
  const entries: Record<string, number> = {};
  for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) entries[key] = parsed;
  }
  return entries;
}

function countActiveFeeVersions(payload: unknown): number {
  const result = (payload as { result?: unknown })?.result;
  if (!Array.isArray(result)) return 0;
  const rows = result as FeePolicyRow[];
  const explicitActive = rows.filter((row) => row.status === "ACTIVE").length;
  if (explicitActive > 0) return explicitActive;
  const now = Date.now();
  const effective = rows.filter((row) => {
    if (!row.effectiveFrom) return true;
    const ms = new Date(row.effectiveFrom).getTime();
    return Number.isFinite(ms) && ms <= now;
  });
  return effective.length > 0 ? 1 : 0;
}

export function useAdminStats(role: AdminRole | null, sessionKey: string) {
  return useQuery({
    queryKey: ["admin", sessionKey, "stats", role],
    enabled: Boolean(role && sessionKey),
    staleTime: 30_000,
    queryFn: async (): Promise<AdminStatsBundle> => {
      let unavailable = false;
      const identity: Record<string, number> = {};
      const order: Record<string, number> = {};
      const payment: Record<string, number> = {};
      const trust: Record<string, number> = {};
      let activeFeeVersions = 0;

      if (role === "SUPER_ADMIN") {
        const [idRes, feeRes] = await Promise.allSettled([
          adminApi.getStats("identity"),
          adminApi.listFeeVersions(),
        ]);
        if (idRes.status === "fulfilled") Object.assign(identity, readNumbers(idRes.value));
        else unavailable = true;

        if (feeRes.status === "fulfilled") activeFeeVersions = countActiveFeeVersions(feeRes.value);
        else unavailable = true;
      } else {
        const [idRes, orderRes, payRes, trustRes] = await Promise.allSettled([
          adminApi.getStats("identity"),
          adminApi.getStats("order"),
          adminApi.getStats("payment"),
          adminApi.getStats("trust"),
        ]);
        if (idRes.status === "fulfilled") Object.assign(identity, readNumbers(idRes.value));
        else unavailable = true;

        if (orderRes.status === "fulfilled") Object.assign(order, readNumbers(orderRes.value));
        else unavailable = true;

        if (payRes.status === "fulfilled") Object.assign(payment, readNumbers(payRes.value));
        else unavailable = true;

        if (trustRes.status === "fulfilled") Object.assign(trust, readNumbers(trustRes.value));
        else unavailable = true;
      }

      return { identity, order, payment, trust, activeFeeVersions, unavailable, refreshedAt: new Date() };
    },
  });
}
