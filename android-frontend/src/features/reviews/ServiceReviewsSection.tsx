import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { Text, View } from 'react-native';

import { reviewApi } from '@/api/reviewApi';
import { qk } from '@/api/queryKeys';
import type { ReviewDto } from '@/api/types';
import { formatDateTime } from '@/lib/format';
import { Avatar, Button, Card, font, fonts, makeStyles, spacing, useColors } from '@/ui';
import { useT } from '@/i18n';

export function ServiceReviewsSection({ serviceId }: { serviceId: string }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const [page, setPage] = React.useState(0);

  const query = useQuery({
    queryKey: [...qk.serviceReviews(serviceId), page],
    queryFn: async () => (await reviewApi.getServiceReviews(serviceId, page, 10)).result,
  });

  const summary = query.data;
  const reviews: ReviewDto[] = summary?.reviews?.data ?? [];

  if (query.isPending) {
    return null;
  }

  return (
    <Card style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{t('reviews.danh_gia_tu_khach_hang')}</Text>
        {summary && summary.ratingCount > 0 ? (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={16} color={colors.star} />
            <Text style={styles.ratingText}>
              {summary.ratingAvg.toFixed(1)} ({summary.ratingCount})
            </Text>
          </View>
        ) : null}
      </View>

      {reviews.length === 0 ? (
        <Text style={styles.mutedText}>{t('reviews.chua_co_danh_gia')}</Text>
      ) : (
        reviews.map((rev) => (
          <View key={rev.reviewId} style={styles.reviewItem}>
            <View style={styles.reviewerRow}>
              <Avatar name={rev.reviewerId ? `User #${rev.reviewerId.slice(0, 4)}` : 'User'} size={32} />
              <View style={styles.reviewerInfo}>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={star <= rev.rating ? 'star' : 'star-outline'}
                      size={14}
                      color={colors.star}
                    />
                  ))}
                </View>
                {rev.createdAt ? (
                  <Text style={styles.dateText}>{formatDateTime(rev.createdAt)}</Text>
                ) : null}
              </View>
            </View>
            {rev.comment ? <Text style={styles.commentText}>{rev.comment}</Text> : null}
          </View>
        ))
      )}
      {(summary?.reviews?.totalPages ?? 0) > 1 ? <View style={styles.headerRow}><Button title={t('reviews.previousPage')} variant="secondary" size="sm" disabled={page === 0} onPress={() => setPage(p => p - 1)} /><Text style={styles.pageText}>{page + 1}/{summary?.reviews?.totalPages}</Text><Button title={t('reviews.nextPage')} variant="secondary" size="sm" disabled={page + 1 >= (summary?.reviews?.totalPages ?? 0)} onPress={() => setPage(p => p + 1)} /></View> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { gap: spacing.md, marginTop: spacing.sm },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, color: colors.text, fontVariant: ['tabular-nums'] },
  pageText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] },
  mutedText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontStyle: 'italic' },
  reviewItem: { gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: spacing.sm },
  reviewerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reviewerInfo: { flex: 1, gap: 2 },
  starRow: { flexDirection: 'row', gap: 2 },
  dateText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  commentText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
}));
