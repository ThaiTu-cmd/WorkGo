import { useQuery } from '@tanstack/react-query';

import { authApi, type PostingEligibilityDto } from '@/api/authApi';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';

import { mayCreatePost, mayPublishService } from './postingEligibility';

export type PostingEligibilityStatus = 'login' | 'loading' | 'error' | 'ready';

export type PostingEligibilityState = {
  status: PostingEligibilityStatus;
  data: PostingEligibilityDto | null;
  canCreate: boolean;
  canPublish: boolean;
  reload: () => Promise<PostingEligibilityDto | null>;
};

export function usePostingEligibility(asProvider = false): PostingEligibilityState {
  const { status: authStatus, claims } = useAuth();
  const userId = claims?.userId;
  const signedIn = authStatus === 'signedIn' && Boolean(userId);

  const query = useQuery({
    queryKey: qk.postingEligibility(asProvider, userId),
    enabled: signedIn,
    retry: false,
    queryFn: async () => {
      const res = await authApi.getPostingEligibility(asProvider);
      const result = res?.result;
      if (!result?.personal?.userId) throw new Error('Missing eligibility response');
      return result;
    },
  });

  const status: PostingEligibilityStatus = !signedIn
    ? 'login'
    : query.isError
      ? 'error'
      : query.isSuccess && query.data
        ? 'ready'
        : 'loading';

  const data = status === 'ready' ? (query.data ?? null) : null;

  const reload = async () => {
    if (!signedIn) return null;
    const fresh = await query.refetch();
    if (fresh.error) throw fresh.error;
    return fresh.data ?? null;
  };

  return {
    status,
    data,
    reload,
    canCreate: status === 'ready' && mayCreatePost(data, asProvider),
    canPublish: status === 'ready' && mayPublishService(data),
  };
}
