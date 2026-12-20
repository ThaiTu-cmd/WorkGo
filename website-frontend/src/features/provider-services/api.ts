"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogApi, catalogMediaUrl } from "@/marketplace/api/catalogApi";
import { paymentApi } from "@/marketplace/api/paymentApi";
import { pageItems } from "@/marketplace/api/adapters";
import { invalidateServiceListCache } from "@/marketplace/hooks/useServiceList";
import { fetchRootCategories, flattenCategories } from "@/features/catalog/queries";

// Dich vu cua provider dang dang nhap (catalog /services/my-services) kem anh bia + ten danh muc.

export type ServiceStatus = "DRAFT" | "PUBLISHED" | "PAUSED" | "ARCHIVED";
export type Execution = "DIGITAL" | "ONSITE";

export type MyService = {
  serviceId: string;
  title: string;
  categoryId: string;
  categoryName: string;
  executionType: Execution;
  status: ServiceStatus;
  moderationHidden: boolean;
  moderationReason?: string | null;
  basePrice: number;
  orderCount: number;
  avgRating: number;
  reviewCount: number;
  cover: string | null;
  createdAt?: string;
  updatedAt?: string;
};

type RawService = {
  serviceId: string;
  title?: string;
  categoryId: string;
  executionType: Execution;
  status: ServiceStatus;
  moderationHidden?: boolean;
  moderationReason?: string | null;
  basePrice?: number;
  orderCount?: number;
  avgRating?: number;
  reviewCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

type RawMedia = { url?: string; mediaType?: string; cover?: boolean };
type PageBody<T> = { result?: { data?: T[]; content?: T[]; totalPages?: number } };

const PAGE_SIZE = 50;

export const providerServiceKeys = {
  mine: ["provider", "services"] as const,
  wallet: ["payment", "wallet"] as const,
};

const coverOf = (medias: RawMedia[] | null) => {
  const images = (medias ?? []).filter((m) => m.url && (!m.mediaType || m.mediaType === "IMAGE"));
  const pick = images.find((m) => m.cover) ?? images[0];
  return pick?.url ? (catalogMediaUrl(pick.url) as string) : null;
};

async function fetchMyServices(): Promise<MyService[]> {
  const raw: RawService[] = [];
  for (let page = 0; ; page++) {
    const body = (await catalogApi.getMyServices(page, PAGE_SIZE)) as PageBody<RawService>;
    raw.push(...(pageItems(body) as RawService[]));
    if (page + 1 >= (body?.result?.totalPages ?? 1)) break;
  }
  const [roots, medias] = await Promise.all([
    fetchRootCategories().catch(() => []),
    Promise.all(raw.map((s) => catalogApi.getMedias(s.serviceId, 0, 10).then((r: unknown) => pageItems(r) as RawMedia[], () => null))),
  ]);
  const { byId } = flattenCategories(roots);
  return raw.map((s, i) => ({
    serviceId: s.serviceId,
    title: s.title ?? "",
    categoryId: s.categoryId,
    categoryName: byId[s.categoryId]?.displayName ?? byId[s.categoryId]?.name ?? "",
    executionType: s.executionType,
    status: s.status,
    moderationHidden: !!s.moderationHidden,
    moderationReason: s.moderationReason,
    basePrice: Number(s.basePrice) || 0,
    orderCount: Number(s.orderCount) || 0,
    avgRating: Number(s.avgRating) || 0,
    reviewCount: Number(s.reviewCount) || 0,
    cover: coverOf(medias[i]),
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  }));
}

export function useMyServices(enabled = true) {
  return useQuery({ queryKey: providerServiceKeys.mine, queryFn: fetchMyServices, enabled, meta: { silent: true } });
}

export type WalletRestriction = { outstandingFee?: number | string; mayStartNewWork?: boolean };

/** Vi cua provider: no phi san thi chan nhan viec moi va dang dich vu. */
export function useWalletRestriction(enabled = true) {
  return useQuery({
    queryKey: providerServiceKeys.wallet,
    queryFn: async () => ((await paymentApi.getWallet()) as { result?: WalletRestriction })?.result ?? null,
    enabled,
    meta: { silent: true },
    retry: false,
  });
}

export const owesFee = (w?: WalletRestriction | null) => !!w && (Number(w.outstandingFee) > 0 || w.mayStartNewWork === false);

export function useSetServiceStatus() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ serviceId, status }: { serviceId: string; status: ServiceStatus }) => catalogApi.setServiceStatus(serviceId, status),
    onSuccess: (_res, { serviceId, status }) => {
      qc.setQueryData<MyService[]>(providerServiceKeys.mine, (list) => list?.map((s) => (s.serviceId === serviceId ? { ...s, status } : s)));
      invalidateServiceListCache();
      qc.invalidateQueries({ queryKey: ["catalog"] });
    },
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (serviceId: string) => catalogApi.deleteService(serviceId),
    onSuccess: (_res, serviceId) => {
      qc.setQueryData<MyService[]>(providerServiceKeys.mine, (list) => list?.filter((s) => s.serviceId !== serviceId));
      invalidateServiceListCache();
      qc.invalidateQueries({ queryKey: ["catalog"] });
    },
  });
}
