import AsyncStorage from '@react-native-async-storage/async-storage';
import {useAuth} from '@/auth/AuthProvider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { paymentErrorMessage } from '@/api/errors';
import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import type { PaymentGateway, TopUpDto } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { useT , useT as useUiCopy } from '@/i18n';
import { formatVnd } from '@/lib/format';
import { useSingleFlight } from '@/lib/useSingleFlight';
import {
  Button,
  Card,
  Chip,
  font,
  fonts,
  makeStyles,
  radius,
  Screen,
  spacing,
  TextField,
  useColors,
} from '@/ui';

import { fetchTopUpGateways, MOCK_PAYMENT_ENABLED, newIdempotencyKey, syncTopUpStatus } from './payment';

const PRESET_AMOUNTS = [50000, 100000, 200000, 500000, 1000000, 2000000];
const MIN_TOP_UP_AMOUNT = 10000;

export function TopUpScreen() {
  const {claims,status}=useAuth();
  const params=useLocalSearchParams<{topUpId?:string}>();
  return <TopUpSession key={status+':'+(claims?.userId??'')+':'+(params.topUpId??'')} />;
}

function TopUpSession() {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const signedIn = useRequireAuth();
  const {claims}=useAuth();const storageKey='workgo.topup.pending:'+(claims?.userId??'');
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ amount?: string; orderId?: string; topUpId?: string; fromAmendment?: string }>();
  const once = useSingleFlight();

  const [amountRaw, setAmountRaw] = React.useState(() => {
    if (params.amount && Number(params.amount) > 0) return String(Math.max(MIN_TOP_UP_AMOUNT, Number(params.amount)));
    return '500000';
  });
  const [gateway, setGateway] = React.useState<PaymentGateway>('VNPAY');
  const [error, setError] = React.useState<string | null>(null);

  const [activeTopUpId, setActiveTopUpId] = React.useState(params.topUpId || '');
  const attempt = React.useRef<{ amount: number; gateway: PaymentGateway; key: string } | null>(null);
  const syncState = React.useRef({ lastSyncAt: 0 });
  const topUp = useQuery({
    queryKey: qk.topUp(activeTopUpId),
    enabled: signedIn && !!activeTopUpId,
    queryFn: async () => (await paymentApi.getTopUp(activeTopUpId)).result,
    refetchInterval: ({ state }) => {
      const status = state.data?.status;
      return status !== 'SUCCEEDED' && status !== 'FAILED' && state.dataUpdateCount < 20 ? 3000 : false;
    },
  });
  const topUpStatus = topUp.data?.status;
  const gatewayList = useQuery({
    queryKey: qk.topUpGateways(),
    enabled: signedIn,
    queryFn: fetchTopUpGateways,
    staleTime: 5 * 60_000,
  });
  const availableGateways: PaymentGateway[] = (gatewayList.data ?? ['VNPAY']).filter((g) => g !== 'MOCK' || MOCK_PAYMENT_ENABLED);
  // A restored attempt keeps its own gateway; otherwise pick one the server offers.
  React.useEffect(() => {
    if (!attempt.current && !availableGateways.includes(gateway)) setGateway(availableGateways[0] ?? 'VNPAY');
  }, [availableGateways, gateway]);
  React.useEffect(()=>{let active=true;
    AsyncStorage.getItem(storageKey).then(raw=>{if(!active||!raw)return;const saved=JSON.parse(raw);
      if(saved?.key&&Number.isSafeInteger(saved.amount)&&['VNPAY','MOMO','MOCK'].includes(saved.gateway)){
        attempt.current={amount:saved.amount,gateway:saved.gateway,key:saved.key};setAmountRaw(String(saved.amount));setGateway(saved.gateway);if(saved.topUpId)setActiveTopUpId(saved.topUpId);
      }
    }).catch(()=>undefined);return()=>{active=false;};
  },[storageKey,params.topUpId]);


  React.useEffect(() => {
    if (topUpStatus === 'SUCCEEDED') {
      void AsyncStorage.removeItem(storageKey);
      void queryClient.invalidateQueries({ queryKey: qk.wallet() });
      void queryClient.invalidateQueries({ queryKey: qk.walletLedger() });
    }
  }, [topUpStatus, queryClient, storageKey]);

  // Status check: sync with the gateway while PENDING/UNKNOWN (throttled), else a plain GET.
  const refreshTopUp = async (topUpId: string) => {
    const status = queryClient.getQueryData<TopUpDto>(qk.topUp(topUpId))?.status;
    if (status === 'PENDING' || status === 'UNKNOWN') {
      const synced = await syncTopUpStatus(topUpId, syncState.current);
      if (synced) {
        queryClient.setQueryData(qk.topUp(topUpId), synced);
        return;
      }
    }
    await queryClient.invalidateQueries({ queryKey: qk.topUp(topUpId) });
  };

  const openGateway = async (item: TopUpDto) => {
    if (!item.paymentUrl) return;
    try {
      setError(null);
      await WebBrowser.openBrowserAsync(item.paymentUrl);
    } catch (err) {
      setError(paymentErrorMessage(err));
    } finally {
      void refreshTopUp(item.topUpId);
    }
  };

  const topUpMutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const amt = Number(amountRaw.trim());
      if (!/^\d+$/.test(amountRaw.trim()) || !Number.isSafeInteger(amt)) {
        throw new Error(t('paymentScreen.invalid_top_up_amount'));
      }
      if (amt < MIN_TOP_UP_AMOUNT) throw new Error(t('paymentScreen.minimum_top_up_amount', { p0: formatVnd(MIN_TOP_UP_AMOUNT) }));
      if (attempt.current?.amount !== amt || attempt.current.gateway !== gateway) {
        attempt.current = { amount: amt, gateway, key: newIdempotencyKey() };
      }
      await AsyncStorage.setItem(storageKey,JSON.stringify(attempt.current));
      const res = await paymentApi.createTopUp(
        {
          amount: amt,
          gateway,
          paymentMethod: 'QR',
        },
        attempt.current.key
      );
      if(!res.result?.topUpId)throw new Error('Missing top-up receipt');
      await AsyncStorage.setItem(storageKey,JSON.stringify({...attempt.current,topUpId:res.result.topUpId}));
      return res.result;
    },
    onSuccess: async (data) => {
      setError(null);
      queryClient.setQueryData(qk.topUp(data.topUpId), data);
      setActiveTopUpId(data.topUpId);
      router.setParams({ topUpId: data.topUpId });

      if (data.gateway !== 'MOCK' && (data.status === 'INITIATED' || data.status === 'PENDING')) await openGateway(data);
    },
    onError: (err) => {
      setError(paymentErrorMessage(err));
    },
  });

  const simulate = useMutation({
    networkMode: 'always',
    mutationFn: async ({ item, success }: { item: TopUpDto; success: boolean }) => (await paymentApi.simulateMockTopUp(item.topUpCode, success)).result,
    onSuccess: (item) => queryClient.setQueryData(qk.topUp(item.topUpId), item),
    onError: (err) => setError(paymentErrorMessage(err)),
  });
  const returnAfterTopUp = () => {
    if (!params.orderId) return router.replace('/payment/wallet');
    if (router.canGoBack()) return router.back();
    if (params.fromAmendment === '1') return router.replace({ pathname: '/orders/[id]', params: { id: params.orderId, role: 'CLIENT' } });
    router.replace({ pathname: '/payment/[orderId]', params: { orderId: params.orderId } });
  };

  if (!signedIn) {
    return (
      <Screen>
        <LoginRequired message={uiCopy('ui.c0c1786402a')} />
      </Screen>
    );
  }

  return (
    <Screen>
      {topUp.data?.gateway==='MOCK'&&<Text style={styles.mockNotice}>{uiCopy('ui.ce12de652e1')}</Text>}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>{uiCopy('ui.c2b52fb5d5d')}</Text>
          <Text style={styles.sub}>
            {uiCopy('ui.cb4168fcffd')}</Text>
        </View>

        {activeTopUpId ? (
          <Card style={styles.statusCard}>
            {topUpStatus === 'PENDING' || topUpStatus === 'INITIATED' ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.statusTitle}>{uiCopy('ui.c5b71f67d6a')}</Text>
                <Text style={styles.statusDesc}>
                  {t('paymentScreen.gateway_connecting', { p0: topUp.data?.gateway ?? gateway })}
                </Text>
                {topUp.data?.gateway !== 'MOCK' && topUp.data?.paymentUrl ? (
                  <Button title={t('paymentScreen.mo_lai_trang_thanh_toan')} onPress={() => void once(() => openGateway(topUp.data))} />
                ) : null}
                <Button title={t('paymentScreen.kiem_tra_lai')} loading={topUp.isFetching} onPress={() => activeTopUpId && void refreshTopUp(activeTopUpId)} />
                {error && <Text accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text>}
                {MOCK_PAYMENT_ENABLED && topUp.data?.gateway === 'MOCK' ? (
                  <View style={styles.mockActions}>
                    <Button title={uiCopy('ui.c750b389b5b')} loading={simulate.isPending} onPress={() => topUp.data && simulate.mutate({ item: topUp.data, success: true })} />
                    <Button title={uiCopy('ui.cfe67e59dbd')} disabled={simulate.isPending} variant="secondary" onPress={() => topUp.data && simulate.mutate({ item: topUp.data, success: false })} />
                  </View>
                ) : null}
              </View>
            ) : topUpStatus === 'UNKNOWN' ? (
              <View style={styles.centerBox}>
                <Ionicons name="alert-circle" size={48} color={colors.warning} />
                <Text style={[styles.statusTitle, { color: colors.warning }]}>
                  {uiCopy('ui.ceebbea2698')}</Text>
                <Text style={styles.statusDesc}>
                  {uiCopy('ui.cc0ed9b11a9')}</Text>
                <Button title={t('paymentScreen.kiem_tra_lai')} loading={topUp.isFetching} onPress={() => activeTopUpId && void refreshTopUp(activeTopUpId)} />
                <Button title={params.orderId ? t('paymentScreen.return_to_order_payment') : uiCopy('ui.c9c13a6eb10')} onPress={returnAfterTopUp} />
              </View>
            ) : topUpStatus === 'SUCCEEDED' ? (
              <View style={styles.centerBox}>
                <Ionicons name="checkmark-circle" size={52} color={colors.success} />
                <Text style={[styles.statusTitle, { color: colors.success }]}>{uiCopy('ui.c7fde823546')}</Text>
                <Text style={styles.statusDesc}>
                  {t('paymentScreen.top_up_credited', { p0: formatVnd(Number(topUp.data?.amount)) })}
                </Text>
                <Button title={params.orderId ? t('paymentScreen.return_to_order_payment') : uiCopy('ui.c1890e45f87')} onPress={returnAfterTopUp} />
              </View>
            ) : topUpStatus === 'FAILED' ? (
              <View style={styles.centerBox}>
                <Ionicons name="close-circle" size={52} color={colors.danger} />
                <Text style={[styles.statusTitle, { color: colors.danger }]}>{uiCopy('ui.cca15568a6b')}</Text>
                <Text style={styles.statusDesc}>{uiCopy('ui.cc03c5496e0')}</Text>
                <Button
                  title={uiCopy('ui.c2ddf41d8eb')}
                  onPress={() => {
                    setActiveTopUpId('');
                    router.setParams({ topUpId: '' });
                    attempt.current = null;
                  }}
                />
              </View>
            ) : (
              <View style={styles.centerBox}>
                {topUp.isError ? <Text style={styles.statusDesc}>{paymentErrorMessage(topUp.error)}</Text> : <ActivityIndicator color={colors.primary} />}
                <Button title={t('paymentScreen.kiem_tra_lai')} loading={topUp.isFetching} onPress={() => activeTopUpId && void refreshTopUp(activeTopUpId)} />
              </View>
            )}
          </Card>
        ) : (
          <>
            <Card style={styles.gatewaysCard}>
              <Text style={styles.cardTitle}>{uiCopy('ui.cb85dfe0683')}</Text>
              <View style={styles.gatewayRow}>
                {availableGateways.includes('VNPAY') ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.gatewayItem, gateway === 'VNPAY' && styles.gatewayItemActive]}
                    onPress={() => setGateway('VNPAY')}
                  >
                    <Text style={[styles.gatewayLabel, gateway === 'VNPAY' && styles.gatewayLabelActive]}>
                      {uiCopy('ui.c9fd702bda7')}</Text>
                  </Pressable>
                ) : null}
                {availableGateways.includes('MOMO') ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.gatewayItem, gateway === 'MOMO' && styles.gatewayItemActive]}
                    onPress={() => setGateway('MOMO')}
                  >
                    <Text style={[styles.gatewayLabel, gateway === 'MOMO' && styles.gatewayLabelActive]}>
                      {uiCopy('ui.c4a7667226c')}</Text>
                  </Pressable>
                ) : null}
                {availableGateways.includes('MOCK') ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.gatewayItem, gateway === 'MOCK' && styles.gatewayItemActive]}
                    onPress={() => setGateway('MOCK')}
                  >
                    <Text style={[styles.gatewayLabel, gateway === 'MOCK' && styles.gatewayLabelActive]}>
                      {uiCopy('ui.c3a5e0476ce')}</Text>
                  </Pressable>
                ) : null}
              </View>
            </Card>

            <Card style={styles.amountCard}>
              <Text style={styles.cardTitle}>{uiCopy('ui.c0480d48eec')}</Text>
              <View style={styles.presetsGrid}>
                {PRESET_AMOUNTS.map((amt) => (
                  <Chip
                    key={amt}
                    label={formatVnd(amt)}
                    selected={amountRaw === String(amt)}
                    onPress={() => {
                      setAmountRaw(String(amt));
                      setError(null);
                    }}
                  />
                ))}
              </View>

              <TextField
                label={t('paymentScreen.enter_top_up_amount')}
                value={amountRaw}
                onChangeText={(val) => {
                  setAmountRaw(val);
                  setError(null);
                }}
                keyboardType="numeric"
                error={error ?? undefined}
              />

              <Button
                title={
                  Number(amountRaw) > 0
                    ? uiCopy('ui.c3ee8f81b43', { p0: (formatVnd(Number(amountRaw))) })
                    : uiCopy('ui.c45131562bf')
                }
                loading={topUpMutation.isPending}
                onPress={() => void once(() => topUpMutation.mutateAsync().catch(() => undefined))}
              />
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scrollContent: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.text,
  },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  mockNotice: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.warning,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: font.body,
    lineHeight: 22,
    color: colors.text,
  },
  gatewaysCard: {
    gap: spacing.sm,
  },
  gatewayRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  gatewayItem: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gatewayItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  gatewayLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  gatewayLabelActive: {
    color: colors.primaryDark,
  },
  amountCard: {
    gap: spacing.md,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statusCard: {
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusTitle: {
    fontFamily: fonts.bold,
    fontSize: font.title,
    lineHeight: 26,
    color: colors.text,
    textAlign: 'center',
  },
  statusDesc: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  mockActions: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
}));
