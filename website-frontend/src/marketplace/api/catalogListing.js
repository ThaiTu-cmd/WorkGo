import { catalogApi } from './catalogApi.js';
import { pageItems } from './adapters.js';
import { flattenCategoryTree } from '../utils/categoryTree.js';

export const EXECUTION_TYPES = ['DIGITAL', 'ONSITE'];

// Root categories plus their direct children.
export { flattenCategoryTree as flattenCategories };

// One published page plus category lookups and the server's pagination totals.
export async function listPublishedServices({ executionTypes = EXECUTION_TYPES, api = catalogApi, ...filters } = {}) {
  const roots = pageItems(await api.getRootCategories());
  const categories = flattenCategoryTree(roots);

  const res = await api.listServices({ page: 0, size: 12, sort: 'POPULAR', ...(executionTypes.length === 1 ? { executionType: executionTypes[0] } : {}), ...filters });
  const services = pageItems(res).filter(s => executionTypes.includes(s.executionType));
  return { services, categories, totalPages: res?.result?.totalPages ?? 0,
    totalElements: res?.result?.totalElements ?? services.length, currentPage: res?.result?.currentPage ?? 0 };
}

// Number of listed services per root category id (cards carry rootCategoryId).
export const countByRootCategory = (services = []) =>
  services.reduce((acc, s) => {
    if (s.rootCategoryId) acc[s.rootCategoryId] = (acc[s.rootCategoryId] || 0) + 1;
    return acc;
  }, {});

export default listPublishedServices;
