import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pageItems } from '@/api/adapters';
import { communicationApi } from '@/api/communicationApi';
import { notificationApi } from '@/api/notificationApi';
import type { ConversationDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { Avatar, BrandLogo, font, fonts, makeStyles, radius, spacing, useColors } from '@/ui';

// Top navigation bar matching website SiteHeader: "WorkGo." wordmark + actions.
export function HomeHeader({ name }: { name: string | null }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { claims } = useAuth();
  const userId = claims?.userId;

  const notifications = useQuery({
    queryKey: ['notifications', userId, 'count'],
    enabled: !!userId,
    queryFn: () => notificationApi.list(0, true, 1),
    refetchInterval: 30000,
  });
  const messages = useQuery({
    queryKey: ['conversations', userId, 'count'],
    enabled: !!userId,
    queryFn: () => communicationApi.getConversations(0, 100),
    refetchInterval: 30000,
  });

  const notificationCount = notifications.data?.result?.totalElements ?? 0;
  const messageCount = pageItems<ConversationDto>(messages.data).reduce((sum, item) => sum + (item.unreadCount ?? 0), 0);

  return (
    <View style={[styles.bar, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="WorkGo"
        onPress={() => router.replace('/')}
        hitSlop={6}>
        <BrandLogo size={24} />
      </Pressable>

      <View style={styles.actions}>
        {name ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('notifications.title')}
              onPress={() => router.push('/notifications')}
              style={styles.iconBtn}>
              <Ionicons name="notifications-outline" size={22} color={colors.text} />
              {notificationCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{notificationCount > 99 ? '99+' : notificationCount}</Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.tin_nhan')}
              onPress={() => router.push('/inbox')}
              style={styles.iconBtn}>
              <Ionicons name="chatbubbles-outline" size={21} color={colors.text} />
              {messageCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{messageCount > 99 ? '99+' : messageCount}</Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('homeHeader.tai_khoan')}
              onPress={() => router.push('/account')}
              style={styles.avatarBtn}>
              <Avatar name={name} size={34} />
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('homeHeader.dang_nhap')}
              onPress={() => router.push('/auth/login')}
              style={styles.signInBtn}>
              <Text style={styles.signInText}>{t('homeHeader.dang_nhap')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.ctaJoin')}
              onPress={() => router.push('/auth/register')}
              style={styles.joinBtn}>
              <Text style={styles.joinText}>{t('accountScreen.dang_ky')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.card,
  },
  badgeText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 12,
  },
  avatarBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtn: {
    paddingHorizontal: spacing.sm + 2,
    minHeight: 38,
    justifyContent: 'center',
  },
  signInText: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 2,
    color: colors.text,
  },
  joinBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md - 2,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  joinText: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 2,
    color: colors.primaryDark,
  },
}));
