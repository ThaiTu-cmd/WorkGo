import { http } from './client';
import { imageFormData } from '@/lib/image';
import type { AddonDto, ApiResponse, CategoryDto, ExecutionType, MediaDto, PackageDto, Paged, ServiceDto, ServiceStatus } from './types';

export type ServiceBody = {
  categoryId: string;
  executionType: ExecutionType;
  title: string;
  slug: string;
  description: string;
  basePrice: number;
  currency: string;
  status?: ServiceStatus;
};

export type PackageBody = {
  name: string;
  description?: string;
  price: number;
  currency: string;
  deliveryDay?: number | null;
  durationMinute?: number | null;
  revisionLimit?: number | null;
};

export type AddonBody = { name: string; description: string; price: number; currency: string };

// catalog-service via gateway: /api/v1/catalog/**. GETs are public, writes need a provider token.
export const catalogApi = {
  getRootCategories: (page = 0, size = 50) =>
    http.get<Paged<CategoryDto>>('/catalog/categories/roots', { params: { page, size } }),

  getCategoryById: (categoryId: string) => http.get<ApiResponse<CategoryDto>>(`/catalog/categories/${categoryId}`),

  getChildCategories: (parentId: string, page = 0, size = 50) =>
    http.get<Paged<CategoryDto>>(`/catalog/categories/${parentId}/children`, { params: { page, size } }),

  getService: (serviceId: string) => http.get<ApiResponse<ServiceDto>>(`/catalog/services/${serviceId}`),
  getFaqs: (id: string) => http.get<ApiResponse<{ question: string; answer: string }[]>>(`/catalog/services/${id}/faqs`),
  saveFaqs: (id: string, rows: { question: string; answer: string }[]) => http.put<ApiResponse<{ question: string; answer: string }[]>>(`/catalog/services/${id}/faqs`, rows),
  isSaved: (id: string) => http.get<ApiResponse<boolean>>(`/catalog/services/${id}/saved`),
  saveService: (id: string, saved: boolean) => http.put<ApiResponse<boolean>>(`/catalog/services/${id}/saved`, { saved }),
  getSavedServices: (page = 0) => http.get<Paged<ServiceDto>>('/catalog/services/saved', { params: { page, size: 12 } }),
  blockSlot: (id: string, blocked: boolean, expectedVersion?: string | null) => http.put<ApiResponse<import('./types').BookingSlotDto>>(`/catalog/slots/${id}/block`, { blocked, expectedVersion }),

  // PUBLISHED services; every filter is optional.
  listServices: ({
    categoryId,
    executionType,
    minPrice,
    maxPrice,
    providerId,
    keyword,
    sort,
    minRating,
    maxDeliveryDays,
    verifiedOnly,
    page = 0,
    size = 12,
  }: { categoryId?: string; providerId?: string; keyword?: string; sort?: 'POPULAR' | 'RATING_DESC' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST'; executionType?: ExecutionType; minPrice?: number; maxPrice?: number; minRating?: number; maxDeliveryDays?: number; verifiedOnly?: boolean; page?: number; size?: number } = {}) =>
    http.get<Paged<ServiceDto>>('/catalog/services', {
      params: { page, size, categoryId, providerId, keyword, sort, executionType, minPrice, maxPrice, minRating, maxDeliveryDays, verifiedOnly },
    }),

  getMyServices: (page = 0, size = 50) =>
    http.get<Paged<ServiceDto>>('/catalog/services/my-services', { params: { page, size } }),

  createService: (body: ServiceBody) => http.post<ApiResponse<ServiceDto>>('/catalog/services', body),

  updateService: (serviceId: string, body: Partial<ServiceBody>) => http.put<ApiResponse<ServiceDto>>(`/catalog/services/${serviceId}`, body),

  deleteService: (serviceId: string) => http.delete<ApiResponse<unknown>>(`/catalog/services/${serviceId}`),

  setServiceStatus: (serviceId: string, status: ServiceStatus) =>
    http.patch<ApiResponse<ServiceDto>>(`/catalog/services/${serviceId}/status`, { status }),

  createPackage: (serviceId: string, body: PackageBody) =>
    http.post<ApiResponse<PackageDto>>(`/catalog/packages/services/${serviceId}`, body),

  updatePackage: (packageId: string, body: PackageBody) => http.put<ApiResponse<PackageDto>>(`/catalog/packages/${packageId}`, body),

  deletePackage: (packageId: string) => http.delete<ApiResponse<void>>(`/catalog/packages/${packageId}`),

  createAddon: (serviceId: string, body: AddonBody) => http.post<ApiResponse<AddonDto>>(`/catalog/addons/service/${serviceId}`, body),

  updateAddon: (addonId: string, body: AddonBody) => http.put<ApiResponse<AddonDto>>(`/catalog/addons/${addonId}`, body),

  deleteAddon: (addonId: string) => http.delete<ApiResponse<void>>(`/catalog/addons/${addonId}`),

  uploadImage: async (serviceId: string, uri: string, cover: boolean) => {
    const body = await imageFormData(uri);
    return http.post<ApiResponse<MediaDto>>(`/catalog/medias/services/${serviceId}/upload`, body, { params: { cover } });
  },
  uploadVideo: (serviceId: string, file: { uri: string; name: string }) => {
    const body = new FormData();
    body.append('file', { uri: file.uri, name: file.name, type: 'video/mp4' } as unknown as Blob);
    return http.post<ApiResponse<MediaDto>>(`/catalog/medias/services/${serviceId}/upload`, body, { params: { cover: false } });
  },

  deleteMedia: (mediaId: string) => http.delete<ApiResponse<void>>(`/catalog/medias/${mediaId}`),

  getPackages: (serviceId: string, page = 0, size = 20) =>
    http.get<Paged<PackageDto>>(`/catalog/packages/services/${serviceId}`, { params: { page, size } }),

  getAddons: (serviceId: string, page = 0, size = 20) =>
    http.get<Paged<AddonDto>>(`/catalog/addons/service/${serviceId}`, { params: { page, size } }),

  getMedias: (serviceId: string, page = 0, size = 20) =>
    http.get<Paged<MediaDto>>(`/catalog/medias/services/${serviceId}`, { params: { page, size } }),
};
