import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, font, makeStyles, radius, spacing, useColors } from '@/ui';
import { useT } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';
import { notificationApi } from '@/api/notificationApi';
import { communicationApi } from '@/api/communicationApi';
import { pageItems } from '@/api/adapters';
import type { ConversationDto } from '@/api/types';

// Green band under the status bar: greeting + a search box that opens Explore.
export function HomeHeader({ name }: { name: string | null }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { claims } = useAuth();
  const userId = claims?.userId;
  const notifications = useQuery({ queryKey: ['notifications', userId, 'count'], enabled: !!userId, queryFn: () => notificationApi.list(0, true, 1), refetchInterval: 30000 });
  const messages = useQuery({ queryKey: ['conversations', userId, 'count'], enabled: !!userId, queryFn: () => communicationApi.getConversations(0, 100), refetchInterval: 30000 });
  const notificationCount = notifications.data?.result?.totalElements ?? 0;
  const messageCount = pageItems<ConversationDto>(messages.data).reduce((sum, item) => sum + (item.unreadCount ?? 0), 0);

  return (
    <View style={[styles.band, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.row}>
        {name ? (
          <View style={styles.flex}>
            <Text style={styles.hello}>{t('homeHeader.xin_chao')}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          </View>
        ) : (
          <View style={styles.flex}>
            <Text style={styles.name}>{t('homeHeader.chao_ban')}</Text>
            <Text style={styles.hello}>{t('homeHeader.tim_tho_chuyen_gia_uy')}</Text>
          </View>
        )}
        {name ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('homeHeader.tai_khoan')} onPress={() => router.push('/account')}>
            <View style={styles.avatarRing}>
              <Avatar name={name} size={40} />
            </View>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('homeHeader.dang_nhap')}
            onPress={() => router.push('/auth/login')}
            style={styles.signIn}>
            <Text style={styles.signInText}>{t('homeHeader.dang_nhap')}</Text>
          </Pressable>
        )}
        {name && <Pressable accessibilityRole="button" accessibilityLabel={t('notifications.title')} onPress={() => router.push('/notifications')} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}><Ionicons name="notifications-outline" size={24} color={colors.white} />{notificationCount > 0 && <Text style={{ color: colors.white }}>{notificationCount > 99 ? '99+' : notificationCount}</Text>}</Pressable>}
        {name && <Pressable accessibilityRole="button" accessibilityLabel={t('chat.tin_nhan')} onPress={() => router.push('/inbox')} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}><Ionicons name="chatbubbles-outline" size={24} color={colors.white} />{messageCount > 0 && <Text style={{ color: colors.white }}>{messageCount > 99 ? '99+' : messageCount}</Text>}</Pressable>}
      </View>

      <Pressable
        accessibilityRole="search"
        accessibilityLabel={t('homeHeader.tim_dich_vu')}
        onPress={() => router.push({ pathname: '/explore', params: { focus: '1', t: String(Date.now()) } })}
        style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={styles.searchText}>{t('homeHeader.ban_can_dich_vu_gi')}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  band: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.lg + 4,
    borderBottomRightRadius: radius.lg + 4,
    gap: spacing.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  hello: { color: colors.white, fontSize: font.small + 1, opacity: 0.9 },
  name: { color: colors.white, fontSize: font.title + 2, fontWeight: '700' },
  avatarRing: { borderWidth: 2, borderColor: colors.white, borderRadius: 24, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  signIn: { backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, minHeight: 44, justifyContent: 'center' },
  signInText: { color: colors.primaryDark, fontWeight: '700', fontSize: font.small + 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.md + 2,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  searchText: { color: colors.muted, fontSize: font.body },
}));
