import { http } from './client';
import type { ApiResponse, ProviderProfileDto } from './types';

export type SkillDto = { skillId: string; name: string; slug: string; description?: string | null };
export type ProviderSkillDto = { skillId: string; name: string; slug: string; level: string };
export type PortfolioItemDto = { portfolioItemId: string; providerProfileId: string; categoryId?: string | null;
  title: string; description?: string | null; coverUrl?: string | null; mediaUrlsJson?: string | null;
  projectUrl?: string | null; completedDate?: string | null; status: 'DRAFT' | 'PUBLISHED' };
export type PortfolioBody = { categoryId?: string | null; title: string; description?: string | null; coverUrl?: string | null;
  mediaUrls?: string[]; projectUrl?: string | null; completedDate?: string | null; status?: 'DRAFT' | 'PUBLISHED' };
export type ProviderProfileUpdate = Partial<Pick<ProviderProfileDto, 'businessName' | 'bio' | 'headline' | 'coverUrl' | 'serviceArea' |
  'yearsOfExperience' | 'languages' | 'workingHours' | 'certificationsJson' | 'isAcceptingOrders'>>;

// identity-service provider profiles. providerId = providerProfileId
// (the same id catalog-service stores as ServiceResponse.providerId).
export const providerApi = {
  // Public provider profile; owner actions below require a token.
  getProvider: (providerId: string) => http.get<ApiResponse<ProviderProfileDto>>(`/identity/providers/${providerId}`),

  getMyProfile: () => http.get<ApiResponse<ProviderProfileDto>>('/identity/providers/myProfile'),
  getSkills: () => http.get<ApiResponse<SkillDto[]>>('/identity/skills'),
  getProviderSkills: (providerId: string) => http.get<ApiResponse<ProviderSkillDto[]>>(`/identity/providers/${encodeURIComponent(providerId)}/skills`),
  saveMySkills: (selected: { skillId: string; level: string }[]) =>
    http.put<ApiResponse<ProviderSkillDto[]>>('/identity/providers/myProfile/skills', selected),
  getPortfolio: (providerId: string) => http.get<ApiResponse<PortfolioItemDto[]>>(`/identity/providers/${encodeURIComponent(providerId)}/portfolio`),
  getMyPortfolio: () => http.get<ApiResponse<PortfolioItemDto[]>>('/identity/providers/myProfile/portfolio'),
  createPortfolio: (body: PortfolioBody) => http.post<ApiResponse<PortfolioItemDto>>('/identity/providers/myProfile/portfolio', body),
  updatePortfolio: (itemId: string, body: PortfolioBody) => http.put<ApiResponse<PortfolioItemDto>>(`/identity/providers/myProfile/portfolio/${encodeURIComponent(itemId)}`, body),
  deletePortfolio: (itemId: string) => http.delete<ApiResponse<void>>(`/identity/providers/myProfile/portfolio/${encodeURIComponent(itemId)}`),

  // Creates a PENDING profile; an admin must set it VERIFIED before the user
  // gets the PROVIDER role (picked up by refreshing the token).
  createProfile: (body: { providerType: 'INDIVIDUAL' | 'COMPANY'; businessName: string; bio: string }) =>
    http.post<ApiResponse<ProviderProfileDto>>('/identity/providers', body),

  updateMyProfile: (body: ProviderProfileUpdate) =>
    http.put<ApiResponse<ProviderProfileDto>>('/identity/providers/myProfile', body),
};
