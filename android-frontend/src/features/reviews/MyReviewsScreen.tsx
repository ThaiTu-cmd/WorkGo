import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text } from 'react-native';

import { reviewApi } from '@/api/reviewApi';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Button, Card, ErrorState, Screen } from '@/ui';

export function MyReviewsScreen() {
  const t = useT();
  const router = useRouter();
  const { status } = useAuth();
  const [page, setPage] = React.useState(0);
  const reviews = useQuery({ queryKey: ['myReviews', page], enabled: status === 'signedIn',
    queryFn: async () => (await reviewApi.getMyReviews(undefined, page, 10)).result });
  if (status === 'guest') return <LoginRequired />;
  return <Screen>
    <Text accessibilityRole="header">{t('reviews.myReviews')}</Text>
    {reviews.error ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
    {!reviews.isPending && reviews.data?.data.length === 0 ? <Text>{t('reviews.noMyReviews')}</Text> : null}
    {(reviews.data?.data ?? []).map(review => <Card key={review.reviewId}>
      <Text>{review.rating}/5 · {review.isPublished ? t('reviews.published') : t('reviews.waitingPublication')}</Text>
      <Text>{review.comment || '—'}</Text>
      <Button title={t('reviews.openOrder')} variant="secondary" onPress={() => router.push({ pathname: '/orders/[id]', params: { id: review.orderId, role: review.direction === 'PROVIDER_TO_CLIENT' ? 'PROVIDER' : 'CLIENT' } })} />
    </Card>)}
    {(reviews.data?.totalPages ?? 0) > 1 ? <Card><Button title={t('reviews.previousPage')} variant="secondary" disabled={page === 0} onPress={() => setPage(p => p - 1)} /><Text>{page + 1}/{reviews.data?.totalPages}</Text><Button title={t('reviews.nextPage')} variant="secondary" disabled={page + 1 >= (reviews.data?.totalPages ?? 0)} onPress={() => setPage(p => p + 1)} /></Card> : null}
  </Screen>;
}
