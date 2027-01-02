import { useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { pageItems } from '@/api/adapters';
import { authApi } from '@/api/authApi';
import { communicationApi } from '@/api/communicationApi';
import type { ConversationDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, font, fonts, makeStyles, radius, Screen, SkeletonList, spacing } from '@/ui';
import { useConversationEvents } from './CommunicationProvider';

export function InboxScreen() {
  const { claims } = useAuth();
  return claims?.userId ? <Conversations key={claims.userId} userId={claims.userId} /> : <LoginRequired />;
}

function Conversations({ userId }: { userId: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const list = useInfiniteQuery({
    queryKey: ['conversations', userId],
    initialPageParam: 0,
    refetchInterval: 10000,
    queryFn: ({ pageParam }) => communicationApi.getConversations(pageParam),
    getNextPageParam: (last, pages) => (pages.length < (last?.result?.totalPages ?? 1) ? pages.length : undefined),
  });
  const items = list.data?.pages.flatMap((page) => pageItems<ConversationDto>(page)) ?? [];
  const partnerIds = [
    ...new Set(items.flatMap((item) => item.participants?.filter((person) => person.userId !== userId).map((person) => person.userId) ?? [])),
  ];
  const profiles = useQueries({
    queries: partnerIds.map((id) => ({ queryKey: ['public-profile', id], queryFn: () => authApi.getPublicUserProfile(id), staleTime: 300000 })),
  });
  const names = new Map(
    partnerIds.map((id, index) => {
      const profile = profiles[index]?.data?.result;
      return [id, profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.userName : id] as const;
    })
  );
  const avatars = new Map(partnerIds.map((id, index) => [id, profiles[index]?.data?.result?.avatarUrl] as const));
  const watched = useMemo(
    () => list.data?.pages.flatMap((page) => pageItems<ConversationDto>(page).map((item) => item.id)) ?? [],
    [list.data]
  );
  useConversationEvents(watched);

  return (
    <Screen edges={['bottom']} onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      {list.isPending ? <SkeletonList /> : null}
      {list.isError ? <ErrorState message={t('states.khong_tai_duoc_du_lieu')} onRetry={() => void list.refetch()} /> : null}
      {!list.isPending && !list.isError && !items.length ? (
        <EmptyState icon="chatbubbles-outline" title={t('chat.chua_co_tin_nhan')} />
      ) : null}
      {items.map((item) => {
        const partner = item.participants?.find((person) => person.userId !== userId);
        const name = partner ? names.get(partner.userId) || partner.userId : t('chat.tin_nhan');
        const unread = item.unreadCount ?? 0;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}>
            <Card style={styles.rowCard}>
              <Avatar name={name} size={46} uri={partner ? avatars.get(partner.userId) : null} />
              <View style={styles.body}>
                <View style={styles.topRow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {name}
                  </Text>
                  {item.lastMessageAt ? <Text style={styles.time}>{formatDateTime(item.lastMessageAt)}</Text> : null}
                </View>
                {item.contextType && item.contextType !== 'GENERAL' ? (
                  <Badge label={item.contextType} tone="neutral" />
                ) : null}
                <View style={styles.bottomRow}>
                  <Text style={[styles.preview, unread > 0 && styles.previewUnread]} numberOfLines={1}>
                    {item.lastMessagePreview || ' '}
                  </Text>
                  {unread > 0 ? (
                    <View style={styles.unreadPill}>
                      <Text style={styles.unreadText}>{unread > 99 ? '99+' : unread}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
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
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  body: { flex: 1, gap: 4, minWidth: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: font.body, color: colors.text },
  time: { fontFamily: fonts.regular, fontSize: font.small - 1, color: colors.muted },
  preview: { flex: 1, fontFamily: fonts.regular, fontSize: font.small + 1, color: colors.muted },
  previewUnread: { fontFamily: fonts.semibold, color: colors.text },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { fontFamily: fonts.bold, fontSize: 11, color: colors.white },
}));
