import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { reviewApi } from '@/api/reviewApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Badge, Button, Card, EmptyState, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, spacing } from '@/ui';

export function MyReviewsScreen() {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const { status } = useAuth();
  const [page, setPage] = React.useState(0);
  const reviews = useQuery({
    queryKey: ['myReviews', page],
    enabled: status === 'signedIn',
    queryFn: async () => (await reviewApi.getMyReviews(undefined, page, 10)).result,
  });

  if (status === 'guest') return <LoginRequired />;

  return (
    <Screen refreshing={reviews.isRefetching} onRefresh={() => void reviews.refetch()}>
      <Text accessibilityRole="header" style={styles.title}>{t('reviews.myReviews')}</Text>
      {reviews.isPending ? <SkeletonList count={3} height={96} /> : null}
      {reviews.error ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
      {!reviews.isPending && !reviews.error && reviews.data?.data.length === 0 ? (
        <EmptyState title={t('reviews.noMyReviews')} />
      ) : null}
      {(reviews.data?.data ?? []).map((review) => (
        <Card key={review.reviewId}>
          <View style={styles.row}>
            <Text style={styles.rating}>{review.rating}/5</Text>
            <Badge
              label={review.isPublished ? t('reviews.published') : t('reviews.waitingPublication')}
              tone={review.isPublished ? 'success' : 'warning'}
            />
          </View>
          <Text style={styles.comment}>{review.comment || '—'}</Text>
          <Button
            title={t('reviews.openOrder')}
            variant="secondary"
            size="sm"
            onPress={() =>
              router.push({
                pathname: '/orders/[id]',
                params: { id: review.orderId, role: review.direction === 'PROVIDER_TO_CLIENT' ? 'PROVIDER' : 'CLIENT' },
              })
            }
          />
        </Card>
      ))}
      {(reviews.data?.totalPages ?? 0) > 1 ? (
        <Card>
          <View style={styles.pager}>
            <Button title={t('reviews.previousPage')} variant="secondary" size="sm" disabled={page === 0} onPress={() => setPage((p) => p - 1)} />
            <Text style={styles.pageText}>{page + 1}/{reviews.data?.totalPages}</Text>
            <Button title={t('reviews.nextPage')} variant="secondary" size="sm" disabled={page + 1 >= (reviews.data?.totalPages ?? 0)} onPress={() => setPage((p) => p + 1)} />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rating: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text, fontVariant: ['tabular-nums'] },
  comment: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  pager: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  pageText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
}));
