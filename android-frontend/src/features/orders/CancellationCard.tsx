import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Modal, ScrollView, Text, View } from 'react-native';

import { cancellationErrorMessage } from '@/api/errors';
import type { CancellationDto, ExecutionDto, OrderDto, OrderRole } from '@/api/types';
import { newIdempotencyKey } from '@/features/payment/payment';
import { formatDateTime } from '@/lib/format';
import { orderApi } from '@/api/orderApi';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { PrivateAttachments } from '@/features/trust/PrivateAttachments';
import { Badge, Button, Card, font, fonts, makeStyles, OptionRow, radius, spacing, TextField, useKeyboardInset } from '@/ui';

import {
  CANCEL_REASONS,
  canConfirm,
  canRespond,
  cancellationTitle,
  cancelMode,
  isBeforeDelivery,
  isRunning,
  NOTE_MAX,
  noteError,
  noteRequired,
  reasonLabel,
  type CancelMode,
} from './cancellation';
import { qk } from '@/api/queryKeys';
import {
  cancelAttemptSignature,
  clearCancelAttempt,
  getPendingCancelAttempt,
  isUncertainCancelError,
  loadPendingCancelAttempt,
  markCancelAttemptUncertain,
  prepareCancelAttempt,
  reconcileCancelAttempt,
} from './cancelAttemptStore';
import { useCancelOrder, useRespondCancellation } from './hooks';
import { translate, useT } from '@/i18n';

type Props = {
  order: OrderDto;
  role: OrderRole;
  // Only the fields used here, so callers pass the query result as it is.
  cancellation: { data?: CancellationDto | null; isSuccess: boolean };
  execution?: ExecutionDto | null;
};

const SIDE_LABEL: Record<OrderRole, string> = {
  get CLIENT() {
    return translate('cancellationCard.khach_hang');
  },
  get PROVIDER() {
    return translate('cancellationCard.chuyen_gia');
  },
};

export function CancellationCard({ order, role, cancellation, execution }: Props) {
  const effectiveOrder = execution?.deliveredAt && !order.deliveredAt
    ? { ...order, deliveredAt: execution.deliveredAt }
    : order;
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const request = cancellation.data ?? null;
  // Without the query result we can't tell whether a request already exists.
  const lateness = useQuery({ queryKey: ['orderLateness', order.orderId],
    enabled: role === 'CLIENT' && order.executionType === 'DIGITAL' && order.orderStatus === 'IN_PROGRESS' && !effectiveOrder.deliveredAt,
    queryFn: async () => (await orderApi.getLateness(order.orderId)).result });
  const mode = cancellation.isSuccess ? cancelMode(effectiveOrder, role, request, lateness.data?.responsibleLateHours) : null;

  return (
    <>
      {request ? <RequestCard order={effectiveOrder} role={role} request={request} /> : null}
      {mode ? <Button
        title={mode === 'request' ? t('cancellationCard.yeu_cau_huy') : t('cancellationCard.huy_don')}
        variant="secondary"
        onPress={() => setOpen(true)}
      /> : null}
      {open && mode ? <CancelSheet order={effectiveOrder} role={role} mode={mode} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RequestCard({ order, role, request }: { order: OrderDto; role: OrderRole; request: CancellationDto }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const respond = useRespondCancellation(order);
  const once = useSingleFlight();
  const [error, setError] = React.useState<string | null>(null);
  const [answer, setAnswer] = React.useState<boolean | null>(null);

  const explain = request.status === 'AWAITING_ADMIN_DECISION' ? t('cancellationCard.awaitingConfirm')
    : request.status === 'AUTO_APPROVED' && request.expiresAt ? t('cancellationCard.timeout')
      : request.status === 'AUTO_APPROVED' && request.refundPercent ? t('cancellationCard.late')
        : request.status === 'REJECTED' && !request.decisionId ? t(request.respondedBy ? 'cancellationCard.rejected' : 'cancellationCard.closedByDelivery')
          : null;

  const send = (accept: boolean) => {
    setError(null);
    setAnswer(accept);
    void once(() => respond.mutateAsync({
      accept,
      expectedAttemptId: request.attemptId ?? undefined,
    }).catch((err) => setError(cancellationErrorMessage(err))));
  };

  return (
    <Card>
      <PrivateAttachments kind="cancellation" id={order.orderId} canUpload={false} />
      <View style={styles.titleRow}>
        <Text style={styles.section}>{cancellationTitle(request.status)}</Text>
        {request.status === 'PENDING' ? <Badge label={t('cancellationCard.cho_phan_hoi')} tone="warning" /> : null}
      </View>
      <Line label={t('cancellationCard.nguoi_gui')} value={SIDE_LABEL[request.requestedByRole]} />
      <Line label={t('cancellationCard.ly_do')} value={reasonLabel(request.reasonCode)} />
      {request.note ? <Text style={styles.text}>{request.note}</Text> : null}
      <Line label={t('cancellationCard.thoi_gian')} value={formatDateTime(request.createdAt)} />
      {request.status === 'PENDING' && request.expiresAt ? <Line label={t('cancellationCard.answerBy')} value={formatDateTime(request.expiresAt)} /> : null}
      {explain ? <Text style={styles.muted}>{explain}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {canConfirm(request, order) ? (
        <Button title={t('cancellationCard.confirmCancel')} variant="danger" loading={respond.isPending} onPress={() => send(true)} />
      ) : null}
      {request.status === 'REJECTED' && isRunning(order) ? (
        <Button title={t('cancellationCard.openDispute')} variant="secondary"
          onPress={() => router.push({ pathname: '/trust/disputes', params: { orderId: order.orderId } })} />
      ) : null}
      {canRespond(request, role) && isBeforeDelivery(order) ? (
        <View style={styles.actions}>
          <Button
            title={t('cancellationCard.tu_choi_huy_don')}
            variant="secondary"
            style={styles.flex}
            loading={respond.isPending && answer === false}
            disabled={respond.isPending}
            onPress={() => send(false)}
          />
          <Button
            title={t('cancellationCard.dong_y_huy_don')}
            variant="danger"
            style={styles.flex}
            loading={respond.isPending && answer === true}
            disabled={respond.isPending}
            onPress={() => send(true)}
          />
        </View>
      ) : request.status === 'PENDING' ? (
        <Text style={styles.muted}>{t('cancellationCard.dang_cho_ben_con_lai')}</Text>
      ) : null}
    </Card>
  );
}

function CancelSheet({ order, role, mode, onClose }: { order: OrderDto; role: OrderRole; mode: CancelMode; onClose: () => void }) {
  const t = useT();
  const styles = useStyles();
  const backdropRef = React.useRef<View | null>(null);
  const keyboardInset = useKeyboardInset(backdropRef);
  const queryClient = useQueryClient();
  const cancel = useCancelOrder(order);
  const once = useSingleFlight();
  const initialPending = getPendingCancelAttempt(order.orderId, role);
  const [reasonCode, setReasonCode] = React.useState(initialPending?.reasonCode ?? '');
  const [note, setNote] = React.useState(initialPending?.note ?? '');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    void loadPendingCancelAttempt(order.orderId, role).then((pending) => {
      if (!active || !pending) return;
      setReasonCode((prev) => prev || pending.reasonCode);
      setNote((prev) => prev || pending.note);
      if (pending.uncertain) {
        void queryClient.invalidateQueries({ queryKey: qk.order(order.orderId) });
        void queryClient.invalidateQueries({ queryKey: qk.orderCancellation(order.orderId) });
      }
    });
    return () => { active = false; };
  }, [order.orderId, queryClient, role]);

  const required = noteRequired(mode, reasonCode);
  const invalidNote = noteError(mode, reasonCode, note);

  const submit = () => {
    setError(null);
    const trimmedNote = note.trim() || undefined;
    const sig = cancelAttemptSignature(order.orderId, reasonCode, trimmedNote);
    void once(async () => {
      try {
        const reconciliation = await reconcileCancelAttempt(
          order.orderId,
          role,
          sig,
          async () => (await orderApi.getCancellation(order.orderId)).result,
        );
        if (reconciliation.status === 'reconciled-exists') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: qk.order(order.orderId) }),
            queryClient.invalidateQueries({ queryKey: qk.orderCancellation(order.orderId) }),
          ]);
          onClose();
          return;
        }
        const attempt = await prepareCancelAttempt(order.orderId, role, reasonCode, trimmedNote, newIdempotencyKey);
        try {
          await cancel.mutateAsync({ body: { reasonCode, note: trimmedNote }, idempotencyKey: attempt.key });
          await clearCancelAttempt(order.orderId, role, attempt.key);
          onClose();
        } catch (err) {
          if (isUncertainCancelError(err)) {
            await markCancelAttemptUncertain(order.orderId, role, attempt.key);
            void queryClient.invalidateQueries({ queryKey: qk.order(order.orderId) });
            void queryClient.invalidateQueries({ queryKey: qk.orderCancellation(order.orderId) });
          } else {
            await clearCancelAttempt(order.orderId, role, attempt.key);
          }
          setError(cancellationErrorMessage(err));
        }
      } catch (err) {
        setError(cancellationErrorMessage(err));
      }
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View ref={backdropRef} collapsable={false} style={[styles.backdrop, keyboardInset > 0 && { paddingBottom: keyboardInset }]}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <Text style={styles.title}>
            {mode === 'request' ? t('cancellationCard.yeu_cau_huy_don_hang') : t('cancellationCard.huy_don_hang')}
          </Text>
          <Text style={styles.muted}>
            {mode === 'immediate' ? t('cancellationCard.don_chua_thanh_toan_nen') : mode === 'late' ? t('cancellationCard.helpLate') : t('cancellationCard.don_da_thanh_toan_nen')}
          </Text>
          <Text style={styles.label}>{t('cancellationCard.ly_do')}</Text>
          <PrivateAttachments kind="cancellation" id={order.orderId} />
          {CANCEL_REASONS[role].map((r) => (
            <OptionRow key={r.code} kind="radio" label={r.label} selected={reasonCode === r.code} onPress={() => setReasonCode(r.code)} />
          ))}
          <TextField
            label={required ? t('cancellationCard.ghi_chu_bat_buoc') : t('cancellationCard.ghi_chu_khong_bat_buoc')}
            value={note}
            onChangeText={setNote}
            maxLength={NOTE_MAX}
            multiline
            error={note.length > 0 ? (invalidNote ?? undefined) : undefined}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title={mode === 'request' ? t('cancellationCard.gui_yeu_cau_huy') : t('cancellationCard.xac_nhan_huy_don')}
            variant="danger"
            loading={cancel.isPending}
            disabled={!reasonCode || invalidNote !== null}
            onPress={submit}
          />
          <Button title={t('cancellationCard.dong')} variant="secondary" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.text}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  section: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text, flexShrink: 1 },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text, flexShrink: 1, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, flexShrink: 1 },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { flexGrow: 0, maxHeight: '90%', backgroundColor: colors.card, borderTopLeftRadius: radius.modal, borderTopRightRadius: radius.modal },
  sheetBody: { padding: spacing.xl, gap: spacing.md },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text },
}));
