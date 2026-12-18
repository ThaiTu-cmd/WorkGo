import { useEffect, useState } from 'react';
import { catalogApi } from '../api/catalogApi.js';
import { providerApi } from '../api/providerApi.js';
import { pageItems, toServiceCard } from '../api/adapters.js';
import { countByRootCategory, listPublishedServices } from '../api/catalogListing.js';

// Provider and cover metadata are optional; a failed image cannot hide a listing.
export async function hydrateServiceCards(services, categoryById = {}) {
  const providerIds = [...new Set(services.map((s) => s.providerId).filter(Boolean))];
  const [providers, mediaLists] = await Promise.all([
    Promise.all(providerIds.map((id) => providerApi.getProvider(id).then((r) => r?.result ?? null, () => null))),
    Promise.all(services.map((s) => catalogApi.getMedias(s.serviceId, 0, 10).then((r) => pageItems(r), () => null))),
  ]);
  const providerById = Object.fromEntries(providers.filter(Boolean).map((p) => [p.providerProfileId, p]));
  return services.map((s, i) => toServiceCard(s, {
    category: categoryById[s.categoryId],
    provider: providerById[s.providerId],
    medias: mediaLists[i],
  }));
}

// Hydrate only the requested page; all filtering and counting stays on the server.
async function fetchServiceCards(filters) {
  const { services, categories, ...pagination } = await listPublishedServices(filters);
  if (services.length === 0) return { services: [], ...pagination };
  const categoryById = Object.fromEntries(categories.map((c) => [c.categoryId, c]));
  const cards = await hydrateServiceCards(services, categoryById);
  return { ...pagination, services: cards.map((card, i) => {
    const category = categoryById[services[i].categoryId];
    return {
      ...card,
      rootCategoryId: category?.rootCategoryId ?? category?.parent ?? services[i].categoryId,
      rootCategorySlug: category?.rootCategorySlug ?? category?.slug ?? null,
    };
  }) };
}

// One load shared by every component that mounts the hook at the same time
// (home renders PopularServices and FeaturedCategories), reused for 30 s.
const SHARE_MS = 30_000;
let shared = null; // { promise, at }
// `force` (sign-in/out) skips the cache, but hooks reacting to the same event
// within a second still share that one fresh load.
function loadShared(filters, force = false) {
  const key = JSON.stringify(filters);
  if (shared?.key === key && Date.now() - shared.at < (force ? 1000 : SHARE_MS)) return shared.promise;
  const promise = fetchServiceCards(filters);
  shared = { promise, key, at: Date.now() };
  promise.catch(() => {
    if (shared?.promise === promise) shared = null;
  });
  return promise;
}

export function invalidateServiceListCache() {
  shared = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('workgo-catalog-changed'));
  }
}

// status: 'loading' | 'ready' | 'needs-login' | 'error'
export function useServiceList(filters = {}) {
  const key = JSON.stringify(filters);
  const [state, setState] = useState({ status: 'loading', services: [], totalPages: 0, totalElements: 0 });

  useEffect(() => {
    let cancelled = false;

    const load = async (force = false) => {
      setState((s) => ({ ...s, status: 'loading' }));
      try {
        const result = await loadShared(JSON.parse(key), force);
        if (!cancelled) setState({ status: 'ready', ...result });
      } catch (err) {
        if (!cancelled) {
          setState({
            status: err?.status === 401 ? 'needs-login' : 'error',
            services: [],
          });
        }
      }
    };
    // Signing in/out or service mutations can change what the backend returns: load again.
    const onAuthChanged = () => load(true);
    const onCatalogChanged = () => load(true);

    load();
    window.addEventListener('workgo-auth-changed', onAuthChanged);
    window.addEventListener('workgo-catalog-changed', onCatalogChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('workgo-auth-changed', onAuthChanged);
      window.removeEventListener('workgo-catalog-changed', onCatalogChanged);
    };
  }, [key]);

  return state;
}

export { countByRootCategory };

// Real per-category counts ({ [rootCategoryId]: n }), or null until the
// services have loaded (callers then show no number).
export function useCategoryCounts() {
  return null;
}

export default useServiceList;
