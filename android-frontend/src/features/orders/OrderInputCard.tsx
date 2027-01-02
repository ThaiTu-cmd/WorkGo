import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text } from 'react-native';
import { ApiError, orderErrorMessage } from '@/api/errors';
import { orderApi } from '@/api/orderApi';
import { qk } from '@/api/queryKeys';
import type { OrderDto, OrderRole } from '@/api/types';
import { useT } from '@/i18n';
import { Button, Card, font, fonts, makeStyles, TextField } from '@/ui';
import { orderInputText } from './orderInputText';

export function OrderInputCard({ order, role }: { order: OrderDto; role: OrderRole }) {
  const t = useT();
  const styles = useStyles();
  const queries = useQueryClient();
  const [requirements, setRequirements] = useState('');
  const [none, setNone] = useState(false);
  const [values, setValues] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const inputs = useQuery({ queryKey: [...qk.order(order.orderId), 'inputs'], queryFn: async () => {
    try { return (await orderApi.getInputs(order.orderId)).result; }
    catch (e) { if (e instanceof ApiError && e.code === 3051) return null; throw e; }
  }});
  const agreement = useQuery({ queryKey: [...qk.order(order.orderId), 'agreement'], queryFn: async () => (await orderApi.getAgreement(order.orderId)).result });
  const row = inputs.data;
  const stored = row ? orderInputText(row.requirements, row.submittedValues) : null;
  const current = agreement.data?.at(-1);
  const editable = ['PENDING_PAYMENT', 'CONFIRMED'].includes(order.orderStatus);
  const version = { checklistVersion: row?.checklistVersion ?? 0, expectedVersion: row?.version ?? -1 };
  const mutation = useMutation({ mutationFn: (send: () => Promise<unknown>) => send(),
    onSuccess: () => { setError(''); },
    onError: e => setError(orderErrorMessage(e)),
    onSettled: async () => {
      await Promise.all([qk.order(order.orderId), qk.orderExecution(order.orderId), qk.orderHistory(order.orderId), qk.orders(role)]
        .map(queryKey => queries.invalidateQueries({ queryKey })));
    },
  });
  const run = (send: () => Promise<unknown>) => { if (!mutation.isPending) mutation.mutate(send); };
  return <Card>
    <Text accessibilityRole="header" style={styles.title}>{t('orderInputs.title')}</Text>
    {(error || inputs.error || agreement.error) ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error || orderErrorMessage(inputs.error ?? agreement.error)}</Text> : null}
    <Button title={t('orderInputs.retry')} variant="secondary" size="sm" disabled={mutation.isPending} onPress={() => { void inputs.refetch(); void agreement.refetch(); }} />
    {row ? <>
      <Text selectable style={styles.text}>{row.requirements === '[]' ? t('orderInputs.none') : stored?.requirements}</Text>
      {row.submittedValues ? <><Text style={styles.label}>{t('orderInputs.stored')}</Text><Text selectable style={styles.text}>{stored?.submittedValues}</Text></> : null}
      {row.missingReason ? <Text style={styles.warning}>{row.missingReason}</Text> : null}
      {row.acceptedAt ? <Text style={styles.success}>{t('orderInputs.accepted')}</Text> : row.responseDueAt ? <Text style={styles.muted}>{t('orderInputs.waiting')} {new Date(row.responseDueAt).toLocaleString()}</Text> : null}
    </> : <Text style={styles.muted}>{t('orderInputs.pending')}</Text>}
    {editable && current && inputs.isSuccess && !row?.clientConfirmedAt && role === 'PROVIDER' ? <>
      <TextField label={t('orderInputs.proposal')} value={requirements} onChangeText={setRequirements} multiline editable={!mutation.isPending && !none} />
      <Button title={`${none ? '✓ ' : ''}${t('orderInputs.none')}`} variant="secondary" onPress={() => setNone(v => !v)} disabled={mutation.isPending} />
      <Button title={t('orderInputs.propose')} loading={mutation.isPending} disabled={!none && !requirements.trim()}
        onPress={() => run(() => orderApi.proposeInputs(order.orderId, { agreementVersion: current.versionNo, requirements: none ? [] : requirements.split('\n').map(x => x.trim()).filter(Boolean) }))} />
    </> : null}
    {editable && row && !row.clientConfirmedAt && role === 'CLIENT' ? <Button title={t('orderInputs.confirm')} loading={mutation.isPending} onPress={() => run(() => orderApi.confirmInputs(order.orderId, version))} /> : null}
    {editable && row?.clientConfirmedAt && !row.acceptedAt && !row.responseDueAt && role === 'CLIENT' ? <>
      <TextField label={t('orderInputs.values')} value={values} onChangeText={setValues} multiline editable={!mutation.isPending} />
      <Button title={t('orderInputs.submit')} loading={mutation.isPending} disabled={!values.trim()} onPress={() => run(() => orderApi.submitInputs(order.orderId, { ...version, values: { description: values.trim() } }))} />
    </> : null}
    {editable && row?.responseDueAt && !row.acceptedAt && role === 'PROVIDER' ? <>
      <Button title={t('orderInputs.accept')} loading={mutation.isPending} onPress={() => run(() => orderApi.reviewInputs(order.orderId, { ...version, sufficient: true }))} />
      <TextField label={t('orderInputs.missing')} value={reason} onChangeText={setReason} multiline editable={!mutation.isPending} />
      <Button title={t('orderInputs.reject')} disabled={!reason.trim()} loading={mutation.isPending} onPress={() => run(() => orderApi.reviewInputs(order.orderId, { ...version, sufficient: false, missingReason: reason.trim() }))} />
    </> : null}
  </Card>;
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  success: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.success },
  warning: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.warning },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
