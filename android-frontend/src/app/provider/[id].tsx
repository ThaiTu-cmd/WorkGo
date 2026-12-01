import { useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { ProviderProfileScreen } from '@/features/provider/ProviderProfileScreen';

export default function ProviderProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { claims } = useAuth();
  return claims?.userId ? <ProviderProfileScreen providerId={id} /> : <LoginRequired />;
}
