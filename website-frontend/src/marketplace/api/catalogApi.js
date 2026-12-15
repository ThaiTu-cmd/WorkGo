import { clientMessage } from '../i18n/clientMessages.js';
import axiosClient, { FORBIDDEN_CODES } from './axiosClient.js';
import { optimizeImageFile } from './imageOptimize.js';

// catalog-service via gateway: /api/v1/catalog/** (requires a Bearer token).
export const catalogApi = {
  getRootCategories: (page = 0, size = 50) =>
    axiosClient.get('/catalog/categories/roots', { params: { page, size } }),

  getCategoryById: (categoryId) => axiosClient.get(`/catalog/categories/${categoryId}`),

  getChildCategories: (parentId, page = 0, size = 50) =>
    axiosClient.get(`/catalog/categories/${parentId}/children`, { params: { page, size } }),

  getService: (serviceId) => axiosClient.get(`/catalog/services/${serviceId}`),
  getFaqs: (id) => axiosClient.get(`/catalog/services/${id}/faqs`),
  saveFaqs: (id, rows) => axiosClient.put(`/catalog/services/${id}/faqs`, rows),
  getSavedServices: (page = 0, size = 12) => axiosClient.get('/catalog/services/saved', { params: { page, size } }),
  isSaved: (id) => axiosClient.get(`/catalog/services/${id}/saved`),
  saveService: (id, saved) => axiosClient.put(`/catalog/services/${id}/saved`, { saved }),
  blockSlot: (id, blocked, expectedVersion) => axiosClient.put(`/catalog/slots/${id}/block`, { blocked, expectedVersion }),

  // PUBLISHED services; every filter is optional.
  /** @param {{ keyword?: string, categoryId?: string, providerId?: string, executionType?: string, minPrice?: number, maxPrice?: number, minRating?: number, maxDeliveryDays?: number, verifiedOnly?: boolean, sort?: string, page?: number, size?: number }} [filters] */
  listServices: ({ keyword, categoryId, providerId, executionType, minPrice, maxPrice, minRating, maxDeliveryDays, verifiedOnly, sort, page = 0, size = 12 } = {}) => {
    const params = { page, size };
    if (keyword) params.keyword = keyword;
    if (categoryId) params.categoryId = categoryId;
    if (providerId) params.providerId = providerId;
    if (executionType) params.executionType = executionType;
    if (minPrice !== undefined && minPrice !== null) params.minPrice = minPrice;
    if (maxPrice !== undefined && maxPrice !== null) params.maxPrice = maxPrice;
    if (sort) params.sort = sort;
    if (minRating != null) params.minRating = minRating;
    if (maxDeliveryDays != null) params.maxDeliveryDays = maxDeliveryDays;
    if (verifiedOnly) params.verifiedOnly = true;
    return axiosClient.get('/catalog/services', { params });
  },

  getMyServices: (page = 0, size = 50) =>
    axiosClient.get('/catalog/services/my-services', { params: { page, size } }),

  // body: { categoryId, executionType, title, slug, description, basePrice, currency }
  createService: (body) => axiosClient.post('/catalog/services', body),

  // body: { categoryId, executionType, title, slug, description, currency, basePrice, status }
  updateService: (serviceId, body) => axiosClient.put(`/catalog/services/${serviceId}`, body),

  deleteService: (serviceId) => axiosClient.delete(`/catalog/services/${serviceId}`),

  // status: 'DRAFT' | 'PUBLISHED' | 'PAUSED' | 'ARCHIVED'.
  setServiceStatus: (serviceId, status) =>
    axiosClient.patch(`/catalog/services/${serviceId}/status`, { status }),

  // Packages
  createPackage: (serviceId, body) => axiosClient.post(`/catalog/packages/services/${serviceId}`, body),
  getPackages: (serviceId, page = 0, size = 20) =>
    axiosClient.get(`/catalog/packages/services/${serviceId}`, { params: { page, size } }),
  getPackage: (packageId) => axiosClient.get(`/catalog/packages/${packageId}`),
  updatePackage: (packageId, body) => axiosClient.put(`/catalog/packages/${packageId}`, body),
  deletePackage: (packageId) => axiosClient.delete(`/catalog/packages/${packageId}`),

  // Add-ons
  createAddon: (serviceId, body) => axiosClient.post(`/catalog/addons/service/${serviceId}`, body),
  getAddons: (serviceId, page = 0, size = 20) =>
    axiosClient.get(`/catalog/addons/service/${serviceId}`, { params: { page, size } }),
  getAddon: (addonId) => axiosClient.get(`/catalog/addons/${addonId}`),
  updateAddon: (addonId, body) => axiosClient.put(`/catalog/addons/${addonId}`, body),
  deleteAddon: (addonId) => axiosClient.delete(`/catalog/addons/${addonId}`),

  // Service Media
  uploadMedia: async (serviceId, file, cover = false) => {
    const prepared = await optimizeImageFile(file);
    const body = new FormData();
    body.append('file', prepared);
    return axiosClient.post(`/catalog/medias/services/${serviceId}/upload`, body, { params: { cover } });
  },
  createMedia: (serviceId, body) => axiosClient.post(`/catalog/medias/services/${serviceId}`, body),
  getMedias: (serviceId, page = 0, size = 20) =>
    axiosClient.get(`/catalog/medias/services/${serviceId}`, { params: { page, size } }),
  getMedia: (serviceMediaId) => axiosClient.get(`/catalog/medias/${serviceMediaId}`),
  updateMedia: (serviceMediaId, body) => axiosClient.put(`/catalog/medias/${serviceMediaId}`, body),
  deleteMedia: async (serviceMediaId) => {
    try {
      return await axiosClient.delete(`/catalog/medias/${serviceMediaId}`);
    } catch (err) {
      if (err?.status !== 404 || Number(err.code) !== 1016) throw err;
    }
  },
};

// catalog-service codes for rules, slots, service status and ownership.
const CATALOG_MESSAGES = {
  get 2901(){ return clientMessage('ccdfee2a3fd'); },
  get 2902(){ return clientMessage('caed725cdd6'); },
  get 2903(){ return clientMessage('cc8001fb2a5'); },
  get 1017(){ return clientMessage('c9856e2af27'); },
  get 1021(){ return clientMessage('c02182aa11c'); },
  get 1022(){ return clientMessage('c51d3831ed3'); },
  get 1024(){ return clientMessage('c0071e68cb2'); },
  get 1025(){ return clientMessage('c7706b2c904'); },
  get 1026(){ return clientMessage('ce9ba3a7aca'); },
  get 1027(){ return clientMessage('c8db60be860'); },
  get 1028(){ return clientMessage('caab93ca7f5'); },
};

export const catalogErrorMessage = (err) =>
  (err?.code !== undefined && CATALOG_MESSAGES[err.code]) || err?.message || clientMessage('c3f9caee91b');

export const isStoredCatalogMedia = (url) => typeof url === 'string' && /^\/medias\/[^/]+\/content$/.test(url);
export const isStoredMediaRecord = (media) => Boolean(media?.sha256 || media?.sizeBytes || isStoredCatalogMedia(media?.url));
export const catalogMediaUrl = (url) => isStoredCatalogMedia(url) ? `/api/v1/catalog${url}` : url;

// 403 also means "not the owner of this service" (1025); only a missing
// role (1007, or no code) means the account is not a provider yet.
export const isNotProvider = (err) =>
  err?.status === 403 && (err.code === undefined || FORBIDDEN_CODES.includes(err.code));

export default catalogApi;
