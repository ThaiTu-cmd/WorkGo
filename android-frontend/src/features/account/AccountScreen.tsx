import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { authApi } from '@/api/authApi';
import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { useT, useT as useUiCopy, type MessageKey } from '@/i18n';
import { formatVnd } from '@/lib/format';
import { usePreferences } from '@/settings/preferences';
import { Avatar, Badge, BrandLogo, Button, Card, font, fonts, makeStyles, Screen, spacing, useColors } from '@/ui';

const HELP_LINKS: { icon: React.ComponentProps<typeof Ionicons>['name']; label: MessageKey; slug: string }[] = [
  { icon: 'help-circle-outline', label: 'help.faq', slug: 'faq' },
  { icon: 'compass-outline', label: 'help.howItWorks', slug: 'how-it-works' },
  { icon: 'shield-checkmark-outline', label: 'help.escrow', slug: 'escrow-protection' },
  { icon: 'refresh-circle-outline', label: 'help.refund', slug: 'refund-policy' },
  { icon: 'document-text-outline', label: 'help.terms', slug: 'terms' },
  { icon: 'lock-closed-outline', label: 'help.privacy', slug: 'privacy' },
  { icon: 'chatbox-ellipses-outline', label: 'help.contact', slug: 'contact' },
];

export function AccountScreen() {
  const uiCopy = useUiCopy();
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const { status, claims, signOut, refresh } = useAuth();
  const router = useRouter();
  const [refreshing, setRefreshing] = React.useState(false);
  const isProvider = hasRole(claims, 'PROVIDER');
  const wallet = useQuery({
    queryKey: qk.wallet(),
    enabled: status === 'signedIn' && isProvider,
    queryFn: async () => (await paymentApi.getWallet()).result,
  });
  const me = useQuery({
    queryKey: qk.me(),
    enabled: status === 'signedIn',
    queryFn: async () => (await authApi.getMyInfo()).result,
  });
  const debt = Number(wallet.data?.outstandingFee ?? 0);

  if (status !== 'signedIn') {
    return (
      <Screen>
        <View style={styles.brandHeader}>
          <BrandLogo size={24} />
        </View>
        <Text style={styles.title}>{t('accountScreen.tai_khoan')}</Text>
        <Card style={styles.guestCard}>
          <View style={styles.guestIconWrap}>
            <Ionicons name="person-outline" size={26} color={colors.primaryDark} />
          </View>
          <Text style={styles.hint}>{t('account.guestSubtitle')}</Text>
          <Button title={t('accountScreen.dang_nhap')} variant="dark" onPress={() => router.push('/auth/login')} />
          <Button title={t('accountScreen.dang_ky')} variant="secondary" onPress={() => router.push('/auth/register')} />
        </Card>
        <View style={styles.group}>
          <Text style={styles.groupLabel}>{t('account.sectionSystem')}</Text>
          <Card style={styles.menu}>
            <MenuItem icon="settings-outline" label={t('accountScreen.cai_dat')} href="/account/settings" last />
          </Card>
        </View>
        <HelpMenuGroup />
      </Screen>
    );
  }

  // Picks up the PROVIDER role once an admin approves the profile, without signing out.
  const updateRoles = async () => {
    setRefreshing(true);
    const ok = await refresh();
    setRefreshing(false);
    Alert.alert(ok ? t('accountScreen.da_cap_nhat_quyen') : t('accountScreen.khong_cap_nhat_duoc_hay'));
  };

  return (
    <Screen>
      {isProvider && (debt > 0 || wallet.data?.mayStartNewWork === false) ? (
        <Card style={styles.debtBanner}>
          <View style={styles.debtRow}>
            <Ionicons name="alert-circle-outline" size={22} color={colors.danger} />
            <Text style={styles.debtText}>{t('providerDebt.banner', { p0: formatVnd(debt) })}</Text>
          </View>
          <Button
            title={t('providerDebt.top_up')}
            variant="danger"
            onPress={() => router.push({ pathname: '/payment/topup', params: debt > 0 ? { amount: String(debt) } : {} })}
          />
        </Card>
      ) : null}

      <Card style={styles.profileCard}>
        <Avatar name={me.data?.firstName ?? claims?.sub ?? '?'} uri={me.data?.avatarUrl} size={58} />
        <View style={styles.flex}>
          <Text style={styles.profileName} numberOfLines={1}>
            {claims?.sub}
          </Text>
          <Badge
            label={isProvider ? t('accountScreen.chuyen_gia') : t('accountScreen.khach_hang')}
            tone={isProvider ? 'brand' : 'neutral'}
            dot
          />
        </View>
      </Card>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>{t('account.sectionGeneral')}</Text>
        <Card style={styles.menu}>
          <MenuItem icon="briefcase-outline" label={t('jobs.browse')} href="/jobs" />
          <MenuItem icon="add-circle-outline" label={t('jobs.post')} href="/jobs/new" />
          <MenuItem icon="person-outline" label={t('accountScreen.thong_tin_ca_nhan')} href="/account/profile" />
          <MenuItem icon="location-outline" label={t('accountScreen.so_dia_chi')} href="/account/addresses" />
          <MenuItem icon="wallet-outline" label={uiCopy('ui.c0c0079ccf5')} href="/payment/wallet" />
          <MenuItem icon="shield-checkmark-outline" label={t('trust.disputes')} href="/trust/disputes" />
          <MenuItem icon="star-outline" label={t('reviews.myReviews')} href="/account/reviews" />
          <MenuItem icon="heart-outline" label={t('catalogExtras.wishlist')} href="/account/saved-services" last />
        </Card>
      </View>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>{t('account.sectionProvider')}</Text>
        <Card style={styles.menu}>
          {isProvider ? (
            <>
              <MenuItem icon="person-circle-outline" label={t('onboardingScreen.provider_profile')} href="/provider/onboarding" />
              <MenuItem icon="create-outline" label={t('providerEdit.title')} href="/provider/edit-profile" />
              <MenuItem icon="briefcase-outline" label={t('accountScreen.dich_vu_cua_toi')} href="/provider/services" />
              <MenuItem icon="receipt-outline" label={t('accountScreen.don_khach_dat')} href="/orders?role=PROVIDER" />
              <MenuItem icon="ribbon-outline" label={t('trust.reputation')} href="/provider/reputation" last />
            </>
          ) : (
            <MenuItem icon="ribbon-outline" label={t('accountScreen.tro_thanh_chuyen_gia')} href="/provider/onboarding" accent last />
          )}
        </Card>
      </View>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>{t('account.sectionSystem')}</Text>
        <Card style={styles.menu}>
          <MenuItem icon="settings-outline" label={t('accountScreen.cai_dat')} href="/account/settings" />
          <MenuItem icon="key-outline" label={t('changePassword.title')} href="/account/change-password" />
          <MenuItem icon="mail-outline" label={t('authRecovery.verifyTitle')} href="/account/email-verification" last />
        </Card>
      </View>

      <HelpMenuGroup />

      <View style={styles.actions}>
        <Button title={t('accountScreen.cap_nhat_quyen')} variant="secondary" loading={refreshing} onPress={() => void updateRoles()} />
        <Button title={t('accountScreen.dang_xuat')} variant="ghost" onPress={() => void signOut()} />
      </View>
    </Screen>
  );
}

function HelpMenuGroup() {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const { language } = usePreferences();

  const openHelp = async (slug: string) => {
    try {
      await WebBrowser.openBrowserAsync(`https://workgo.site/${language}/help/${slug}`);
    } catch {
      Alert.alert(t('help.openFailed'));
    }
  };

  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel}>{t('account.sectionHelp')}</Text>
      <Card style={styles.menu}>
        {HELP_LINKS.map((item, idx) => (
          <Pressable
            key={item.slug}
            accessibilityRole="link"
            accessibilityLabel={t(item.label)}
            onPress={() => void openHelp(item.slug)}
            style={({ pressed }) => [
              styles.item,
              idx < HELP_LINKS.length - 1 && styles.itemBorder,
              pressed && styles.itemPressed,
            ]}>
            <View style={styles.iconTile}>
              <Ionicons name={item.icon} size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.itemLabel}>{t(item.label)}</Text>
            <Ionicons name="open-outline" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

function MenuItem({
  icon,
  label,
  href,
  accent = false,
  last = false,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  href: Href;
  accent?: boolean;
  last?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.item, !last && styles.itemBorder, pressed && styles.itemPressed]}>
      <View style={[styles.iconTile, accent && styles.iconTileAccent]}>
        <Ionicons name={icon} size={18} color={accent ? colors.primaryDark : colors.textSecondary} />
      </View>
      <Text style={[styles.itemLabel, accent && styles.itemLabelAccent]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  brandHeader: { marginBottom: -spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: font.hero, letterSpacing: -0.4, color: colors.text },
  guestCard: { gap: spacing.md, padding: spacing.xl },
  guestIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontFamily: fonts.regular, fontSize: font.body, lineHeight: 22, color: colors.textSecondary },
  debtBanner: { backgroundColor: colors.dangerBg, borderColor: colors.danger, gap: spacing.md },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  debtText: { flex: 1, fontFamily: fonts.medium, fontSize: font.small + 2, color: colors.dangerHover, lineHeight: 20 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  profileName: { fontFamily: fonts.bold, fontSize: font.title + 2, color: colors.text },
  flex: { flex: 1, gap: spacing.xs + 2 },
  group: { gap: spacing.sm },
  groupLabel: {
    fontFamily: fonts.bold,
    fontSize: font.small,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.muted,
    paddingHorizontal: spacing.xs,
  },
  menu: { padding: 0, paddingHorizontal: spacing.md, gap: 0 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 54,
  },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  itemPressed: { opacity: 0.72 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileAccent: { backgroundColor: colors.primaryLight },
  itemLabel: { flex: 1, fontFamily: fonts.medium, fontSize: font.body, color: colors.text },
  itemLabelAccent: { fontFamily: fonts.semibold, color: colors.primaryDark },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
}));
