import { pageItems, toServiceCard, type ServiceCard } from '@/api/adapters';
import { catalogApi } from '@/api/catalogApi';
import { providerApi } from '@/api/providerApi';
import type { CategoryDto, MediaDto, ProviderProfileDto, ServiceDto } from '@/api/types';

import type { ServiceFilters } from './filterServices';

// Root categories plus their direct children.
export function flattenCategories(roots: CategoryDto[]): CategoryDto[] {
  return roots.flatMap((root) => [root, ...(root.children ?? []).map((child) => ({ ...child, parent: root.categoryId }))]);
}

export async function loadServicePage(filters: ServiceFilters = {}, page = 0): Promise<{ services: ServiceCard[]; totalPages: number; totalElements: number }> {
  const categories = flattenCategories(pageItems<CategoryDto>(await catalogApi.getRootCategories()));
  const categoryById = new Map(categories.map((c) => [c.categoryId, c]));
  const { query: keyword, ...params } = filters;
  const response = await catalogApi.listServices({ sort: 'POPULAR', ...params, keyword, page, size: 12 });
  const services = pageItems<ServiceDto>(response);

  // Hydrate provider profiles and cover media in parallel (matching website hydrateServiceCards).
  // A failed media or profile request never hides a service listing.
  const providerIds = [...new Set(services.map((s) => s.providerId).filter(Boolean))];
  const [profiles, mediaLists] = await Promise.all([
    Promise.all(providerIds.map((id) => providerApi.getProvider(id).then((r) => r?.result ?? null, () => null))),
    Promise.all(services.map((s) => catalogApi.getMedias(s.serviceId, 0, 10).then((r) => pageItems<MediaDto>(r), () => null))),
  ]);
  const providerById = new Map(
    profiles.filter((p): p is ProviderProfileDto => Boolean(p)).map((p) => [p.providerProfileId, p])
  );

  return {
    totalPages: response.result?.totalPages ?? 0,
    totalElements: response.result?.totalElements ?? services.length,
    services: services.map((s, i) =>
      toServiceCard(s, {
        category: categoryById.get(s.categoryId),
        provider: providerById.get(s.providerId),
        medias: mediaLists[i],
      })
    ),
  };
}
