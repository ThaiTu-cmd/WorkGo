import { useLocalSearchParams } from 'expo-router';
import { ClientPublicProfileScreen } from '@/features/account/ClientPublicProfileScreen';

export default function ClientPublicProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClientPublicProfileScreen userId={id} />;
}
