import { useLocalSearchParams, useRouter } from 'expo-router';

import { DisputeDetailScreen } from '@/features/trust/DisputeDetailScreen';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';

export default function DisputeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { claims } = useAuth();
  if (!claims?.userId) return <LoginRequired />;
  return <DisputeDetailScreen disputeId={id} onBack={() => router.back()} />;
}
