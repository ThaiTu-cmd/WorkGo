import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { addressApi } from '@/api/addressApi';
import { pageItems, toAddress } from '@/api/adapters';
import { availabilityApi } from '@/api/availabilityApi';
import { errorMessage, orderErrorMessage } from '@/api/errors';
import { orderApi } from '@/api/orderApi';
import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import type { AddressDto, BookingSlotDto, OrderCreationRequest, OrderPaymentMethod } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { useServiceDetail } from '@/features/catalog/hooks';
import { upcomingAvailableSlots } from '@/features/orders/orderStatus';
import { newIdempotencyKey } from '@/features/payment/payment';
import { formatDateTime, formatVnd } from '@/lib/format';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Button, Card, ErrorState, font, fonts, makeStyles, OptionRow, Screen, SkeletonList, spacing } from '@/ui';

import { estimateTotal, validateCheckout } from './checkout';
import { useT , useT as useUiCopy } from '@/i18n';

export function CheckoutScreen() {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const signedIn = useRequireAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const once = useSingleFlight();
  const params = useLocalSearchParams<{ serviceId: string; packageId?: string }>();
  const detail = useServiceDetail(params.serviceId);
  const service = detail.data;
  const onsite = service?.executionType === 'ONSITE';

  const packageId = service?.packages[0]?.id ?? null;
  const [addonIds, setAddonIds] = React.useState<string[]>([]);
  const [slotId, setSlotId] = React.useState<string | null>(null);
  const [addressId, setAddressId] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = React.useState<OrderPaymentMethod>('WALLET');
  const [attempt,setAttempt] = React.useState<{ base:string;payload: string; key: string } | null>(null);

  const quote=useQuery({queryKey:['rewardQuote',params.serviceId,packageId,addonIds],enabled:signedIn&&Boolean(packageId),retry:false,
    queryFn:async()=>(await orderApi.getRewardQuote({serviceId:params.serviceId,packageId:packageId!,addonIds})).result});
  const feePolicy = useQuery({ queryKey: ['currentFeePolicy'], enabled: signedIn, retry: false,
    queryFn: async () => (await paymentApi.getCurrentFeePolicy()).result });

  const slots = useQuery({
    queryKey: qk.slots(params.serviceId),
    enabled: signedIn && onsite,
    queryFn: async () => upcomingAvailableSlots(pageItems<BookingSlotDto>(await availabilityApi.getSlots(params.serviceId, { size: 100 })), Date.now()),
  });
  const addresses = useQuery({
    queryKey: qk.addresses(),
    enabled: signedIn && onsite,
    queryFn: async () => pageItems<AddressDto>(await addressApi.getMy()).map(toAddress),
  });

  const create = useMutation({
    networkMode: 'always',
    mutationFn: (body: OrderCreationRequest) => {
      const base=JSON.stringify(body);
      if(attempt?.base===base)return orderApi.createOrder(JSON.parse(attempt.payload),attempt.key);
      const q=quote.data;if(!q?.reference||Date.parse(q.expiresAt)<=Date.now())throw new Error(uiCopy('ui.c267bed631a'));
      const outgoing={...body,rewardQuoteRef:q.reference};
      const next={base,payload:JSON.stringify(outgoing),key:newIdempotencyKey()};setAttempt(next);
      return orderApi.createOrder(outgoing,next.key);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: qk.orders('CLIENT') });
      void queryClient.invalidateQueries({ queryKey: qk.slots(params.serviceId) });
      const created = res.result;
      router.replace({ pathname: '/orders/[id]', params: { id: created.orderId, role: 'CLIENT' } });
    },
    onError: (err) => setSubmitError(orderErrorMessage(err)),
  });

  if (!signedIn) return <LoginRequired edges={['bottom']} />;
  if (detail.isPending || (onsite && (slots.isPending || addresses.isPending))) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={100} />
      </Screen>
    );
  }
  if (detail.isError || !service) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
      </Screen>
    );
  }

  const selectedPackage = service.packages[0] ?? null;
  const addressList = addresses.data ?? [];
  const slotList = slots.data ?? [];
  const check = validateCheckout({
    service: { serviceId: service.serviceId, executionType: service.executionType },
    packageId: selectedPackage?.id ?? null,
    addonIds,
    slotId,
    address: addressList.find((a) => a.id === addressId) ?? null,
    availableSlotCount: slotList.length,
    addressCount: addressList.length,
    paymentMethod,
  });
  const toggleAddon = (id: string) =>
    setAddonIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <Screen edges={['bottom']}>
      <Text style={styles.title}>{service.title}</Text>

      <Text style={styles.section}>{t('checkoutScreen.chon_goi')}: {formatVnd(selectedPackage?.price ?? service.basePrice)}</Text>

      {service.addons.length ? (
        <>
          <Text style={styles.section}>{t('checkoutScreen.tuy_chon_them')}</Text>
          {service.addons.map((a) => (
            <OptionRow
              key={a.id}
              kind="checkbox"
              label={a.name}
              trailing={`+${formatVnd(a.price)}`}
              selected={addonIds.includes(a.id)}
              onPress={() => toggleAddon(a.id)}
            />
          ))}
        </>
      ) : null}

      {onsite ? (
        <>
          <Text style={styles.section}>{t('checkoutScreen.thoi_gian')}</Text>
          {slotList.map((s) => (
            <OptionRow
              key={s.bookingSlotId}
              kind="radio"
              label={formatDateTime(s.startedAt)}
              detail={t('checkoutScreen.den', { p0: formatDateTime(s.endAt).slice(11) })}
              selected={slotId === s.bookingSlotId}
              onPress={() => setSlotId(s.bookingSlotId)}
            />
          ))}

          <Text style={styles.section}>{t('checkoutScreen.dia_chi')}</Text>
          {addressList.map((a) => (
            <OptionRow
              key={a.id}
              kind="radio"
              label={a.label || a.receiver}
              detail={a.detail}
              selected={addressId === a.id}
              onPress={() => setAddressId(a.id)}
            />
          ))}
          <Button title={t('checkoutScreen.them_dia_chi')} variant="secondary" onPress={() => router.push('/account/addresses/new')} />
        </>
      ) : null}

      <Text style={styles.section}>{t('checkoutScreen.phuong_thuc_thanh_toan')}</Text>
      {onsite ? (
        <View accessibilityRole="radiogroup">
          <OptionRow kind="radio" label={t('checkoutScreen.workgo_wallet')} selected={paymentMethod === 'WALLET'} onPress={() => setPaymentMethod('WALLET')} />
          <OptionRow kind="radio" label={t('checkoutScreen.onsite_cash')} selected={paymentMethod === 'CASH'} onPress={() => setPaymentMethod('CASH')} />
        </View>
      ) : <Text style={styles.note}>{t('checkoutScreen.workgo_wallet')}</Text>}

      <Card>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{t('checkoutScreen.tam_tinh')}</Text>
          <Text testID="checkout-total" style={styles.total}>
            {formatVnd(estimateTotal(selectedPackage, service.addons, addonIds))}
          </Text>
        </View>
        <Text style={styles.note}>{t(onsite && paymentMethod === 'CASH' ? 'checkoutScreen.cash_price_note' : 'checkoutScreen.gia_cuoi_cung_do_he')}</Text>
        <Text style={styles.note}>{feePolicy.data
          ? t('checkoutScreen.cancellationPolicy', { p0: feePolicy.data.cancellationFeeRate * 100, p1: formatVnd(feePolicy.data.cancellationFeeCap) })
          : t('checkoutScreen.policyUnavailable')}</Text>
      </Card>

      <Card style={styles.quoteCard}><Text style={styles.quoteTitle}>{uiCopy('ui.c7ce5c0f3ef')}</Text>{quote.data?<Text style={styles.note}>{quote.data.points} {" "}{uiCopy('ui.cc3fc305666')}{" "}{quote.data.remainingPairCap}{uiCopy('ui.c0c82c667fe')}{" "}{quote.data.remainingProviderCap} {" "}{uiCopy('ui.c326356ed95')}{" "}{quote.data.modelVersion}{uiCopy('ui.c1c679ce97d')}</Text>:<Text style={styles.note}>{quote.error?.message??uiCopy('ui.cd04f69265c')}</Text>}<Button title={uiCopy('ui.cd4a9b96fba')} variant="secondary" size="sm" onPress={()=>void quote.refetch()}/></Card>
      {!check.ok ? <Text style={styles.error}>{check.error}</Text> : null}
      {submitError ? <Text style={styles.error}>{submitError}</Text> : null}
      <Button
        title={t('checkoutScreen.dat_dich_vu')}
        loading={create.isPending}
        disabled={!check.ok||(!quote.data&&attempt?.base!==JSON.stringify(check.ok?check.body:null))}
        onPress={() => {
          if (!check.ok) return;
          setSubmitError(null);
          // onError above shows the message; the guard only needs the promise to settle.
          void once(() => create.mutateAsync(check.body).catch(() => undefined));
        }}
      />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, color: colors.text, letterSpacing: -0.3 },
  section: { fontFamily: fonts.bold, fontSize: font.body + 1, lineHeight: 24, color: colors.text, marginTop: spacing.xs },
  quoteCard: { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle, padding: spacing.md },
  quoteTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.text },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  total: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
