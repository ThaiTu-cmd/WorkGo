import { useRouter } from 'expo-router';

import { DisputeCenterScreen } from '@/features/trust/DisputeCenterScreen';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { LoginRequired } from '@/auth/LoginRequired';

export default function DisputesRoute() {
  const router = useRouter();
  const { claims } = useAuth();
  if (!claims?.userId) return <LoginRequired />;
  return <DisputeCenterScreen onSelectDispute={item => router.push({ pathname: '/trust/disputes/[id]', params: { id: item.disputeId } })}
    onOpenReputation={hasRole(claims, 'PROVIDER') ? () => router.push('/provider/reputation') : undefined} />;
}
