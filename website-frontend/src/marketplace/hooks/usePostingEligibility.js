import { useCallback, useEffect, useRef, useState } from 'react';
import { authApi } from '../api/authApi';
import { getAccessToken } from '../api/axiosClient';
import { useAuthToken } from './useAuthToken';
import { mayCreatePost, mayPublishService } from '../utils/postingEligibility';

export function usePostingEligibility(asProvider = false) {
  const token = useAuthToken();
  const [snapshot, setSnapshot] = useState(null);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const capturedToken = getAccessToken();
    if (!capturedToken) return null;
    const version = ++request.current;
    try {
      const res = await authApi.getPostingEligibility(asProvider);
      if (version !== request.current || capturedToken !== getAccessToken()) return null;
      if (!res?.result?.personal?.userId) throw new Error('Missing eligibility response');
      setSnapshot({ token: capturedToken, status: 'ready', data: res.result });
      return res.result;
    } catch (error) {
      if (version === request.current && capturedToken === getAccessToken()) {
        setSnapshot({ token: capturedToken, status: 'error', data: null });
      }
      throw error;
    }
  }, [asProvider]);

  useEffect(() => {
    if (token) reload().catch(() => {});
    return () => { request.current++; };
  }, [token, reload]);

  const current = snapshot?.token === token ? snapshot : null;
  const status = !token ? 'login' : current?.status ?? 'loading';
  const data = current?.data ?? null;
  return {
    status, data, reload,
    canCreate: status === 'ready' && mayCreatePost(data, asProvider),
    canPublish: status === 'ready' && mayPublishService(data),
  };
}
