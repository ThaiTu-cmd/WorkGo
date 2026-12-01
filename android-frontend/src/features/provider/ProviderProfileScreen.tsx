import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { errorMessage } from '@/api/errors';
import { providerApi } from '@/api/providerApi';
import { reviewApi } from '@/api/reviewApi';
import { useServices } from '@/features/catalog/hooks';
import { ServiceCardView } from '@/features/catalog/ServiceCardView';
import { useT } from '@/i18n';
import { Button, Card, ErrorState, Screen, SkeletonList } from '@/ui';

export function ProviderProfileScreen({ providerId }: { providerId: string }) {
  const t = useT();
  const router = useRouter();
  const profile = useQuery({ queryKey: ['providerProfile', providerId], enabled: !!providerId,
    queryFn: async () => (await providerApi.getProvider(providerId)).result });
  const services = useServices();
  const reviews = useQuery({ queryKey: ['providerReviews', providerId], enabled: !!providerId,
    queryFn: async () => (await reviewApi.getProviderReviews(providerId)).result });
  if (profile.isPending) return <Screen><SkeletonList count={2} height={90} /></Screen>;
  if (profile.isError || !profile.data) return <Screen><ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} /></Screen>;
  const provider = profile.data;
  const offered = (services.data ?? []).filter(item => item.providerId === providerId);
  return <Screen onRefresh={() => { void profile.refetch(); void services.refetch(); void reviews.refetch(); }}
    refreshing={profile.isRefetching || services.isRefetching || reviews.isRefetching}>
    <Card>
      <Text>{provider.businessName}</Text>
      <Text>{provider.verificationStatus}</Text>
      {provider.bio ? <Text>{provider.bio}</Text> : null}
      {provider.userId ? <Button title={t('chat.nhan_tin')} onPress={() => router.push({ pathname: '/chat/[id]',
        params: { participantId: provider.userId!, participantName: provider.businessName ?? '', contextType: 'GENERAL' } })} /> : null}
    </Card>
    <Text>{t('providerProfile.services')}</Text>
    {services.isError ? <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} /> : null}
    {offered.map(item => <ServiceCardView key={item.serviceId} service={item} onPress={() => router.push({ pathname: '/service/[id]', params: { id: item.serviceId } })} />)}
    {!services.isPending && !services.isError && !offered.length ? <Text>{t('providerProfile.no_services')}</Text> : null}
    <Text>{t('providerProfile.reviews')}</Text>
    {reviews.isError ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
    {reviews.data?.ratingCount ? <Text>{reviews.data.ratingAvg.toFixed(1)} / 5 ({reviews.data.ratingCount})</Text> : null}
    {(reviews.data?.reviews?.data ?? []).map(row => <Card key={row.reviewId}>
      <Text>{'★'.repeat(Math.min(5, Math.max(0, row.rating)))}</Text>
      {row.comment ? <Text>{row.comment}</Text> : null}
    </Card>)}
    {!reviews.isPending && !reviews.isError && !reviews.data?.ratingCount ? <Text>{t('providerProfile.no_reviews')}</Text> : null}
  </Screen>;
}
