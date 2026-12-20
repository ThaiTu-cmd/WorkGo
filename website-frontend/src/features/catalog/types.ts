// Kieu du lieu cua thẻ / chi tiet dich vu, khop voi cac mapper trong src/marketplace/api/adapters.js.

export type ExecutionType = "DIGITAL" | "ONSITE" | string;

export interface RootCategory {
  categoryId: string;
  name: string;
  slug: string;
  description?: string | null;
  children?: { categoryId: string; name: string; slug: string }[];
}

export interface CategoryNode {
  categoryId: string;
  name: string;
  slug: string;
  parent: string | null;
  rootCategoryId: string;
  rootCategorySlug: string;
  rootCategoryName: string;
  displayName: string;
}

export interface ProviderView {
  providerId: string | null;
  name: string;
  avatar: string;
  isVerified: boolean;
  bio: string;
  userId: string | null;
  headline: string | null;
  serviceArea: string | null;
  yearsOfExperience: number | null;
  ratingAvg: number | null;
  ratingCount: number | null;
  completedOrderCount: number | null;
  joinedAt: string | null;
  acceptingOrders: boolean | null;
  source: "real" | "missing";
}

export interface ServiceCardData {
  serviceId: string;
  providerId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  executionType: ExecutionType;
  coverImage: string;
  imageSource: "real" | "placeholder";
  provider: ProviderView;
  avgRating: number;
  reviewCount: number;
  orderCount: number;
  basePrice: number;
}

export interface PackageView {
  id: string;
  tier: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  deliveryDays: number | null;
  durationMinute: number | null;
  revisionLimit: number | null;
}

export interface AddonView {
  id: string;
  name: string;
  description: string;
  price: number;
}

export interface MediaView {
  id: string;
  url: string;
  mediaType?: string;
  isCover: boolean;
  alt: string;
  source?: "real" | "placeholder";
}

export interface ReviewView {
  id: string;
  author: string;
  rating: number;
  comment: string;
  date: string;
}

export interface ServiceDetailData {
  serviceId: string;
  providerId: string;
  categoryId: string;
  categorySlug: string | null;
  categoryName: string;
  rootCategorySlug: string | null;
  title: string;
  description: string;
  executionType: ExecutionType;
  status: string;
  currency: string;
  coverImage: string;
  imageSource: "real" | "placeholder";
  basePrice: number;
  provider: ProviderView;
  avgRating: number | null;
  reviewCount: number;
  orderCount: number;
  mediaList: MediaView[];
  packages: PackageView[];
  addons: AddonView[];
  reviews: ReviewView[];
  memberSince: number | null;
  faqs: { q: string; a: string }[];
}
