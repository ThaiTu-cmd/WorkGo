"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { jobApi } from "@/marketplace/api/jobApi";
import { jobKeys } from "@/features/jobs/api";
import { classifyApiError } from "@/lib/api/errors";

// Ung tuyen + de xuat gia (job-service qua gateway /job/**).
// Backend co 2 buoc: 1) POST applications (loi nhan, 1 lan / viec) 2) POST proposal (gia, so ngay, dieu khoan).

export type ProposalStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "WITHDRAWN" | string;
export type OrderSyncStatus = "PENDING" | "PROCESSING" | "RETRY" | "SUCCEEDED" | "FAILED" | string;

export type Proposal = {
  proposalId: string;
  jobId: string;
  applicationId: string;
  price: number;
  estimatedDays: number;
  message: string;
  terms: string;
  status: ProposalStatus;
  createdAt: string;
  expiresAt?: string;
};

export type Application = {
  applicationId: string;
  jobId: string;
  providerId?: string;
  providerName: string;
  ratingAvg: number;
  ratingCount: number;
  message: string;
  status: string;
  createdAt: string;
  proposals: Proposal[];
};

export type RewardQuote = { reference: string; points: number; expiresAt: string; remainingPairCap?: number; remainingProviderCap?: number };

export const proposalKeys = {
  mineFor: (jobId: string) => ["jobs", "my-application", jobId] as const,
  forJob: (jobId: string) => ["jobs", "applications", jobId] as const,
  sync: (proposalId: string) => ["jobs", "order-sync", proposalId] as const,
};

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const rec = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function toProposal(raw: unknown): Proposal {
  const r = rec(raw);
  return {
    proposalId: String(r.proposalId),
    jobId: String(r.jobId),
    applicationId: String(r.applicationId),
    price: num(r.price),
    estimatedDays: num(r.estimatedDays, 1),
    message: String(r.message ?? ""),
    terms: String(r.terms ?? ""),
    status: String(r.status ?? "PENDING"),
    createdAt: String(r.createdAt ?? ""),
    expiresAt: r.expiresAt ? String(r.expiresAt) : undefined,
  };
}

function toApplication(raw: unknown): Application {
  const r = rec(raw);
  const provider = rec(r.provider);
  return {
    applicationId: String(r.applicationId),
    jobId: String(r.jobId),
    providerId: r.providerId ? String(r.providerId) : undefined,
    providerName: String(provider.displayName ?? ""),
    ratingAvg: num(provider.ratingAvg),
    ratingCount: num(provider.ratingCount),
    message: String(r.message ?? ""),
    status: String(r.status ?? "PENDING"),
    createdAt: String(r.createdAt ?? ""),
    proposals: (Array.isArray(r.proposals) ? r.proposals : []).map(toProposal),
  };
}

const rows = (res: unknown) => {
  const data = rec(rec(res).result).data;
  return Array.isArray(data) ? data : [];
};

/** Proposal con hieu luc (PENDING va chua het han): backend chi cho 1 cai nhu vay tren moi don ung tuyen. */
export const isLiveProposal = (p: Proposal, now = Date.now()) =>
  p.status === "PENDING" && (!p.expiresAt || new Date(p.expiresAt).getTime() > now);

/** Don ung tuyen cua toi cho viec nay (null = chua ung tuyen). Backend khong loc theo viec nen lay 100 don gan nhat. */
export function useMyApplicationFor(jobId: string, enabled: boolean) {
  return useQuery({
    queryKey: proposalKeys.mineFor(jobId),
    enabled,
    retry: false,
    queryFn: async (): Promise<Application | null> => {
      const found = rows(await jobApi.getMyApplications({ page: 0, size: 100 })).map(toApplication).find((a) => a.jobId === jobId);
      return found ?? null;
    },
  });
}

export type SubmitInput = { applicationId?: string; message: string; price: number; estimatedDays: number; terms?: string };

/**
 * Gui de xuat. Chua co don ung tuyen thi tao truoc; neu da co (ke ca khi vua tao o lan loi truoc do)
 * thi dung lai, nen bam gui lai sau loi mang khong tao trung.
 */
export function useSubmitProposal(jobId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (input: SubmitInput) => {
      let applicationId = input.applicationId;
      if (!applicationId) {
        try {
          const res = await jobApi.applyJob(jobId, { message: input.message });
          applicationId = String(rec(rec(res).result).applicationId ?? "");
        } catch (err) {
          if (classifyApiError(err).kind !== "conflict") throw err;
          // Da ung tuyen roi (vi du 2 tab): lay don hien co.
          const mine = rows(await jobApi.getMyApplications({ page: 0, size: 100 })).map(toApplication).find((a) => a.jobId === jobId);
          if (!mine) throw err;
          applicationId = mine.applicationId;
        }
        if (!applicationId) throw new Error("missing application id");
        // Don da tao: tai lai de lan sau (neu buoc 2 loi) khong tao them don.
        await qc.invalidateQueries({ queryKey: proposalKeys.mineFor(jobId) });
      }
      const body: Record<string, unknown> = { price: input.price, estimatedDays: input.estimatedDays, message: input.message };
      if (input.terms) body.terms = input.terms;
      return toProposal(rec(await jobApi.submitProposal(applicationId, body)).result);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

/** Cac don ung tuyen (kem de xuat) cua mot viec cua toi: ten provider nam trong don. */
export function useJobApplications(jobId: string, enabled: boolean) {
  return useQuery({
    queryKey: proposalKeys.forJob(jobId),
    enabled,
    retry: false,
    queryFn: async () => rows(await jobApi.getJobApplications(jobId, { page: 0, size: 100 })).map(toApplication),
  });
}

function quoteOf(res: unknown): RewardQuote {
  const q = rec(rec(res).result);
  const expires = Date.parse(String(q.expiresAt));
  if (typeof q.reference !== "string" || !Number.isInteger(q.points) || !(expires > Date.now())) throw new Error("Invalid reward quote");
  return {
    reference: q.reference,
    points: q.points as number,
    expiresAt: String(q.expiresAt),
    remainingPairCap: q.remainingPairCap === undefined ? undefined : num(q.remainingPairCap),
    remainingProviderCap: q.remainingProviderCap === undefined ? undefined : num(q.remainingProviderCap),
  };
}

const fetchQuote = async (proposalId: string) => quoteOf(await jobApi.getProposalRewardQuote(proposalId));

/** Bao gia diem thuong: backend bat buoc xem truoc khi chap nhan. */
export function useRewardQuote() {
  return useMutation({ meta: { silent: true }, mutationFn: fetchQuote });
}

export type Acceptance = { orderSyncStatus: OrderSyncStatus; orderId?: string };

function acceptanceOf(res: unknown): Acceptance {
  const r = rec(rec(res).result);
  return { orderSyncStatus: String(r.orderSyncStatus ?? r.status ?? "PENDING"), orderId: r.orderId ? String(r.orderId) : undefined };
}

export function useAcceptProposal(jobId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    // Lay lai bao gia ngay truoc khi chap nhan de khong dung bao gia cu.
    mutationFn: async (proposalId: string) => {
      await fetchQuote(proposalId);
      return acceptanceOf(await jobApi.acceptProposal(proposalId));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: proposalKeys.forJob(jobId) });
      qc.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useRejectProposal(jobId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (proposalId: string) => jobApi.rejectProposal(proposalId),
    onSettled: () => qc.invalidateQueries({ queryKey: proposalKeys.forJob(jobId) }),
  });
}

const SYNC_IN_PROGRESS = ["PENDING", "PROCESSING", "RETRY"];
export const syncInProgress = (s?: string) => !!s && SYNC_IN_PROGRESS.includes(s);

/** Trang thai tao don sau khi chap nhan: hoi lai moi 2s toi khi xong (toi da ~1 phut). */
export function useOrderSync(proposalId: string, enabled: boolean) {
  return useQuery({
    queryKey: proposalKeys.sync(proposalId),
    enabled,
    retry: false,
    meta: { silent: true },
    queryFn: async () => acceptanceOf(await jobApi.orderSync(proposalId)),
    refetchInterval: (q) => (syncInProgress(q.state.data?.orderSyncStatus) && q.state.dataUpdateCount < 30 ? 2000 : false),
  });
}

export function useRetryOrder(proposalId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: () => jobApi.retryOrder(proposalId),
    onSettled: () => qc.invalidateQueries({ queryKey: proposalKeys.sync(proposalId) }),
  });
}

// ===== Kiem tra dau vao =====

export const PRICE_MIN = 50_000;
export const PRICE_MAX = 100_000_000;
export const DAYS_MAX = 365;
export const MESSAGE_MIN = 20;
