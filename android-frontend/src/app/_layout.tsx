import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as React from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@/auth/AuthProvider';
import { CommunicationProvider } from '@/features/chat/CommunicationProvider';
import { PushRegistration } from '@/features/notifications/PushRegistration';
import { AppUpdatePrompt } from '@/features/updates/AppUpdatePrompt';
import { loadPreferences, useResolvedScheme } from '@/settings/preferences';
import { OfflineBanner } from '@/ui';
import { navigationTheme } from '@/ui/navigationTheme';
import { useT , useT as useUiCopy } from '@/i18n';

// React Query refetches stale data when the app comes back to the foreground.
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
  return () => sub.remove();
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

export default function RootLayout() {
  const uiCopy = useUiCopy();

  const t = useT();
  const scheme = useResolvedScheme();
  React.useEffect(() => {
    void loadPreferences();
  }, []);
  const isDark = scheme === 'dark';
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider queryClient={queryClient}>
          <PushRegistration />
          <CommunicationProvider>
          <ThemeProvider value={navigationTheme(scheme)}>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <OfflineBanner />
            <AppUpdatePrompt />
            <Stack screenOptions={{ headerBackTitle: t('stack.quay_lai') }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="auth/login" options={{ title: t('stack.dang_nhap') }} />
              <Stack.Screen name="auth/register" options={{ title: t('stack.dang_ky') }} />
              <Stack.Screen name="auth/verify-registration" options={{ title: t('stack.xac_minh_email') }} />
              <Stack.Screen name="auth/security-support" options={{ title: t('securitySupport.title') }} />
              <Stack.Screen name="service/[id]" options={{ title: t('stack.chi_tiet_dich_vu') }} />
              <Stack.Screen name="checkout" options={{ title: t('stack.dat_dich_vu') }} />
              <Stack.Screen name="orders/[id]" options={{ title: t('stack.chi_tiet_don_hang') }} />
              <Stack.Screen name="payment/[orderId]" options={{ title: t('stack.thanh_toan') }} />
              <Stack.Screen name="payment/wallet" options={{ title: t('paymentNav.wallet') }} />
              <Stack.Screen name="payment/topup" options={{ title: t('paymentNav.top_up') }} />
              <Stack.Screen name="payment/payout-settings" options={{ title: t('paymentNav.payout') }} />
              <Stack.Screen name="account/profile" options={{ title: t('stack.thong_tin_ca_nhan') }} />
              <Stack.Screen name="account/reviews" options={{ title: t('reviews.myReviews') }} />
              <Stack.Screen name="account/addresses/index" options={{ title: t('stack.so_dia_chi') }} />
              <Stack.Screen name="account/addresses/[id]" options={{ title: t('stack.dia_chi') }} />
              <Stack.Screen name="account/settings" options={{ title: t('stack.cai_dat') }} />
              <Stack.Screen name="provider/onboarding" options={{ title: t('stack.tro_thanh_chuyen_gia') }} />
              <Stack.Screen name="provider/reputation" options={{ title: t('trust.reputation') }} />
              <Stack.Screen name="provider/[id]" options={{ title: t('onboardingScreen.provider_profile') }} />
              <Stack.Screen name="provider/edit-profile" options={{ title: t('providerEdit.title') }} />
              <Stack.Screen name="users/[id]" options={{ title: t('clientProfile.view') }} />
              <Stack.Screen name="trust/disputes/index" options={{ title: t('trust.disputes') }} />
              <Stack.Screen name="trust/disputes/[id]" options={{ title: t('trust.dispute_detail') }} />
              <Stack.Screen name="provider/services/index" options={{ title: t('stack.dich_vu_cua_toi') }} />
              <Stack.Screen name="provider/services/new" options={{ title: t('stack.tao_dich_vu') }} />
              <Stack.Screen name="provider/services/[id]/edit" options={{ title: t('stack.sua_dich_vu') }} />
              <Stack.Screen name="provider/services/[id]/availability" options={{ title: t('stack.lich_trong') }} />
              <Stack.Screen name="chat/[id]" options={{ title: t('chat.tro_chuyen') }} />
              <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
              <Stack.Screen name="inbox" options={{ title: t('chat.tin_nhan') }} />
              <Stack.Screen name="jobs/index" options={{ title: uiCopy('ui.cb3a53fc5eb') }} />
              <Stack.Screen name="jobs/[id]/index" options={{ title: uiCopy('ui.c4e72452627') }} />
              <Stack.Screen name="jobs/new" options={{ title: uiCopy('ui.ce0a497e38f') }} />
              <Stack.Screen name="jobs/[id]/proposal" options={{ title: uiCopy('ui.ca33c3ff06c') }} />
              <Stack.Screen name="jobs/[id]/review" options={{ title: uiCopy('ui.cfe08ed02b1') }} />
            </Stack>
          </ThemeProvider>
          </CommunicationProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
