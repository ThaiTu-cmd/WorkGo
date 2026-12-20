"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { catalogApi } from "@/marketplace/api/catalogApi";
import { providerApi } from "@/marketplace/api/providerApi";
import { trustApi } from "@/marketplace/api/trustApi";
import { pageItems, toServiceDetail } from "@/marketplace/api/adapters";
import { listPublishedServices } from "@/marketplace/api/catalogListing";
import { hydrateServiceCards } from "@/marketplace/hooks/useServiceList";
import { buildCategoryLookup, resolveCategoryNode } from "@/marketplace/utils/categoryTree";
import type { CategoryNode, RootCategory, ServiceCardData, ServiceDetailData } from "./types";

// Cac query cua danh muc / dich vu dung chung cho trang chu, tim kiem, chi tiet, da luu, checkout.

export type ServiceListFilters = {
  keyword?: string;
  categoryId?: string;
  providerId?: string;
  executionType?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  maxDeliveryDays?: number;
  verifiedOnly?: boolean;
  sort?: string;
  page?: number;
  size?: number;
};

export type ServicePage = {
  services: ServiceCardData[];
  totalPages: number;
  totalElements: number;
  currentPage: number;
};

export const catalogKeys = {
  categories: ["catalog", "categories"] as const,
  services: (filters: ServiceListFilters) => ["catalog", "services", filters] as const,
  service: (id: string) => ["catalog", "service", id] as const,
  saved: (page: number) => ["catalog", "saved", page] as const,
  isSaved: (id: string) => ["catalog", "isSaved", id] as const,
};

/** Danh muc goc (kem danh muc con) — public, khong can dang nhap. */
export async function fetchRootCategories(): Promise<RootCategory[]> {
  return pageItems(await catalogApi.getRootCategories()) as RootCategory[];
}

export function useRootCategories() {
  return useQuery({ queryKey: catalogKeys.categories, queryFn: fetchRootCategories, staleTime: 5 * 60_000 });
}

/** Danh sach phang goc + con, kem rootCategoryId/displayName (de tim theo slug). */
export function flattenCategories(roots: RootCategory[] = []) {
  return buildCategoryLookup(roots) as { list: CategoryNode[]; byId: Record<string, CategoryNode>; bySlug: Record<string, CategoryNode> };
}

async function fetchServicePage(filters: ServiceListFilters): Promise<ServicePage> {
  const { services, categories, totalPages, totalElements, currentPage } = await listPublishedServices(filters as Parameters<typeof listPublishedServices>[0]);
  if (services.length === 0) return { services: [], totalPages, totalElements, currentPage };
  const categoryById = Object.fromEntries(categories.map((c: CategoryNode) => [c.categoryId, c]));
  const cards = (await hydrateServiceCards(services, categoryById)) as ServiceCardData[];
  return { services: cards, totalPages, totalElements, currentPage };
}

/** Mot trang dich vu PUBLISHED; loc va dem deu do server lam. Giu du lieu cu khi doi bo loc de luoi khong nhay. */
export function useServiceList(filters: ServiceListFilters, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: catalogKeys.services(filters),
    queryFn: () => fetchServicePage(filters),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

/** Dich vu + goi + add-on + anh + danh muc + nha cung cap + danh gia + FAQ. 404 khi khong co. */
export async function fetchServiceDetail(serviceId: string): Promise<ServiceDetailData> {
  const serviceRes = await catalogApi.getService(serviceId);
  const service = serviceRes?.result;
  if (!service) throw Object.assign(new Error("not found"), { status: 404 });

  // Du lieu phu loi thi bo qua, khong lam an ca dich vu.
  const optional = <T,>(p: Promise<T>) => p.catch(() => null);
  const [packages, addons, medias, rootsRes, category, provider, reviewRes, faqs] = await Promise.all([
    catalogApi.getPackages(serviceId),
    optional(catalogApi.getAddons(serviceId)),
    optional(catalogApi.getMedias(serviceId)),
    service.categoryId ? optional(catalogApi.getRootCategories()) : null,
    service.categoryId ? optional(catalogApi.getCategoryById(service.categoryId)) : null,
    service.providerId ? optional(providerApi.getProvider(service.providerId)) : null,
    optional(trustApi.getServiceReviews(serviceId, { size: 100 })),
    optional(catalogApi.getFaqs(serviceId)),
  ]);
  const { byId } = buildCategoryLookup(pageItems(rootsRes));
  const detail = toServiceDetail({
    service,
    packages: pageItems(packages),
    addons: pageItems(addons),
    medias: pageItems(medias),
    category: resolveCategoryNode(byId, service.categoryId, category?.result ?? null),
    provider: provider?.result ?? null,
    reviewSummary: reviewRes?.result ?? null,
  });
  const faqRows = (faqs?.result ?? []) as { question: string; answer: string }[];
  return { ...detail, faqs: faqRows.map((row) => ({ q: row.question, a: row.answer })) } as ServiceDetailData;
}

export function useServiceDetail(serviceId: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.service(serviceId ?? ""),
    queryFn: () => fetchServiceDetail(serviceId!),
    enabled: !!serviceId,
  });
}
