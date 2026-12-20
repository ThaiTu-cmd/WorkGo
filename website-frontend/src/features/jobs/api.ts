"use client";

import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { jobApi } from "@/marketplace/api/jobApi";
import type { JobDetail, JobSummary, JobType } from "@/components/pages/jobs/types";

// Query / mutation cua viec lam (job-service qua gateway /job/**).

export type JobSort = "createdAt,desc" | "createdAt,asc" | "budgetMin,desc" | "budgetMin,asc";

export type JobListFilters = {
  keyword?: string;
  categoryId?: string;
  executionType?: JobType;
  minBudget?: number;
  maxBudget?: number;
  sort?: JobSort;
  page?: number;
  size?: number;
};

export type Paged<T> = { items: T[]; totalPages: number; totalElements: number };

export type ApplicationStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" | string;

export type MyApplication = {
  applicationId: string;
  jobId: string;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
  proposalCount: number;
};

export const jobKeys = {
  all: ["jobs"] as const,
  list: (filters: JobListFilters) => ["jobs", "list", filters] as const,
  mine: (page: number, sort: string) => ["jobs", "mine", page, sort] as const,
  applied: (page: number) => ["jobs", "applied", page] as const,
  detail: (id: string) => ["jobs", "detail", id] as const,
};

type PageResult = { data?: unknown[]; totalPages?: number; totalElements?: number };

const pageOf = (res: unknown): PageResult => ((res as { result?: PageResult })?.result ?? {}) as PageResult;

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function toSummary(raw: Record<string, unknown>): JobSummary {
  return {
    jobId: String(raw.jobId),
    clientId: raw.clientId as string | undefined,
    categoryId: raw.categoryId as string | undefined,
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    budgetMin: num(raw.budgetMin),
    budgetMax: num(raw.budgetMax, num(raw.budgetMin)),
    currency: String(raw.currency ?? "VND"),
    executionType: (raw.executionType as JobType) ?? "DIGITAL",
    status: String(raw.status ?? "OPEN"),
    deadlineAt: (raw.deadlineAt as string | undefined) ?? undefined,
    createdAt: String(raw.createdAt ?? ""),
    applicationCount: num(raw.applicationCount),
  };
}

function toPaged<T>(res: unknown, map: (raw: Record<string, unknown>) => T): Paged<T> {
  const p = pageOf(res);
  const items = (Array.isArray(p.data) ? p.data : []).map((r) => map(r as Record<string, unknown>));
  return { items, totalPages: num(p.totalPages), totalElements: num(p.totalElements, items.length) };
}

/** Viec dang mo, tim kiem / loc / sap xep do server lam. */
export function useJobList(filters: JobListFilters, enabled = true) {
  return useQuery({
    queryKey: jobKeys.list(filters),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => toPaged(await jobApi.searchJobs(filters), toSummary),
  });
}

/** Viec toi da dang (can vai tro CLIENT). */
export function useMyJobs(page: number, sort: JobSort, size: number, enabled: boolean) {
  return useQuery({
    queryKey: jobKeys.mine(page, sort),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => toPaged(await jobApi.getMyJobs({ page, size, sort }), toSummary),
  });
}

/** Don ung tuyen toi da gui (can vai tro PROVIDER). */
export function useMyApplications(page: number, size: number, enabled: boolean) {
  return useQuery({
    queryKey: jobKeys.applied(page),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      toPaged<MyApplication>(await jobApi.getMyApplications({ page, size }), (r) => ({
        applicationId: String(r.applicationId),
        jobId: String(r.jobId),
        message: String(r.message ?? ""),
        status: String(r.status ?? "PENDING"),
        createdAt: String(r.createdAt ?? ""),
        proposalCount: Array.isArray(r.proposals) ? r.proposals.length : 0,
      })),
  });
}

/** Tieu de viec cho tung don ung tuyen (don chi co jobId). */
export function useJobsByIds(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: jobKeys.detail(id),
      queryFn: () => fetchJob(id),
      staleTime: 60_000,
      meta: { silent: true },
    })),
  });
}

async function fetchJob(id: string): Promise<JobDetail> {
  const res = (await jobApi.getJob(id)) as { result?: JobDetail };
  if (res?.result?.jobId !== id) throw Object.assign(new Error("job mismatch"), { status: 404 });
  const j = res.result;
  return { ...j, budgetMin: num(j.budgetMin), budgetMax: num(j.budgetMax, num(j.budgetMin)), attachments: j.attachments ?? [] };
}

export function useJob(id: string) {
  return useQuery({ queryKey: jobKeys.detail(id), queryFn: () => fetchJob(id), retry: false });
}

export type JobPatch = { title?: string; description?: string; status?: "OPEN" | "PAUSED" | "CLOSED" };

/** Sua / doi trang thai viec cua minh. */
export function useUpdateJob(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: JobPatch) => {
      const res = (await jobApi.updateJob(id, patch)) as { result?: { jobId?: string } };
      if (res?.result?.jobId !== id) throw new Error("job mismatch");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export function useDeleteJob(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => jobApi.deleteJob(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

/** Tai tep dinh kem (link ky so co han, tra ve blob). */
export async function downloadJobAttachment(jobId: string, attachmentId: string, fileName: string) {
  const res = (await jobApi.downloadAttachment(jobId, attachmentId)) as Blob;
  const url = URL.createObjectURL(res);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.replace(/[\\/]/g, "_") || "attachment";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ===== Kiem tra dau vao dung chung cho form dang / sua viec =====

export const TITLE_MIN = 15;
export const TITLE_MAX = 100;
export const DESC_MIN = 20;
export const BUDGET_MIN = 50_000;
export const BUDGET_MAX = 100_000_000;

export const cleanText = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
export const parseMoney = (raw: string) => Number(String(raw).replace(/[^\d]/g, ""));
