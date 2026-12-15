import { useLocalSearchParams } from 'expo-router';

import { ProviderProfileScreen } from '@/features/provider/ProviderProfileScreen';

export default function ProviderProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProviderProfileScreen providerId={id} />;
}
