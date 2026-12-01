import { useRouter } from 'expo-router';

import { ReputationScreen } from '@/features/trust/ReputationScreen';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';

export default function ReputationRoute() {
  const router = useRouter();
  const { claims } = useAuth();
  if (!claims?.userId) return <LoginRequired />;
  return <ReputationScreen onBack={() => router.back()} />;
}
