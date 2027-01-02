import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { pageItems } from '@/api/adapters';
import { notificationApi, type NotificationDto } from '@/api/notificationApi';
import { orderApi } from '@/api/orderApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { type MessageKey, useT } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { Button, Card, EmptyState, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, spacing, useColors } from '@/ui';

const LOCALIZED_TYPES: Record<string, { title: MessageKey; content: MessageKey }> = {
  ORDER_PROVIDER_ACCEPTED: { title: 'notifications.orderAcceptedTitle', content: 'notifications.orderAcceptedContent' },
  ORDER_CANCEL_REQUESTED: { title: 'notifications.orderCancelRequestedTitle', content: 'notifications.orderCancelRequestedContent' },
  ORDER_CANCEL_REMINDER: { title: 'notifications.orderCancelReminderTitle', content: 'notifications.orderCancelReminderContent' },
  ORDER_CANCEL_EXPIRED: { title: 'notifications.orderCancelExpiredTitle', content: 'notifications.orderCancelExpiredContent' },
};

export function NotificationsScreen() {
  const { claims } = useAuth();
  return claims?.userId ? <Inbox key={claims.userId} userId={claims.userId} /> : <LoginRequired />;
}

function Inbox({ userId }: { userId: string }) {
  const { claims } = useAuth();
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const client = useQueryClient();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const key = ['notifications', userId];
  const list = useInfiniteQuery({
    queryKey: key,
    initialPageParam: 0,
    refetchInterval: 30000,
    queryFn: ({ pageParam }) => notificationApi.list(pageParam),
    getNextPageParam: (last, pages) => (pages.length < (last?.result?.totalPages ?? 1) ? pages.length : undefined),
  });
  const read = useMutation({
    mutationFn: async (item: NotificationDto | null) => {
      if (!item) await notificationApi.readAll();
      else if (!item.readAt) await notificationApi.markRead(item.id);
      return item;
    },
    onSuccess: async (item) => {
      if (!alive.current) return;
      void client.invalidateQueries({ queryKey: key });
      if (item?.referenceType === 'ORDER' && item.referenceId) {
        try {
          const order = (await orderApi.getOrder(item.referenceId)).result;
          const role = order.order.providerId === claims?.providerId ? 'PROVIDER' : order.order.clientId === userId ? 'CLIENT' : null;
          if (role) router.push({ pathname: '/orders/[id]', params: { id: item.referenceId, role } });
        } catch {
          /* The notification stays readable even if its order is unavailable. */
        }
      }
      if (item?.referenceType === 'SERVICE' && item.referenceId) router.push({ pathname: '/service/[id]', params: { id: item.referenceId } });
      if ((item?.referenceType === 'POST' || item?.referenceType === 'JOB') && item.referenceId) {
        router.push({ pathname: '/jobs/[id]', params: { id: item.referenceId } });
      }
      if (item?.referenceType === 'DISPUTE' && item.referenceId) {
        router.push({ pathname: '/trust/disputes/[id]', params: { id: item.referenceId } });
      }
      if (item?.referenceId && ['PROPOSAL', 'REPORT', 'PAYOUT', 'SANCTION'].includes(item.referenceType)) {
        router.push({ pathname: '/notifications/[type]/[id]', params: { type: item.referenceType, id: item.referenceId } });
      }
      if (item?.referenceType === 'PAYMENT') router.push('/payment/wallet' as any);
      if (item?.referenceType === 'REVIEW') router.push('/account/reviews' as any);
    },
  });
  const items = list.data?.pages.flatMap((page) => pageItems<NotificationDto>(page)) ?? [];

  return (
    <Screen edges={['bottom']} onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      {items.length > 0 ? (
        <Button title={t('notifications.readAll')} variant="secondary" disabled={read.isPending} onPress={() => read.mutate(null)} />
      ) : null}
      {list.isPending ? <SkeletonList /> : null}
      {list.isError || read.isError ? (
        <ErrorState
          message={t('states.khong_tai_duoc_du_lieu')}
          onRetry={() => {
            read.reset();
            void list.refetch();
          }}
        />
      ) : null}
      {!list.isPending && !list.isError && !items.length ? (
        <EmptyState icon="notifications-outline" title={t('notifications.empty')} />
      ) : null}
      {items.map((item) => {
        const localized = LOCALIZED_TYPES[item.type ?? ''];
        const unread = !item.readAt;
        return (
          <Pressable key={item.id} accessibilityRole="button" disabled={read.isPending} onPress={() => read.mutate(item)}>
            <Card style={[styles.rowCard, unread && styles.unreadCard]}>
              <View style={[styles.iconBox, unread && styles.iconBoxUnread]}>
                <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={18} color={unread ? colors.primaryDark : colors.muted} />
              </View>
              <View style={styles.body}>
                <Text style={[styles.itemTitle, unread && styles.itemTitleUnread]}>
                  {localized ? t(localized.title) : item.title}
                </Text>
                <Text style={styles.itemContent}>{localized ? t(localized.content) : item.content}</Text>
                <Text style={styles.time}>{formatDateTime(item.createdAt)}</Text>
              </View>
              {unread ? <View style={styles.dot} /> : null}
            </Card>
          </Pressable>
        );
      })}
      {list.hasNextPage ? (
        <Button title={t('chat.older')} variant="secondary" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  rowCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  unreadCard: { borderColor: colors.brand400, backgroundColor: colors.primaryLight },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxUnread: { backgroundColor: colors.card },
  body: { flex: 1, gap: 4 },
  itemTitle: { fontFamily: fonts.medium, fontSize: font.body, color: colors.text },
  itemTitleUnread: { fontFamily: fonts.bold},
  itemContent: { fontFamily: fonts.regular, fontSize: font.small + 1, lineHeight: 19, color: colors.textSecondary },
  time: { fontFamily: fonts.regular, fontSize: font.small - 1, color: colors.muted, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
}));
