"use client";

import { useQuery } from "@tanstack/react-query";
import adminApi from "@/marketplace/api/adminApi";
import type { AdminRole } from "./adminPolicy";

export const HEALTH_SERVICE_KEYS = [
  "identity",
  "catalog",
  "job",
  "order",
  "payment",
  "trust",
] as const;

export type ServiceHealthKey = (typeof HEALTH_SERVICE_KEYS)[number];
export type ServiceHealthState = "online" | "offline" | "forbidden";

export type AdminStatsBundle = {
  identity: Record<string, number>;
  order: Record<string, number>;
  payment: Record<string, number>;
  trust: Record<string, number>;
  activeFeeVersions: number;
  serviceHealth: Record<ServiceHealthKey, ServiceHealthState>;
  unavailable: boolean;
  refreshedAt: Date;
};

type FeePolicyRow = {
  effectiveFrom?: string | null;
  active?: boolean | null;
  status?: string | null;
};

export function classifyHealthProbe(settled: PromiseSettledResult<unknown>): ServiceHealthState {
  if (settled.status === "fulfilled") return "online";
  const err = settled.reason as { response?: { status?: number }; status?: number } | null | undefined;
  const httpStatus = err?.response?.status ?? err?.status;
  if (httpStatus === 401 || httpStatus === 403) return "forbidden";
  return "offline";
}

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
  const now = Date.now();
  const activeFlagged = rows.filter((row) => {
    const isActive = row.active === true || row.status === "ACTIVE";
    if (!isActive) return false;
    if (!row.effectiveFrom) return true;
    const ms = new Date(row.effectiveFrom).getTime();
    return Number.isFinite(ms) && ms <= now;
  });
  return activeFlagged.length;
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
      const serviceHealth: Record<ServiceHealthKey, ServiceHealthState> = {
        identity: "offline",
        catalog: "offline",
        job: "offline",
        order: "offline",
        payment: "offline",
        trust: "offline",
      };

      if (role === "SUPER_ADMIN") {
        const [idRes, catRes, jobRes, ordRes, payRes, trRes, feeRes] = await Promise.allSettled([
          adminApi.getStats("identity"),
          adminApi.getStats("catalog"),
          adminApi.getStats("job"),
          adminApi.getStats("order"),
          adminApi.getStats("payment"),
          adminApi.getStats("trust"),
          adminApi.listFeeVersions(),
        ]);

        const probes: [ServiceHealthKey, PromiseSettledResult<unknown>][] = [
          ["identity", idRes],
          ["catalog", catRes],
          ["job", jobRes],
          ["order", ordRes],
          ["payment", payRes],
          ["trust", trRes],
        ];
        for (const [key, res] of probes) {
          const state = classifyHealthProbe(res);
          serviceHealth[key] = state;
          if (state !== "online") unavailable = true;
        }

        if (idRes.status === "fulfilled") Object.assign(identity, readNumbers(idRes.value));
        if (ordRes.status === "fulfilled") Object.assign(order, readNumbers(ordRes.value));
        if (payRes.status === "fulfilled") Object.assign(payment, readNumbers(payRes.value));
        if (trRes.status === "fulfilled") Object.assign(trust, readNumbers(trRes.value));

        if (feeRes.status === "fulfilled") activeFeeVersions = countActiveFeeVersions(feeRes.value);
        else unavailable = true;
      } else {
        const [idRes, orderRes, payRes, trustRes] = await Promise.allSettled([
          adminApi.getStats("identity"),
          adminApi.getStats("order"),
          adminApi.getStats("payment"),
          adminApi.getStats("trust"),
        ]);
        serviceHealth.identity = classifyHealthProbe(idRes);
        serviceHealth.order = classifyHealthProbe(orderRes);
        serviceHealth.payment = classifyHealthProbe(payRes);
        serviceHealth.trust = classifyHealthProbe(trustRes);

        if (idRes.status === "fulfilled") Object.assign(identity, readNumbers(idRes.value));
        else unavailable = true;

        if (orderRes.status === "fulfilled") Object.assign(order, readNumbers(orderRes.value));
        else unavailable = true;

        if (payRes.status === "fulfilled") Object.assign(payment, readNumbers(payRes.value));
        else unavailable = true;

        if (trustRes.status === "fulfilled") Object.assign(trust, readNumbers(trustRes.value));
        else unavailable = true;
      }

      return { identity, order, payment, trust, activeFeeVersions, serviceHealth, unavailable, refreshedAt: new Date() };
    },
  });
}
