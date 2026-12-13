'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { decodeToken, orderApi, useAuthToken } from '../../../../components/shell/backend';
import { previewActions } from './livePreviewPolicy';

export default function LivePreviewPanel({ order }) {
  const t = useTranslations('livePreview');
  const token = useAuthToken();
  const userId = decodeToken(token)?.userId;
  const [list, setList] = useState([]);
  const [detail, setDetail] = useState(null);
  const [scheduledAt, setScheduledAt] = useState('');
  const [note, setNote] = useState('');
  const [spaceName, setSpaceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nonce, setNonce] = useState(0);
  const pending = useRef(null);
  const active = list.find(item => item.activeSlot != null);
  const actions = previewActions(active, userId, Date.now(), detail?.events ?? []);

  useEffect(() => {
    let alive = true;
    orderApi.listPreviews(order.orderId).then(async response => {
      if (!alive) return;
      const rows = response?.result;
      if (!Array.isArray(rows) || rows.some(row => row.orderId !== order.orderId)) throw new Error(t('invalidReceipt'));
      setList(rows);
      const current = rows.find(row => row.activeSlot != null);
      if (current) {
        const loaded = await orderApi.getPreview(order.orderId, current.id);
        if (alive && loaded?.result?.session?.id === current.id && loaded.result.session.orderId === order.orderId) setDetail(loaded.result);
      } else setDetail(null);
      if (alive) setError('');
    }).catch(err => { if (alive) setError(err?.message || t('loadFailed')); });
    return () => { alive = false; };
  }, [order.orderId, nonce, t]);

  const refresh = () => setNonce(value => value + 1);
  const run = async (operation) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await operation();
      if (response?.result?.orderId !== order.orderId) throw new Error(t('invalidReceipt'));
      refresh();
    } catch (err) { setError(err?.status === 503 ? t('meetUnavailable') : err?.message || t('actionFailed')); refresh(); }
    finally { setBusy(false); }
  };
  const command = action => run(() => orderApi.commandPreview(order.orderId, active.id, {
    expectedVersion: active.version, action,
    ...(action === 'RESCHEDULE' ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
    ...(action !== 'CONFIRM' ? { note: note.trim() } : {}),
  }));
  const request = () => {
    if (!scheduledAt || !Number.isFinite(Date.parse(scheduledAt)) || !Number.isInteger(order.version)) { setError(t('scheduleRequired')); return; }
    const iso = new Date(scheduledAt).toISOString();
    if (!pending.current || pending.current.scheduledAt !== iso || pending.current.version !== order.version)
      pending.current = { key: crypto.randomUUID(), scheduledAt: iso, version: order.version };
    run(() => orderApi.requestPreview(order.orderId, { requestKey: pending.current.key,
      expectedOrderVersion: pending.current.version, scheduledAt: pending.current.scheduledAt }));
  };
  const connectMeet = async () => {
    setBusy(true); setError('');
    try {
      const response = await orderApi.startMeetAuthorization();
      const url = new URL(response?.result?.authorizationUrl);
      if (url.origin !== 'https://accounts.google.com') throw new Error(t('invalidReceipt'));
      window.location.assign(url.toString());
    } catch (err) { setError(err?.status === 503 ? t('meetUnavailable') : err?.message || t('meetUnavailable')); setBusy(false); }
  };

  return <section style={{ padding: 16, border: '1px solid var(--wg-border)', borderRadius: 12, margin: '16px 0' }}>
    <h3>{t('title')}</h3>
    <p>{t('timerPaused', { p0: active?.pauseActive ? t('yes') : t('no') })}</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={refresh}>{t('reload')}</button>
    {!active && order.orderStatus === 'DELIVERED' && <div>
      <label>{t('schedule')}<input type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} /></label>
      <button type="button" disabled={busy || !scheduledAt} onClick={request}>{t('request')}</button>
    </div>}
    {active && <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
      <p>{t('status')}: {active.status} · {t('schedule')}: {new Date(active.scheduledAt).toLocaleString()}</p>
      <p>{t('roomStatus')}: {active.roomStatus}{active.lastError ? ` · ${active.lastError}` : ''}</p>
      {active.meetingUri && <a href={active.meetingUri} target="_blank" rel="noreferrer">{t('join')}</a>}
      <label>{t('note')}<textarea value={note} onChange={event => setNote(event.target.value)} /></label>
      {actions.confirm && <button type="button" disabled={busy} onClick={() => command('CONFIRM')}>{t('confirm')}</button>}
      <label>{t('newSchedule')}<input type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} /></label>
      <button type="button" disabled={busy || !note.trim() || !scheduledAt} onClick={() => command('RESCHEDULE')}>{t('reschedule')}</button>
      {active.scheduleProposerId !== userId && active.status === 'REQUESTED' && <button type="button" disabled={busy || !note.trim()} onClick={() => command('REJECT')}>{t('reject')}</button>}
      <button type="button" disabled={busy || !note.trim()} onClick={() => command('CANCEL')}>{t('cancel')}</button>
      {active.status === 'CONFIRMED' && <>
        <button type="button" disabled={busy || !note.trim()} onClick={() => command('CONTACT')}>{t('contact')}</button>
        {actions.noShow && <button type="button" disabled={busy || !note.trim()} onClick={() => command('NO_SHOW')}>{t('noShow')}</button>}
        {active.roomStatus === 'READY' && Date.now() >= Date.parse(active.scheduledAt) && <button type="button" disabled={busy || !note.trim()} onClick={() => command('VIEWED')}>{t('viewed')}</button>}
        <button type="button" disabled={busy || !note.trim()} onClick={() => command('MEET_ERROR')}>{t('meetError')}</button>
      </>}
      {actions.room && <><button type="button" disabled={busy} onClick={connectMeet}>{t('authorizeMeet')}</button>
        <button type="button" disabled={busy} onClick={() => run(() => orderApi.createPreviewRoom(order.orderId, active.id, active.version))}>{t('createRoom')}</button></>}
      {active.hostUserId === userId && <button type="button" disabled={busy} onClick={async () => {
        if (!window.confirm(t('disconnectConfirm'))) return;
        setBusy(true);
        try { const response = await orderApi.disconnectMeetAuthorization(); if (response?.result !== true) throw new Error(t('invalidReceipt')); setError(t('disconnected')); }
        catch (err) { setError(err?.message || t('actionFailed')); }
        finally { setBusy(false); }
      }}>{t('disconnect')}</button>}
      {active.hostUserId === userId && ['CREATING','NEEDS_RECONCILIATION'].includes(active.roomStatus) && <>
        <label>{t('spaceName')}<input value={spaceName} onChange={event => setSpaceName(event.target.value)} /></label>
        <button type="button" disabled={busy || !spaceName.trim()} onClick={() => run(() => orderApi.reconcilePreviewRoom(order.orderId, active.id, active.version, spaceName.trim()))}>{t('reconcile')}</button>
      </>}
    </div>}
  </section>;
}
