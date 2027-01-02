import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Text } from 'react-native';

import { orderApi, type OrderTimerDto } from '@/api/orderApi';
import { orderErrorMessage } from '@/api/errors';
import type { OrderDto, OrderRole } from '@/api/types';
import { useT , useT as useUiCopy } from '@/i18n';
import { Button, Card, font, fonts, makeStyles, TextField } from '@/ui';

export function timerSeconds(timer: OrderTimerDto | undefined, now: number): number | null {
  if (!timer) return null;
  if (timer.paused || !timer.resumeAt) return Math.max(0, timer.remainingSeconds ?? 0);
  const due = Date.parse(timer.resumeAt);
  return Number.isFinite(due) ? Math.max(0, Math.ceil((due - now) / 1000)) : null;
}

export function OrderTimerAndLatenessCard({ order, role }: { order: OrderDto; role: OrderRole }) {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const client = useQueryClient();
  const id = order.orderId;
  const [now, setNow] = React.useState(0);
  const [reason, setReason] = React.useState('');
  const [progress, setProgress] = React.useState('');
  const [evidence, setEvidence] = React.useState('');
  const [remedy, setRemedy] = React.useState('');
  const [remedyAt, setRemedyAt] = React.useState('');
  const [explanation, setExplanation] = React.useState('');
  const [explanationEvidence, setExplanationEvidence] = React.useState('');
  React.useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const handle = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearTimeout(initial); clearInterval(handle); };
  }, []);
  const timer = useQuery({ queryKey: ['orderTimer', id], queryFn: async () => (await orderApi.getTimer(id)).result });
  const late = useQuery({ queryKey: ['orderLateness', id], enabled: order.executionType === 'DIGITAL',
    queryFn: async () => (await orderApi.getLateness(id)).result });
  const refresh = () => { void client.invalidateQueries({ queryKey: ['orderTimer', id] });
    void client.invalidateQueries({ queryKey: ['orderLateness', id] }); };
  const extend = useMutation({ mutationFn: async () => {
    const result = (await orderApi.extendTimer(id, timer.data!.timerVersion, reason.trim())).result;
    if (result.orderId !== id || !result.extensionUsed) throw new Error(t('orderTimer.receiptMismatch'));
    return result;
  }, onSuccess: (result) => { client.setQueryData(['orderTimer', id], result); setReason(''); refresh(); }, onError: refresh });
  const sendProgress = useMutation({ mutationFn: async () => (await orderApi.submitLateProgress(id, {
    progressSummary: progress.trim(), evidenceRef: evidence.trim(), proposedRemedy: remedy.trim(),
    proposedRemedyAt: new Date(remedyAt).toISOString(),
  })).result, onSuccess: refresh, onError: refresh });
  const sendExplanation = useMutation({ mutationFn: async () => (await orderApi.submitLateExplanation(id, {
    explanationText: explanation.trim(), ...(explanationEvidence.trim() ? { evidenceRef: explanationEvidence.trim() } : {}),
  })).result, onSuccess: refresh, onError: refresh });
  const seconds = now > 0 ? timerSeconds(timer.data, now) : null;
  const canExtend = role === 'CLIENT' && order.orderStatus === 'DELIVERED' && timer.data &&
    !timer.data.paused && !timer.data.requiresNewDelivery && !timer.data.extensionUsed && seconds !== null && seconds > 0;
  const progressDue = Date.parse(late.data?.progressResponseDueAt ?? '');
  const canProgress = now > 0 && role === 'PROVIDER' && order.executionType === 'DIGITAL' && late.data?.late &&
    !late.data.officialProgressResponded && Number.isFinite(progressDue) && now <= progressDue;
  const explanationDue = late.data?.explanationDueAt ? Date.parse(late.data.explanationDueAt) : null;
  const canExplain = now > 0 && role === 'PROVIDER' && order.executionType === 'DIGITAL' && late.data?.verificationOpened &&
    !late.data.explanationSubmitted && (explanationDue === null || now <= explanationDue);
  const remedyTime = Date.parse(remedyAt);
  const timeLabel = seconds === null ? '—' : `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}m`;

  return <Card>
    <Text style={styles.title}>{t('orderTimer.title')}</Text>
    {timer.isPending ? <Text style={styles.muted}>{t('orderTimer.loading')}</Text> : null}
    {timer.isError ? <Text accessibilityRole="alert" style={styles.error}>{orderErrorMessage(timer.error)}</Text> : null}
    {timer.data ? <>
      <Text style={styles.timerValue}>{t(timer.data.paused ? 'orderTimer.paused' : timer.data.requiresNewDelivery ? 'orderTimer.newDelivery' : 'orderTimer.remaining')}: {timeLabel}</Text>
      {timer.data.extensionUsed ? <Text style={styles.muted}>{t('orderTimer.extended')}{timer.data.extensionReason ? `: ${timer.data.extensionReason}` : ''}</Text> : null}
    </> : null}
    {canExtend ? <>
      <TextField label={t('orderTimer.reason')} value={reason} onChangeText={setReason} multiline maxLength={1000} />
      <Button title={t('orderTimer.extend')} disabled={!reason.trim()} loading={extend.isPending}
        onPress={() => void extend.mutateAsync().catch(() => undefined)} />
    </> : null}
    {extend.error ? <Text accessibilityRole="alert" style={styles.error}>{orderErrorMessage(extend.error)}</Text> : null}
    {late.data?.late ? <Text style={styles.warning}>{t('orderTimer.lateHours', { p0: String(late.data.responsibleLateHours) })} · {t('orderTimer.projectedPoints', { p0: String(late.data.projectedPenaltyPoints) })}</Text> : null}
    {late.isError ? <Text accessibilityRole="alert" style={styles.error}>{orderErrorMessage(late.error)}</Text> : null}
    {late.data?.officialProgressResponded ? <Text style={styles.success}>{t('orderTimer.progressRecorded')}</Text> : null}
    {canProgress ? <>
      <Text style={styles.muted}>{t('orderTimer.progressDue', { p0: new Date(progressDue).toLocaleString() })}</Text>
      <TextField label={t('orderTimer.progress')} value={progress} onChangeText={setProgress} multiline />
      <TextField label={t('orderTimer.evidence')} value={evidence} onChangeText={setEvidence} />
      <TextField label={t('orderTimer.remedy')} value={remedy} onChangeText={setRemedy} multiline />
      <TextField label={t('orderTimer.remedyAt')} value={remedyAt} onChangeText={setRemedyAt} placeholder={uiCopy('ui.c1cdbca8a06')} />
      <Button title={t('orderTimer.sendProgress')} loading={sendProgress.isPending}
        disabled={progress.trim().length < 10 || !evidence.trim() || remedy.trim().length < 10 || !Number.isFinite(remedyTime) || remedyTime <= now}
        onPress={() => void sendProgress.mutateAsync().catch(() => undefined)} />
    </> : null}
    {sendProgress.error ? <Text accessibilityRole="alert" style={styles.error}>{orderErrorMessage(sendProgress.error)}</Text> : null}
    {late.data?.explanationSubmitted ? <Text style={styles.success}>{t('orderTimer.explanationRecorded')}</Text> : null}
    {canExplain ? <>
      {explanationDue ? <Text style={styles.muted}>{t('orderTimer.explanationDue', { p0: new Date(explanationDue).toLocaleString() })}</Text> : null}
      <TextField label={t('orderTimer.explanation')} value={explanation} onChangeText={setExplanation} multiline />
      <TextField label={t('orderTimer.evidenceOptional')} value={explanationEvidence} onChangeText={setExplanationEvidence} />
      <Button title={t('orderTimer.sendExplanation')} loading={sendExplanation.isPending} disabled={explanation.trim().length < 10}
        onPress={() => void sendExplanation.mutateAsync().catch(() => undefined)} />
    </> : null}
    {sendExplanation.error ? <Text accessibilityRole="alert" style={styles.error}>{orderErrorMessage(sendExplanation.error)}</Text> : null}
  </Card>;
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  timerValue: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  warning: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.warning, fontVariant: ['tabular-nums'] },
  success: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.success },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
