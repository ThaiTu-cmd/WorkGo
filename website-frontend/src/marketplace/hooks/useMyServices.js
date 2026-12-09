import { useCallback, useEffect, useState } from 'react';
import { catalogApi, isNotProvider } from '../api/catalogApi.js';
import { getAccessToken } from '../api/axiosClient.js';
import { pageItems, toMyServiceRow, toRowStatus, toServiceStatus } from '../api/adapters.js';
import { buildCategoryLookup, resolveCategoryNode } from '../utils/categoryTree.js';

// The signed-in provider's services (GET /catalog/services/my-services),
// each joined with its packages (price range) and category name.
// status: 'loading' | 'ready' | 'needs-login' | 'forbidden' | 'error'
export function useMyServices() {
  const [state, setState] = useState({ status: 'loading', services: [] });

  const load = useCallback(async () => {
    if (!getAccessToken()) return setState({ status: 'needs-login', services: [] });
    setState((s) => ({ ...s, status: 'loading' }));
    try {
      const services = pageItems(await catalogApi.getMyServices());
      const optional = (p) => p.catch(() => null);
      const [packageLists, rootsRes] = await Promise.all([
        Promise.all(services.map((s) => optional(catalogApi.getPackages(s.serviceId)))),
        optional(catalogApi.getRootCategories()),
      ]);
      const { byId: lookupById } = buildCategoryLookup(pageItems(rootsRes));
      const missingIds = [...new Set(services.map((s) => s.categoryId).filter((id) => id && !lookupById[id]))];
      const fetchedMissing = missingIds.length > 0
        ? await Promise.all(missingIds.map((id) => optional(catalogApi.getCategoryById(id))))
        : [];
      const fallbackById = Object.fromEntries(
        fetchedMissing.filter((c) => c?.result).map((c) => [c.result.categoryId, c.result])
      );
      setState({
        status: 'ready',
        services: services.map((s, i) =>
          toMyServiceRow(
            s,
            pageItems(packageLists[i]),
            resolveCategoryNode(lookupById, s.categoryId, fallbackById[s.categoryId] ?? null)
          )
        ),
      });
    } catch (err) {
      const status = err?.status === 401 ? 'needs-login' : isNotProvider(err) ? 'forbidden' : 'error';
      setState({ status, services: [] });
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener('workgo-auth-changed', load);
    return () => window.removeEventListener('workgo-auth-changed', load);
  }, [load]);

  const deleteService = useCallback(async (serviceId) => {
    await catalogApi.deleteService(serviceId);
    setState((s) => ({ ...s, services: s.services.filter((x) => x.serviceId !== serviceId) }));
  }, []);

  // rowStatus: 'ACTIVE' | 'PAUSED' | 'DRAFT'. Optimistic; rolls back on failure.
  const setStatus = useCallback(async (serviceId, rowStatus) => {
    let previous;
    setState((s) => ({
      ...s,
      services: s.services.map((x) => {
        if (x.serviceId !== serviceId) return x;
        previous = x.status;
        return { ...x, status: rowStatus };
      }),
    }));
    try {
      const res = await catalogApi.setServiceStatus(serviceId, toServiceStatus(rowStatus));
      const saved = res?.result?.status;
      if (saved) {
        setState((s) => ({
          ...s,
          services: s.services.map((x) => (x.serviceId === serviceId ? { ...x, status: toRowStatus(saved) } : x)),
        }));
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        services: s.services.map((x) => (x.serviceId === serviceId ? { ...x, status: previous } : x)),
      }));
      throw err;
    }
  }, []);

  return { ...state, reload: load, deleteService, setStatus };
}

export default useMyServices;
