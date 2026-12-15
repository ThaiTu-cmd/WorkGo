import { useEffect, useState } from 'react';
import { catalogApi } from '../api/catalogApi.js';
import { providerApi } from '../api/providerApi.js';
import { trustApi } from '../api/trustApi.js';
import { pageItems, toServiceDetail } from '../api/adapters.js';
import { buildCategoryLookup, resolveCategoryNode } from '../utils/categoryTree.js';

// One service from catalog-service plus its packages / add-ons / media,
// the category name and the provider profile (identity-service).
// status: 'loading' | 'ready' | 'needs-login' | 'not-found' | 'error'
export function useServiceDetail(serviceId) {
  const [state, setState] = useState({ status: 'loading', service: null });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!serviceId) return setState({ status: 'not-found', service: null });
      setState({ status: 'loading', service: null });
      try {
        const serviceRes = await catalogApi.getService(serviceId);
        const service = serviceRes?.result;
        if (!service) throw Object.assign(new Error('not found'), { status: 404 });

        // Side data is optional: a failure there should not hide the service.
        const optional = (p) => p.catch(() => null);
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
        if (cancelled) return;
        const { byId: categoryById } = buildCategoryLookup(pageItems(rootsRes));
        setState({
          status: 'ready',
          service: { ...toServiceDetail({
            service,
            packages: pageItems(packages),
            addons: pageItems(addons),
            medias: pageItems(medias),
            category: resolveCategoryNode(categoryById, service.categoryId, category?.result ?? null),
            provider: provider?.result ?? null,
            reviewSummary: reviewRes?.result ?? null,
          }), faqs: (faqs?.result ?? []).map(row => ({ q: row.question, a: row.answer })) },
        });
      } catch (err) {
        if (cancelled) return;
        const status =
          err?.status === 401 ? 'needs-login' : err?.status === 404 || err?.status === 400 ? 'not-found' : 'error';
        setState({ status, service: null });
      }
    };

    load();
    window.addEventListener('workgo-auth-changed', load);
    return () => {
      cancelled = true;
      window.removeEventListener('workgo-auth-changed', load);
    };
  }, [serviceId]);

  return state;
}

export default useServiceDetail;
