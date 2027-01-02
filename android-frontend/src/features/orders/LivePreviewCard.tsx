import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import * as React from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { orderApi, type PreviewDto } from '@/api/orderApi';
import type { OrderDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { useT , useT as useUiCopy } from '@/i18n';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Button, Card, font, fonts, makeStyles, spacing, TextField } from '@/ui';

const requestKey = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : value & 3 | 8).toString(16);
  });

export function LivePreviewCard({ order }: { order: OrderDto }) {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const { claims } = useAuth();
  const userId = claims?.userId;
  const client = useQueryClient();
  const once = useSingleFlight();
  const id = order.orderId;
  const previews = useQuery({ queryKey: ['previews', id, userId], queryFn: async () => (await orderApi.listPreviews(id)).result });
  const active = previews.data?.find(item => item.activeSlot != null);
  const detail = useQuery({ queryKey: ['preview', id, active?.id, userId], enabled: !!active,
    queryFn: async () => (await orderApi.getPreview(id, active!.id)).result });
  const [schedule, setSchedule] = React.useState('');
  const [note, setNote] = React.useState('');
  const [spaceName, setSpaceName] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [now, setNow] = React.useState(0);
  const pending = React.useRef<{ key: string; scheduledAt: string; version: number } | null>(null);
  React.useEffect(() => { const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 30_000); return () => { clearTimeout(first); clearInterval(timer); }; }, []);
  const refresh = async () => { await client.invalidateQueries({ queryKey: ['previews', id] }); await client.invalidateQueries({ queryKey: ['preview', id] }); };
  const run = (work: () => Promise<{ result: PreviewDto }>) => {
    void once(async () => {
      setBusy(true); setError('');
      try {
        const response = await work();
        if (response.result?.orderId !== id) throw new Error(t('livePreview.invalidReceipt'));
        await refresh();
      } catch (cause) { setError((cause as { status?: number })?.status === 503 ? t('livePreview.meetUnavailable')
        : cause instanceof Error ? cause.message : t('livePreview.actionFailed')); await refresh(); }
      finally { setBusy(false); }
    });
  };
  const command = (action: string) => {
    if (!active) return;
    run(() => orderApi.commandPreview(id, active.id, { expectedVersion: active.version, action,
      ...(action === 'RESCHEDULE' ? { scheduledAt: new Date(schedule).toISOString() } : {}),
      ...(action === 'CONFIRM' ? {} : { note: note.trim() }) }));
  };
  const request = () => {
    if (!Number.isInteger(order.version) || !Number.isFinite(Date.parse(schedule))) { setError(t('livePreview.scheduleRequired')); return; }
    const scheduledAt = new Date(schedule).toISOString();
    if (!pending.current || pending.current.scheduledAt !== scheduledAt || pending.current.version !== order.version)
      pending.current = { key: requestKey(), scheduledAt, version: order.version! };
    run(() => orderApi.requestPreview(id, { requestKey: pending.current!.key, expectedOrderVersion: pending.current!.version,
      scheduledAt: pending.current!.scheduledAt }));
  };
  const authorize = () => {
    void once(async () => {
      setBusy(true); setError('');
      try {
        const response = await orderApi.startMeetAuthorization();
        const url = response.result?.authorizationUrl;
        if (!url?.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')) throw new Error(t('livePreview.invalidReceipt'));
        await WebBrowser.openBrowserAsync(url);
      } catch (cause) { setError((cause as { status?: number })?.status === 503 ? t('livePreview.meetUnavailable')
        : cause instanceof Error ? cause.message : t('livePreview.meetUnavailable')); }
      finally { setBusy(false); }
    });
  };
  const events = detail.data?.events ?? [];
  const canConfirm = active?.status === 'REQUESTED' && active.scheduleProposerId !== userId;
  const canNoShow = active?.status === 'CONFIRMED' && now >= Date.parse(active.scheduledAt) + 900_000 && events.some(event => event.type === 'CONTACT');
  const host = !!active && active.hostUserId === userId;
  return <Card>
    <Text style={styles.title}>{t('livePreview.title')}</Text>
    <Text style={styles.muted}>{t('livePreview.timerPaused', { p0: active?.pauseActive ? t('livePreview.yes') : t('livePreview.no') })}</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {previews.isError ? <Button title={t('livePreview.reload')} onPress={() => void refresh()} /> : null}
    {!active && order.orderStatus === 'DELIVERED' ? <>
      <TextField label={t('livePreview.schedule')} placeholder={uiCopy('ui.c49a71031e0')} value={schedule} onChangeText={setSchedule} />
      <Button title={t('livePreview.request')} disabled={busy || !schedule} onPress={request} />
    </> : null}
    {active ? <View style={styles.stack}>
      <Text style={styles.meta}>{active.status} · {active.scheduledAt}</Text><Text style={styles.muted}>{active.roomStatus}{active.lastError ? ` · ${active.lastError}` : ''}</Text>
      {active.meetingUri ? <Button title={t('livePreview.join')} onPress={() => void Linking.openURL(active.meetingUri!)} /> : null}
      <TextField label={t('livePreview.note')} value={note} onChangeText={setNote} multiline />
      {canConfirm ? <Button title={t('livePreview.confirm')} disabled={busy} onPress={() => command('CONFIRM')} /> : null}
      <TextField label={t('livePreview.newSchedule')} placeholder={uiCopy('ui.c49a71031e0')} value={schedule} onChangeText={setSchedule} />
      <Button title={t('livePreview.reschedule')} disabled={busy || !note.trim() || !Number.isFinite(Date.parse(schedule))} onPress={() => command('RESCHEDULE')} />
      {active.status === 'REQUESTED' && active.scheduleProposerId !== userId ? <Button title={t('livePreview.reject')} disabled={busy || !note.trim()} onPress={() => command('REJECT')} /> : null}
      <Button title={t('livePreview.cancel')} disabled={busy || !note.trim()} onPress={() => command('CANCEL')} />
      {active.status === 'CONFIRMED' ? <>
        <Button title={t('livePreview.contact')} disabled={busy || !note.trim()} onPress={() => command('CONTACT')} />
        {canNoShow ? <Button title={t('livePreview.noShow')} disabled={busy || !note.trim()} onPress={() => command('NO_SHOW')} /> : null}
        {active.roomStatus === 'READY' && now >= Date.parse(active.scheduledAt) ? <Button title={t('livePreview.viewed')} disabled={busy || !note.trim()} onPress={() => command('VIEWED')} /> : null}
        <Button title={t('livePreview.meetError')} disabled={busy || !note.trim()} onPress={() => command('MEET_ERROR')} />
      </> : null}
      {host && active.status === 'CONFIRMED' && active.roomStatus === 'NOT_CREATED' ? <>
        <Button title={t('livePreview.authorizeMeet')} disabled={busy} onPress={authorize} />
        <Button title={t('livePreview.createRoom')} disabled={busy} onPress={() => run(() => orderApi.createPreviewRoom(id, active.id, active.version))} />
      </> : null}
      {host ? <Button title={t('livePreview.disconnect')} disabled={busy} onPress={() => Alert.alert(t('livePreview.disconnectConfirm'), '', [
        { text: t('livePreview.cancel'), style: 'cancel' },
        { text: t('livePreview.disconnect'), style: 'destructive', onPress: () => { void once(async () => {
          setBusy(true); try { const response = await orderApi.disconnectMeetAuthorization();
            if (response.result !== true) throw new Error(t('livePreview.invalidReceipt')); setError(t('livePreview.disconnected'));
          } catch (cause) { setError(cause instanceof Error ? cause.message : t('livePreview.actionFailed')); }
          finally { setBusy(false); }
        }); } },
      ])} /> : null}
      {host && ['CREATING','NEEDS_RECONCILIATION'].includes(active.roomStatus) ? <>
        <TextField label={t('livePreview.spaceName')} value={spaceName} onChangeText={setSpaceName} />
        <Button title={t('livePreview.reconcile')} disabled={busy || !spaceName.trim()} onPress={() => run(() => orderApi.reconcilePreviewRoom(id, active.id, active.version, spaceName.trim()))} />
      </> : null}
    </View> : null}
  </Card>;
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  meta: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  stack: { gap: spacing.sm },
}));
