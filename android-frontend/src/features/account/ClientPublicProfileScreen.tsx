import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { reviewApi } from '@/api/reviewApi';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { useT } from '@/i18n';
import { Avatar, Button, Card, ErrorState, font, makeStyles, Screen, SkeletonList, spacing } from '@/ui';

export function ClientPublicProfileScreen({ userId }: { userId: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const [page, setPage] = React.useState(0);
  const user = useQuery({ queryKey: ['publicUser', userId], enabled: !!userId,
    queryFn: async () => (await authApi.getPublicUserProfile(userId)).result });
  const reviews = useQuery({ queryKey: ['clientReviews', userId, page], enabled: !!userId,
    queryFn: async () => (await reviewApi.getClientReviews(userId, page, 10)).result });
  if (user.isPending) return <Screen><SkeletonList count={2} /></Screen>;
  if (user.isError || !user.data) return <Screen><ErrorState message={errorMessage(user.error)} onRetry={() => void user.refetch()} /></Screen>;
  const name = [user.data.firstName, user.data.lastName].filter(Boolean).join(' ') || user.data.userName;
  return <Screen onRefresh={() => { void user.refetch(); void reviews.refetch(); }} refreshing={user.isRefetching || reviews.isRefetching}>
    <Card><View style={styles.row}><Avatar name={name} uri={user.data.avatarUrl} size={64} />
      <View><Text style={styles.title}>{name}</Text><Text>@{user.data.userName}</Text></View></View>
      {user.data.bio ? <Text>{user.data.bio}</Text> : null}
      {user.data.city ? <Text>{t('clientProfile.city', { p0: user.data.city })}</Text> : null}
      {user.data.languages ? <Text>{t('clientProfile.languages', { p0: user.data.languages })}</Text> : null}
      {user.data.createdAt ? <Text>{t('clientProfile.joined', { p0: user.data.createdAt.slice(0, 10) })}</Text> : null}
      <Button title={t('chat.nhan_tin')} onPress={() => router.push({ pathname: '/chat/[id]', params: { participantId: userId, participantName: name, contextType: 'GENERAL' } })} />
    </Card>
    <ReportTargetCard targetType="USER" targetId={userId} />
    <Text style={styles.title}>{t('clientProfile.reviews')}</Text>
    {reviews.isError ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
    {reviews.data ? <Text>{t('clientProfile.rating', { p0: String(reviews.data.ratingAvg), p1: String(reviews.data.ratingCount) })}</Text> : null}
    {(reviews.data?.reviews?.data ?? []).map((row) => <Card key={row.reviewId}>
      <Text>{'★'.repeat(Math.min(5, Math.max(0, row.rating)))}</Text>{row.comment ? <Text>{row.comment}</Text> : null}</Card>)}
    <View style={styles.row}>
      {page > 0 ? <Button title={t('providerProfile.previous')} variant="secondary" onPress={() => setPage(page - 1)} /> : null}
      {page + 1 < (reviews.data?.reviews?.totalPages ?? 0) ? <Button title={t('providerProfile.next')} variant="secondary" onPress={() => setPage(page + 1)} /> : null}
    </View>
  </Screen>;
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: font.title, fontWeight: '700' },
}));
