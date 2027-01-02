import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage, orderErrorMessage } from '@/api/errors';
import { orderApi } from '@/api/orderApi';
import { paymentApi } from '@/api/paymentApi';
import { providerApi } from '@/api/providerApi';
import { qk } from '@/api/queryKeys';
import { trustApi } from '@/api/trustApi';
import type { DisputeStatus, ExecutionDto, OrderRole } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { EscrowCard } from '@/features/payment/EscrowCard';
import { formatDateTime, formatVnd } from '@/lib/format';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Badge, Button, Card, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, spacing, TextField, type Tone } from '@/ui';

import { CancellationCard } from './CancellationCard';
import { DigitalDeliveryCard } from './DigitalDeliveryCard';
import { EvidenceGrid } from './EvidenceGrid';
import { OrderAgreementCard } from './OrderAgreementCard';
import { OrderInputCard } from './OrderInputCard';
import { OrderTimerAndLatenessCard } from './OrderTimerAndLatenessCard';
import { OnsiteIncidentCard } from './OnsiteIncidentCard';
import { LivePreviewCard } from './LivePreviewCard';
import { useOrderDetail } from './hooks';
import { ONSITE_STATUS_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from './orderStatus';
import { OrderReviewCard } from '@/features/reviews/OrderReviewCard';
import { useT } from '@/i18n';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';

const money = (v: unknown) => formatVnd(Number(v ?? 0));

const ACTIVE_DISPUTE_STATUSES: DisputeStatus[] = ['OPEN', 'UNDER_REVIEW'];

function disputeTone(status: DisputeStatus): Tone {
  if (status === 'OPEN') return 'warning';
  if (status === 'UNDER_REVIEW') return 'info';
  if (status.startsWith('RESOLVED')) return 'success';
  if (status === 'REJECTED') return 'danger';
  return 'neutral';
}

function disputeLabelKey(status: DisputeStatus) {
  if (status === 'OPEN') return 'orderDispute.statusOpen' as const;
  if (status === 'UNDER_REVIEW') return 'orderDispute.statusUnderReview' as const;
  if (status.startsWith('RESOLVED')) return 'orderDispute.statusResolved' as const;
  if (status === 'REJECTED') return 'orderDispute.statusRejected' as const;
  if (status === 'CANCELLED') return 'orderDispute.statusCancelled' as const;
  return 'orderDispute.statusClosed' as const;
}

// `evidenceFooter` lets the provider task add its upload button without
// this screen knowing about uploads.
export function OrderDetailScreen({
  evidenceFooter,
}: {
  evidenceFooter?: (ctx: { orderId: string; role: OrderRole; detail: ReturnType<typeof useOrderDetail> }) => React.ReactNode;
}) {
  const t = useT();
  const styles = useStyles();
  const signedIn = useRequireAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const once = useSingleFlight();
  const { id, role: roleParam } = useLocalSearchParams<{ id: string; role?: string }>();
  const role: OrderRole = roleParam === 'PROVIDER' ? 'PROVIDER' : 'CLIENT';
  const detail = useOrderDetail(id, signedIn);
  const { order, history, execution, cancellation } = detail;
  const providerUser = useQuery({
    queryKey: ['providerChatUser', order.data?.providerId],
    enabled: signedIn && role === 'CLIENT' && Boolean(order.data?.providerId),
    queryFn: async () => (await providerApi.getProvider(order.data!.providerId!)).result.userId,
  });
  const onsite = execution.data?.onsite;
  const scheduled = order.data?.orderStatus === 'CONFIRMED' && onsite?.status === 'SCHEDULED';
  const [code, setCode] = useState('');
  const [cashAmount,setCashAmount]=useState('');
  const cashReturn=useQuery({queryKey:['cashReturn',id],enabled:signedIn&&order.data?.paymentMethod==='CASH',retry:false,queryFn:()=>paymentApi.getCashReturn(id)});
  const orderDisputes = useQuery({
    queryKey: qk.orderDisputes(id),
    enabled: signedIn && Boolean(id),
    retry: false,
    queryFn: async () => {
      const list = (await trustApi.getOrderDisputes(id)).result ?? [];
      return [...list].sort((a, b) => Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? ''));
    },
  });
  const returnMutation=useMutation({mutationFn:async()=>{const receipt=cashReturn.data;if(!receipt)throw new Error('Missing cash return receipt');const ack=await paymentApi.confirmCashReturn(receipt.decisionId,receipt.cashReturnDue);if(ack.decisionId!==receipt.decisionId||ack.orderId!==receipt.orderId||ack.cashReturnDue!==receipt.cashReturnDue||ack.status!=='COMPLETED')throw new Error('Missing cash return acknowledgement');return ack;},onSuccess:ack=>{queryClient.setQueryData(['cashReturn',id],ack);void order.refetch();}});
  const checkin = useQuery({
    queryKey: [...qk.order(id), 'checkin-code'],
    enabled: signedIn && role === 'CLIENT' && scheduled,
    gcTime: 0,
    queryFn: async () => (await orderApi.getCheckinCode(id)).result.checkinCode,
  });
  const onsiteAction = useMutation({
    networkMode: 'always',
    mutationFn: async (action: () => ReturnType<typeof orderApi.confirmCashReceived>) => (await action()).result,
    onSuccess: (onsite) => {
      queryClient.setQueryData<ExecutionDto>(qk.orderExecution(id), (previous) => previous && { ...previous, onsite });
      for (const queryKey of [qk.order(id), qk.orderExecution(id), qk.orderHistory(id), qk.orders(role), qk.wallet()]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: () => { void execution.refetch(); void order.refetch(); },
  });
  const runAction = (action: () => ReturnType<typeof orderApi.confirmCashReceived>) =>
    void once(() => onsiteAction.mutateAsync(action).catch(() => undefined));
  const acceptAction = useMutation({
    mutationFn: () => orderApi.acceptOrder(id),
    onSettled: () => {
      for (const queryKey of [qk.order(id), qk.orderHistory(id), qk.orderExecution(id), qk.orders('PROVIDER')]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  if (!signedIn) return <LoginRequired edges={['bottom']} />;
  if (order.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={100} />
      </Screen>
    );
  }
  if (order.isError || !order.data) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} />
      </Screen>
    );
  }

  const o = order.data;
  const cash = o.paymentMethod === 'CASH';
  const awaitingPayment = !cash && o.orderStatus === 'PENDING_PAYMENT';
  const awaitingProvider = o.orderStatus === 'PENDING_PROVIDER';
  const canConfirmCash = cash && role === 'PROVIDER' && !onsite?.cashReceivedAt &&
    (o.orderStatus === 'IN_PROGRESS' || o.orderStatus === 'DELIVERED'||o.orderStatus==='COMPLETED'&&o.paymentStatus==='CASH_ON_SITE');
  const canClaimCash=cash&&role==='CLIENT'&&!onsite?.clientCashPaidAt&&['IN_PROGRESS','DELIVERED','COMPLETED'].includes(o.orderStatus);
  const cashAmountValid=/^\d+$/.test(cashAmount.trim())&&Number.isSafeInteger(Number(cashAmount))&&Number(cashAmount)>=0&&Number(cashAmount)<=Number(o.totalAmount);
  const latestDispute = orderDisputes.data?.[0] ?? null;
  const hasActiveDispute = Boolean(latestDispute && ACTIVE_DISPUTE_STATUSES.includes(latestDispute.status));
  const refresh = () => {
    void order.refetch();
    void history.refetch();
    void execution.refetch();
    void cancellation.refetch();
    void orderDisputes.refetch();
  };

  return (
    <Screen edges={['bottom']} onRefresh={refresh} refreshing={order.isRefetching}>
      <Card>
        <View style={styles.row}>
          <Text style={styles.muted} numberOfLines={1} ellipsizeMode="middle">
            {o.orderNumber ?? o.orderId}
          </Text>
          <Badge label={ORDER_STATUS_LABEL[o.orderStatus]} tone={ORDER_STATUS_TONE[o.orderStatus]} />
        </View>
        <Text style={styles.title}>{o.title}</Text>
        {role === 'PROVIDER' && o.clientId ? <Button title={t('clientProfile.view')} variant="secondary"
          onPress={() => router.push({ pathname: '/users/[id]', params: { id: o.clientId } })} /> : null}
        {role === 'CLIENT' && o.providerId ? <Button title={t('providerProfile.view_profile')} variant="secondary"
          onPress={() => router.push({ pathname: '/provider/[id]', params: { id: o.providerId } })} /> : null}
        {awaitingPayment ? <Text style={styles.muted}>{t('orderDetailScreen.don_dang_cho_thanh_toan')}</Text> : null}
        {awaitingProvider ? <Text style={styles.muted}>{t('orderDetailScreen.cho_provider_xac_nhan')}</Text> : null}
        <View style={styles.actionRow}>
          {awaitingProvider && role === 'PROVIDER' ? (
            <Button title={t('orderDetailScreen.xac_nhan_don')} style={styles.flexBtn}
              loading={acceptAction.isPending} onPress={() => void once(() => acceptAction.mutateAsync().catch(() => undefined))} />
          ) : null}
          {awaitingPayment && role === 'CLIENT' ? (
            <Button
              title={t('orderDetailScreen.thanh_toan')}
              style={styles.flexBtn}
              onPress={() => router.push({ pathname: '/payment/[orderId]', params: { orderId: o.orderId } })}
            />
          ) : null}
          <Button
            title={t('chat.nhan_tin')}
            disabled={role === 'CLIENT' ? !providerUser.data : !o.clientId}
            variant={awaitingPayment && role === 'CLIENT' ? 'secondary' : 'primary'}
            style={awaitingPayment && role === 'CLIENT' ? styles.flexBtn : undefined}
            onPress={() =>
              router.push({
                pathname: '/chat/[id]',
                params: {
                  contextType: 'ORDER',
                  contextId: o.orderId,
                  participantId: (role === 'CLIENT' ? providerUser.data : o.clientId) ?? undefined,
                  participantName: o.title,
                },
              })
            }
          />
        </View>
        {acceptAction.isError ? <Text style={styles.muted}>{orderErrorMessage(acceptAction.error)}</Text> : null}
      </Card>

      {o.orderStatus === 'COMPLETED' ? (
        <OrderReviewCard orderId={o.orderId} serviceId={o.serviceId} />
      ) : null}

      <CancellationCard order={o} role={role} cancellation={cancellation} execution={execution.data} />

      {!awaitingPayment && !cash && o.orderStatus !== 'PENDING_PROVIDER' ? <EscrowCard orderId={o.orderId} role={role} /> : null}

      <Card>
        <Line label={t('orderDetailScreen.tam_tinh')} value={money(o.subtotal)} />
        <Line label={t('orderDetailScreen.phi_nen_tang')} value={money(o.platformFee)} />
        <Line label={t('orderDetailScreen.tong_cong')} value={money(o.totalAmount)} strong />
      </Card>

      <OrderAgreementCard order={o} role={role} />
      <OrderInputCard order={o} role={role} />
      {['IN_PROGRESS', 'DELIVERED'].includes(o.orderStatus) ? <OrderTimerAndLatenessCard order={o} role={role} /> : null}
      {o.executionType === 'DIGITAL' && o.orderStatus === 'DELIVERED' ? <LivePreviewCard order={o} /> : null}
      {o.executionType === 'ONSITE' ? <OnsiteIncidentCard order={o} role={role} /> : null}

      {o.executionType === 'DIGITAL' ? <DigitalDeliveryCard key={o.orderId} order={o} role={role} execution={execution.data?.digital} /> : null}

      {onsite ? (
        <Card>
          <Text style={styles.section}>{t('orderDetailScreen.thuc_hien_tai_nha')}</Text>
          <Line label={t('orderDetailScreen.trang_thai')} value={ONSITE_STATUS_LABEL[onsite.status]} />
          {onsite.scheduledStart ? <Line label={t('orderDetailScreen.lich_hen')} value={formatDateTime(onsite.scheduledStart)} /> : null}
          {onsite.addressSnapshot ? <Text style={styles.text}>{onsite.addressSnapshot}</Text> : null}
          {scheduled && role === 'CLIENT' && checkin.data && (
            <Line label={t('orderDetailScreen.checkin_code')} value={checkin.data} strong />
          )}
          {scheduled && role === 'CLIENT' && checkin.isError && (
            <ErrorState message={orderErrorMessage(checkin.error)} onRetry={() => void checkin.refetch()} />
          )}
          {scheduled && role === 'PROVIDER' && (
            <>
              <TextField label={t('orderDetailScreen.checkin_code')} keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
              <Button title={t('orderDetailScreen.check_in')} disabled={!/^\d{6}$/.test(code)} loading={onsiteAction.isPending}
                onPress={() => runAction(() => orderApi.checkInOnsite(id, code))} />
            </>
          )}
          {role === 'PROVIDER' && o.orderStatus === 'IN_PROGRESS' && onsite.status === 'IN_SERVICE' && (
            <Button title={t('orderDetailScreen.complete_onsite')} loading={onsiteAction.isPending}
              onPress={() => runAction(() => orderApi.completeOnsite(id))} />
          )}
          {role === 'CLIENT' && o.orderStatus === 'DELIVERED' && onsite.status === 'SERVICE_DONE' && (
            <Button title={t('orderDetailScreen.accept_onsite')} loading={onsiteAction.isPending}
              onPress={() => runAction(() => orderApi.acceptOnsite(id))} />
          )}
          {cash && (
            <Text style={styles.text}>{onsite.cashReceivedAt
              ? t('orderDetailScreen.cash_received_at', { p0: formatDateTime(onsite.cashReceivedAt) })
              : t('orderDetailScreen.cash_not_confirmed')}</Text>
          )}
          {cash && <><Text style={styles.text}>{t('cashFlow.status', { p0: onsite.clientAcceptedAt ? t('cashFlow.accepted') : t('cashFlow.pending'), p1: onsite.clientCashPaidAmount != null ? t('cashFlow.recorded') : t('cashFlow.unrecorded'), p2: o.paymentStatus === 'CASH_SETTLED' ? t('cashFlow.recorded') : t('cashFlow.pending') })}</Text><Text style={styles.valueText}>{t('cashFlow.amounts', { p0: onsite.clientCashPaidAmount != null ? money(onsite.clientCashPaidAmount) : t('cashFlow.unrecorded'), p1: onsite.actualReceivedAmount != null ? money(onsite.actualReceivedAmount) : t('cashFlow.unrecorded') })}</Text></>}
          {(canConfirmCash||canClaimCash)&&<TextField label={t(role==='PROVIDER'?'cashFlow.receivedAmount':'cashFlow.paidAmount')} keyboardType="number-pad" value={cashAmount} onChangeText={setCashAmount}/>}
          {canClaimCash&&<Button title={t('cashFlow.recordPaid')} disabled={!cashAmountValid} loading={onsiteAction.isPending} onPress={()=>runAction(()=>orderApi.recordCashPaid(id,Number(cashAmount)))}/>}
          {canConfirmCash && (
            <Button
              title={t('orderDetailScreen.confirm_cash_received')}
              loading={onsiteAction.isPending}
              disabled={!cashAmountValid}
              onPress={() => runAction(() => orderApi.confirmCashReceived(id,Number(cashAmount)))}
            />
          )}
          {onsiteAction.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{orderErrorMessage(onsiteAction.error)}</Text>}
        </Card>
      ) : null}

      {cashReturn.data ? <Card><Text style={styles.valueText}>{t('cashFlow.returnSummary', { p0: money(cashReturn.data.feeAmount), p1: money(cashReturn.data.cashReturnDue), p2: cashReturn.data.status })}</Text>{role==='CLIENT'&&cashReturn.data.status==='AWAITING_CASH_RETURN'&&<Button title={t('cashFlow.confirmReturn')} loading={returnMutation.isPending} onPress={()=>void once(()=>returnMutation.mutateAsync().catch(()=>undefined))}/>}</Card> : null}
      {cashReturn.error&&(cashReturn.error as {status?:number}).status!==404&&<Text style={styles.error}>{orderErrorMessage(cashReturn.error)}</Text>}
      {returnMutation.error&&<Text style={styles.error}>{orderErrorMessage(returnMutation.error)}</Text>}
      <Card>
        {latestDispute ? (
          <>
            <View style={styles.row}>
              <Text style={styles.section}>{t('orderDispute.title')}</Text>
              <Badge label={t(disputeLabelKey(latestDispute.status))} tone={disputeTone(latestDispute.status)} dot />
            </View>
            <Text style={styles.muted} numberOfLines={2}>{latestDispute.reason}</Text>
            <Button
              title={t('orderDispute.viewDetail')}
              variant="secondary"
              onPress={() => router.push({ pathname: '/trust/disputes/[id]', params: { id: latestDispute.disputeId } })}
            />
            {!hasActiveDispute ? (
              <Button
                title={t('orderDispute.openNew')}
                variant="ghost"
                size="sm"
                onPress={() => router.push({ pathname: '/trust/disputes', params: { orderId: id } })}
              />
            ) : null}
          </>
        ) : (
          <Button
            title={t('orderActions.dispute')}
            variant="secondary"
            onPress={() => router.push({ pathname: '/trust/disputes', params: { orderId: id } })}
          />
        )}
      </Card>
      <ReportTargetCard targetType="ORDER" targetId={id} />
      <Card>
        <Text style={styles.section}>{t('orderDetailScreen.lich_su')}</Text>
        {(history.data ?? []).length === 0 ? (
          <Text style={styles.muted}>{t('orderDetailScreen.dat_luc', { p0: formatDateTime(o.placedAt ?? o.createdAt) })}</Text>
        ) : (
          (history.data ?? []).map((h, i) => (
            <View key={h.orderStatusHistoryId ?? i} style={styles.row}>
              <Text style={styles.text}>{ORDER_STATUS_LABEL[h.toStatus] ?? h.toStatus}</Text>
              <Text style={styles.muted}>{formatDateTime(h.createdAt)}</Text>
            </View>
          ))
        )}
      </Card>

      {o.executionType === 'ONSITE' ? (
        <EvidenceGrid orderId={o.orderId} footer={evidenceFooter?.({ orderId: o.orderId, role, detail })} />
      ) : null}
    </Screen>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.valueText, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  section: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  valueText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  strong: { fontFamily: fonts.bold, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, flexShrink: 1 },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flexBtn: { flex: 1 },
}));
