import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { reviewApi } from '@/api/reviewApi';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { useT } from '@/i18n';
import { Avatar, Button, Card, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, spacing, useColors } from '@/ui';

export function ClientPublicProfileScreen({ userId }: { userId: string }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const [page, setPage] = React.useState(0);
  const user = useQuery({
    queryKey: ['publicUser', userId],
    enabled: !!userId,
    queryFn: async () => (await authApi.getPublicUserProfile(userId)).result,
  });
  const reviews = useQuery({
    queryKey: ['clientReviews', userId, page],
    enabled: !!userId,
    queryFn: async () => (await reviewApi.getClientReviews(userId, page, 10)).result,
  });

  if (user.isPending) return <Screen><SkeletonList count={2} /></Screen>;
  if (user.isError || !user.data) return <Screen><ErrorState message={errorMessage(user.error)} onRetry={() => void user.refetch()} /></Screen>;

  const name = [user.data.firstName, user.data.lastName].filter(Boolean).join(' ') || user.data.userName;

  return (
    <Screen onRefresh={() => { void user.refetch(); void reviews.refetch(); }} refreshing={user.isRefetching || reviews.isRefetching}>
      <Card>
        <View style={styles.row}>
          <Avatar name={name} uri={user.data.avatarUrl} size={64} />
          <View style={styles.identity}>
            <Text style={styles.title}>{name}</Text>
            <Text style={styles.handle}>@{user.data.userName}</Text>
          </View>
        </View>
        {user.data.bio ? <Text style={styles.body}>{user.data.bio}</Text> : null}
        {user.data.city ? <Text style={styles.meta}>{t('clientProfile.city', { p0: user.data.city })}</Text> : null}
        {user.data.languages ? <Text style={styles.meta}>{t('clientProfile.languages', { p0: user.data.languages })}</Text> : null}
        {user.data.createdAt ? <Text style={styles.meta}>{t('clientProfile.joined', { p0: user.data.createdAt.slice(0, 10) })}</Text> : null}
        <Button
          title={t('chat.nhan_tin')}
          onPress={() => router.push({ pathname: '/chat/[id]', params: { participantId: userId, participantName: name, contextType: 'GENERAL' } })}
        />
      </Card>
      <ReportTargetCard targetType="USER" targetId={userId} />
      <Text style={styles.sectionTitle}>{t('clientProfile.reviews')}</Text>
      {reviews.isError ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
      {reviews.data ? <Text style={styles.meta}>{t('clientProfile.rating', { p0: String(reviews.data.ratingAvg), p1: String(reviews.data.ratingCount) })}</Text> : null}
      {(reviews.data?.reviews?.data ?? []).map((row) => (
        <Card key={row.reviewId}>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((s) => (
              <Ionicons key={s} name={s <= row.rating ? 'star' : 'star-outline'} size={15} color={colors.star} />
            ))}
          </View>
          {row.comment ? <Text style={styles.body}>{row.comment}</Text> : null}
        </Card>
      ))}
      <View style={styles.pager}>
        {page > 0 ? <Button title={t('providerProfile.previous')} variant="secondary" size="sm" onPress={() => setPage(page - 1)} /> : null}
        {page + 1 < (reviews.data?.reviews?.totalPages ?? 0) ? <Button title={t('providerProfile.next')} variant="secondary" size="sm" onPress={() => setPage(page + 1)} /> : null}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identity: { flex: 1, gap: 2 },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 20, lineHeight: 28 },
  sectionTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26 },
  handle: { color: colors.muted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  body: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  meta: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, fontVariant: ['tabular-nums'] },
  stars: { flexDirection: 'row', gap: 2 },
  pager: { flexDirection: 'row', gap: spacing.sm },
}));
