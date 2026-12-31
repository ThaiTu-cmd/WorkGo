import { clientMessage } from '../i18n/clientMessages.js';
import axiosClient, { ApiError, getAccessToken, getSessionGeneration, setAccessToken, adoptAccessToken, refreshSession } from './axiosClient.js';
import { decodeToken } from '../utils/jwt.js';

export { splitFullName, joinFullName } from './adapters.js';

// identity-service via gateway (/api/v1/identity/**). token/registration/logout are public.
export const authApi = {
  login: async (userName, password) => {
    setAccessToken(null);
    const res = await axiosClient.post('/identity/auth/token', { userName, password });
    const token = res?.result?.token;
    if (!token) throw new Error(clientMessage('c22b27a9a2f'));
    adoptAccessToken(token);
    return token;
  },

  // Refreshes authTime for the currently signed-in account without clearing the
  // active token on a wrong password or changing sessionGeneration.
  reauthenticate: async (userName, password) => {
    const generation = getSessionGeneration();
    let res;
    try {
      res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-WorkGo-Session': generation,
        },
        body: JSON.stringify({ userName, password }),
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ApiError(0, null);
    }
    const contentType = res.headers.get('content-type') || '';
    const body = await res.json().catch(() => null);
    if (generation !== getSessionGeneration()) {
      throw new ApiError(401, { code: 'SESSION_CHANGED', message: 'Session changed' });
    }
    if (!res.ok) {
      throw new ApiError(res.status, body, contentType);
    }
    const token = body?.result?.token;
    if (!token) throw new Error(clientMessage('c22b27a9a2f'));
    const sub = decodeToken(token)?.sub;
    if (userName && sub !== userName) {
      throw new ApiError(403, { code: 'ACCOUNT_MISMATCH', message: 'Authenticated account mismatch' });
    }
    adoptAccessToken(token);
    return token;
  },

  // body: { firstName, lastName, userName, password, email, phone }
  register: (body) => axiosClient.post('/identity/users/registration', body),

  introspect: (token) => axiosClient.post('/identity/auth/introspect', { token }),

  refresh: refreshSession,

  logout: async () => {
    const token = getAccessToken();
    const generation = getSessionGeneration();
    setAccessToken(null);
    try {
      await axiosClient.post('/identity/auth/logout', { token }, { headers: { 'X-WorkGo-Session': generation } });
    } catch {
      // token already dropped locally; server-side invalidation is best effort
    }
  },

  getMyInfo: () => axiosClient.get('/identity/users/myInfo'),
  getPostingEligibility: (provider = false) =>
    axiosClient.get('/identity/users/myInfo/posting-eligibility', { params: { provider } }),
  requestEmailChallenge: (email, verifyEmail = false) => axiosClient.post(`/identity/auth/${verifyEmail ? 'email-verification' : 'password-reset'}/request`, { email }),
  confirmEmailChallenge: (challengeId, code, newPassword, verifyEmail = false) => axiosClient.post(`/identity/auth/${verifyEmail ? 'email-verification' : 'password-reset'}/confirm`, { challengeId, code, newPassword }),
  // Cong khai: bo token cu de khong bi 401 oan.
  requestRegistrationCode: (email) => axiosClient.post('/identity/auth/registration-verification/request', { email }, { skipAuth: true }),
  confirmRegistrationCode: (challengeId, code) => axiosClient.post('/identity/auth/registration-verification/confirm', { challengeId, code }, { skipAuth: true }),
  changePassword: (currentPassword, newPassword) =>
    axiosClient.post('/identity/auth/password', { currentPassword, newPassword }),

  // Partial update of the signed-in user (user taken from the token):
  // body { firstName, lastName, email, phone, avatarUrl } — null fields are left as is.
  updateMyInfo: (body) => axiosClient.put('/identity/users/myInfo', body),
  getPublicUserProfile: (userId) => axiosClient.get(`/identity/users/${encodeURIComponent(userId)}/public-profile`),
  uploadProfileMedia: (file, context = 'USER_AVATAR') => {
    const form = new FormData();
    form.append('file', file);
    return axiosClient.post('/identity/profile-media/upload', form, { params: { context } });
  },
};

export const identityMediaUrl = (url) => typeof url === 'string' && /^\/api\/v1\/identity\/profile-media\/[0-9a-f-]+\/content$/i.test(url) ? url : '';

export default authApi;
