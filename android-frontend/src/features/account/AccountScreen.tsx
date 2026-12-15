import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { paymentApi } from '@/api/paymentApi';
import { authApi } from '@/api/authApi';
import { qk } from '@/api/queryKeys';
import { formatVnd } from '@/lib/format';
import { hasRole } from '@/auth/jwt';
import { Avatar, Badge, Button, Card, font, makeStyles, Screen, spacing, useColors } from '@/ui';
import { useT , useT as useUiCopy } from '@/i18n';

export function AccountScreen() {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const { status, claims, signOut, refresh } = useAuth();
  const router = useRouter();
  const [refreshing, setRefreshing] = React.useState(false);
  const isProvider = hasRole(claims, 'PROVIDER');
  const wallet = useQuery({ queryKey: qk.wallet(), enabled: status === 'signedIn' && isProvider,
    queryFn: async () => (await paymentApi.getWallet()).result });
  const me = useQuery({ queryKey: qk.me(), enabled: status === 'signedIn',
    queryFn: async () => (await authApi.getMyInfo()).result });
  const debt = Number(wallet.data?.outstandingFee ?? 0);

  if (status !== 'signedIn') {
    return (
      <Screen>
        <Text style={styles.title}>{t('accountScreen.tai_khoan')}</Text>
        <Card>
          <Text style={styles.hint}>{t('accountScreen.dang_nhap_de_dat_dich')}</Text>
          <Button title={t('accountScreen.dang_nhap')} onPress={() => router.push('/auth/login')} />
          <Button title={t('accountScreen.dang_ky')} variant="secondary" onPress={() => router.push('/auth/register')} />
        </Card>
        <Card style={styles.menu}>
          <MenuItem icon="settings-outline" label={t('accountScreen.cai_dat')} href="/account/settings" />
        </Card>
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
      {isProvider && (debt > 0 || wallet.data?.mayStartNewWork === false) && <Card>
        <Text style={styles.hint}>{t('providerDebt.banner', { p0: formatVnd(debt) })}</Text>
        <Button title={t('providerDebt.top_up')} variant="secondary" onPress={() => router.push({ pathname: '/payment/topup', params: debt > 0 ? { amount: String(debt) } : {} })} />
      </Card>}
      <View style={styles.header}>
        <Avatar name={me.data?.firstName ?? claims?.sub ?? '?'} uri={me.data?.avatarUrl} size={56} />
        <View style={styles.flex}>
          <Text style={styles.title}>{claims?.sub}</Text>
          <Badge label={isProvider ? t('accountScreen.chuyen_gia') : t('accountScreen.khach_hang')} tone={isProvider ? 'success' : 'neutral'} />
        </View>
      </View>

      <Card style={styles.menu}>
        <MenuItem icon="briefcase-outline" label={t('jobs.browse')} href="/jobs" />
        <MenuItem icon="add-circle-outline" label={t('jobs.post')} href="/jobs/new" />
        <MenuItem icon="person-outline" label={t('accountScreen.thong_tin_ca_nhan')} href="/account/profile" />
        <MenuItem icon="location-outline" label={t('accountScreen.so_dia_chi')} href="/account/addresses" />
        <MenuItem icon="wallet-outline" label={uiCopy('ui.c0c0079ccf5')} href="/payment/wallet" />
        <MenuItem icon="shield-checkmark-outline" label={t('trust.disputes')} href="/trust/disputes" />
        <MenuItem icon="star-outline" label={t('reviews.myReviews')} href="/account/reviews" />
        <MenuItem icon="heart-outline" label={t('catalogExtras.wishlist')} href="/account/saved-services" />
      </Card>

      <Card style={styles.menu}>
        {isProvider ? (
          <>
            <MenuItem icon="person-circle-outline" label={t('onboardingScreen.provider_profile')} href="/provider/onboarding" />
            <MenuItem icon="create-outline" label={t('providerEdit.title')} href="/provider/edit-profile" />
            <MenuItem icon="briefcase-outline" label={t('accountScreen.dich_vu_cua_toi')} href="/provider/services" />
            <MenuItem icon="receipt-outline" label={t('accountScreen.don_khach_dat')} href="/orders?role=PROVIDER" />
            <MenuItem icon="ribbon-outline" label={t('trust.reputation')} href="/provider/reputation" />
          </>
        ) : (
          <MenuItem icon="ribbon-outline" label={t('accountScreen.tro_thanh_chuyen_gia')} href="/provider/onboarding" />
        )}
      </Card>

      <Card style={styles.menu}>
        <MenuItem icon="settings-outline" label={t('accountScreen.cai_dat')} href="/account/settings" />
        <MenuItem icon="key-outline" label={t('changePassword.title')} href="/account/change-password" />
        <MenuItem icon="mail-outline" label={t('authRecovery.verifyTitle')} href="/account/email-verification" />
      </Card>

      <Button title={t('accountScreen.cap_nhat_quyen')} variant="secondary" loading={refreshing} onPress={() => void updateRoles()} />
      <Button title={t('accountScreen.dang_xuat')} variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}

function MenuItem({ icon, label, href }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; href: Href }) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(href)} style={styles.item}>
      <Ionicons name={icon} size={22} color={colors.text} />
      <Text style={styles.itemLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontSize: font.hero, fontWeight: '700', color: colors.text },
  hint: { fontSize: font.body, color: colors.muted },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  menu: { paddingVertical: spacing.xs, gap: 0 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  itemLabel: { flex: 1, fontSize: font.body, color: colors.text },
}));
