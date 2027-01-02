import { http } from './client';
import type { ApiResponse } from './types';
import { translate } from '@/i18n';
import { imageFormData } from '@/lib/image';

export type UserDto = {
  userId: string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  city?: string | null;
  languages?: string | null;
  createdAt?: string | null;
  status?: string | null;
  roles?: { roleName: string }[];
};

export type PublicUserProfileDto = Pick<UserDto, 'userId' | 'userName' | 'firstName' | 'lastName' | 'avatarUrl' | 'bio' | 'city' | 'languages' | 'createdAt'>;
export type ProfileMediaDto = { mediaId: string; url: string; context: string; status: string };

export type PostingEligibilityDto = {
  personal: { userId: string; profileComplete: boolean };
  provider: { mayReceiveNewOrders: boolean; reasons?: string[] } | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  financiallyRestricted: boolean;
};

export type RegisterBody = {
  firstName: string;
  lastName: string;
  userName: string;
  password: string;
  email: string;
  phone: string;
};

export type RegisterResult = UserDto & { emailVerificationRequired?: boolean };

export type AuthTokens = { token: string; refreshToken: string; expiresAt: string; rotationPending?: boolean };
type TokenResult = ApiResponse<Partial<AuthTokens> & { authenticated?: boolean }>;

function tokenOf(res: TokenResult | null): AuthTokens {
  const token = res?.result?.token;
  const refreshToken = res?.result?.refreshToken;
  const expiresAt = res?.result?.expiresAt;
  if (res?.code !== 1000 || res.result?.authenticated !== true || !token
      || !refreshToken || !/^[A-Za-z0-9_-]{43}$/.test(refreshToken) || !expiresAt || !Number.isFinite(Date.parse(expiresAt))) {
    throw new Error(translate('authApi.khong_nhan_duoc_token_tu'));
  }
  return { token, refreshToken, expiresAt };
}

// identity-service via gateway (/api/v1/identity/**). token/registration/logout/refresh are public.
// Unlike the web client, nothing here stores the token: AuthProvider owns the session.
export const authApi = {
  startGoogle: (challenge: string, locale: string) => http.post<ApiResponse<{ flowId: string; authorizationUrl: string }>>('/identity/auth/google/start', { challenge, locale, channel: 'ANDROID' }),
  completeGoogle: (flowId: string, ticket: string, verifier: string) => http.post<TokenResult>('/identity/auth/google/exchange', { flowId, ticket, verifier }).then(tokenOf),
  login: async (userName: string, password: string): Promise<AuthTokens> =>
    tokenOf(await http.post<TokenResult>('/identity/auth/token', { userName, password })),

  register: (body: RegisterBody) => http.post<ApiResponse<RegisterResult>>('/identity/users/registration', body),

  // Registration email code (public). The backend does not send a code by itself: request it once after sign-up.
  requestRegistrationVerification: (email: string) =>
    http.post<ApiResponse<{ challengeId: string; expiresAt: string; resendAfterSeconds: number }>>('/identity/auth/registration-verification/request', { email }),
  confirmRegistrationVerification: (challengeId: string, code: string) =>
    http.post<ApiResponse<void>>('/identity/auth/registration-verification/confirm', { challengeId, code }),

  requestSecuritySupport: (body: { contact: string; description: string }) =>
    http.post<ApiResponse<{ id: string; status: string }>>('/identity/support/security-access', body),

  logout: async (token: string | null, refreshToken: string | null): Promise<void> => {
    try {
      await http.post('/identity/auth/logout', { token, refreshToken });
    } catch {
      // token already dropped locally; server-side invalidation is best effort
    }
  },

  refresh: async (refreshToken: string): Promise<AuthTokens> =>
    tokenOf(await http.post<TokenResult>('/identity/auth/refresh', { refreshToken, requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}` })),

  getMyInfo: () => http.get<ApiResponse<UserDto>>('/identity/users/myInfo'),
  getPostingEligibility: (provider = false) =>
    http.get<ApiResponse<PostingEligibilityDto>>('/identity/users/myInfo/posting-eligibility', { params: { provider } }),
  requestEmailChallenge: (email: string, verifyEmail = false) => http.post<ApiResponse<{ challengeId: string; expiresAt: string; resendAfterSeconds: number }>>(`/identity/auth/${verifyEmail ? 'email-verification' : 'password-reset'}/request`, { email }),
  confirmEmailChallenge: (challengeId: string, code: string, newPassword: string, verifyEmail = false) => http.post<ApiResponse<void>>(`/identity/auth/${verifyEmail ? 'email-verification' : 'password-reset'}/confirm`, { challengeId, code, newPassword }),
  changePassword: (currentPassword: string, newPassword: string) =>
    http.post<ApiResponse<void>>('/identity/auth/password', { currentPassword, newPassword }),

  getPublicUserProfile: (userId: string) =>
    http.get<ApiResponse<PublicUserProfileDto>>(`/identity/users/${encodeURIComponent(userId)}/public-profile`),

  uploadProfileMedia: async (uri: string, context: 'USER_AVATAR' | 'PROVIDER_COVER' | 'PORTFOLIO_MEDIA') =>
    http.post<ApiResponse<ProfileMediaDto>>('/identity/profile-media/upload', await imageFormData(uri), { params: { context } }),

  // Partial update of the signed-in user: null fields are left as is.
  updateMyInfo: (body: Partial<Pick<UserDto, 'firstName' | 'lastName' | 'email' | 'phone' | 'avatarUrl' | 'bio' | 'dateOfBirth' | 'gender' | 'city' | 'languages'>>) =>
    http.put<ApiResponse<UserDto>>('/identity/users/myInfo', body),
};
