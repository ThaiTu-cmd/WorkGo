import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { orderApi, orderErrorMessage } from '../../../api/orderApi';
import { canExtendTimer, canSubmitExplanation, canSubmitProgress, remainingTimerSeconds } from './orderTimerState.js';
import styles from './OrderFlow.module.css';

const formatRemaining = (seconds) => {
  if (seconds == null) return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
};

export default function OrderTimerAndLatenessPanel({ order, role }) {
  const t = useTranslations('orderTimer');
  const [timer, setTimer] = useState(null);
  const [late, setLate] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [progress, setProgress] = useState('');
  const [evidence, setEvidence] = useState('');
  const [remedy, setRemedy] = useState('');
  const [remedyAt, setRemedyAt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [explanationEvidence, setExplanationEvidence] = useState('');
  const [now, setNow] = useState(Date.now());
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    let active = true;
    const jobs = [orderApi.getTimer(order.orderId).then(r => { if (active) setTimer(r.result); })];
    if (order.executionType === 'DIGITAL') jobs.push(orderApi.getLateness(order.orderId).then(r => { if (active) setLate(r.result); }));
    Promise.all(jobs).catch(err => { if (active) setError(orderErrorMessage(err)); });
    return () => { active = false; };
  }, [order.orderId, order.orderStatus, order.executionType, reload]);

  const run = async (action, onSuccess) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await action();
      if (response?.result?.orderId !== order.orderId) throw new Error(t('receiptMismatch'));
      onSuccess(response.result);
      setReload(x => x + 1);
    } catch (err) { setError(orderErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const canProgress = canSubmitProgress(order, role, late, now);
  const canExplain = canSubmitExplanation(order, role, late, now);
  const remedyTime = Date.parse(remedyAt);
  return <section className={styles.panel} aria-label={t('title')}>
    <strong>{t('title')}</strong>
    {error && <p role="alert" className={styles.warn}>{error}</p>}
    {!timer && !error ? <p role="status">{t('loading')}</p> : null}
    {timer && <>
      <p>{timer.paused ? t('paused') : timer.requiresNewDelivery ? t('newDelivery') : t('remaining')}: {formatRemaining(remainingTimerSeconds(timer, now))}</p>
      {timer.extensionUsed && <p>{t('extended')}{timer.extensionReason ? `: ${timer.extensionReason}` : ''}</p>}
      {canExtendTimer(order, role, timer, now) && <form onSubmit={event => {
        event.preventDefault();
        if (!reason.trim()) return;
        void run(() => orderApi.extendTimer(order.orderId, timer.timerVersion, reason.trim()), result => { setTimer(result); setReason(''); });
      }}>
        <label>{t('reason')}<textarea className={styles.input} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} /></label>
        <button type="submit" disabled={busy || !reason.trim()}>{t('extend')}</button>
      </form>}
    </>}
    {order.executionType === 'DIGITAL' && late && <>
      {late.late && <p role="status">{t('lateHours', { p0: late.responsibleLateHours })} · {t('projectedPoints', { p0: late.projectedPenaltyPoints })}</p>}
      {late.officialProgressResponded && <p>{t('progressRecorded')}</p>}
      {canProgress && <form onSubmit={event => {
        event.preventDefault();
        if (!progress.trim() || !evidence.trim() || !remedy.trim() || !Number.isFinite(remedyTime) || remedyTime <= now) return;
        void run(() => orderApi.submitLateProgress(order.orderId, {
          progressSummary: progress.trim(), evidenceRef: evidence.trim(), proposedRemedy: remedy.trim(),
          proposedRemedyAt: new Date(remedyTime).toISOString(),
        }), setLate);
      }}>
        <p>{t('progressDue', { p0: new Date(late.progressResponseDueAt).toLocaleString() })}</p>
        <label>{t('progress')}<textarea className={styles.input} value={progress} onChange={event => setProgress(event.target.value)} /></label>
        <label>{t('evidence')}<input className={styles.input} value={evidence} onChange={event => setEvidence(event.target.value)} /></label>
        <label>{t('remedy')}<textarea className={styles.input} value={remedy} onChange={event => setRemedy(event.target.value)} /></label>
        <label>{t('remedyAt')}<input className={styles.input} type="datetime-local" value={remedyAt} onChange={event => setRemedyAt(event.target.value)} /></label>
        <button type="submit" disabled={busy || progress.trim().length < 10 || !evidence.trim() || remedy.trim().length < 10 || !Number.isFinite(remedyTime) || remedyTime <= now}>{t('sendProgress')}</button>
      </form>}
      {late.explanationSubmitted && <p>{t('explanationRecorded')}</p>}
      {canExplain && <form onSubmit={event => {
        event.preventDefault();
        if (explanation.trim().length < 10) return;
        void run(() => orderApi.submitLateExplanation(order.orderId, {
          explanationText: explanation.trim(), ...(explanationEvidence.trim() && { evidenceRef: explanationEvidence.trim() }),
        }), setLate);
      }}>
        {late.explanationDueAt && <p>{t('explanationDue', { p0: new Date(late.explanationDueAt).toLocaleString() })}</p>}
        <label>{t('explanation')}<textarea className={styles.input} value={explanation} onChange={event => setExplanation(event.target.value)} /></label>
        <label>{t('evidenceOptional')}<input className={styles.input} value={explanationEvidence} onChange={event => setExplanationEvidence(event.target.value)} /></label>
        <button type="submit" disabled={busy || explanation.trim().length < 10}>{t('sendExplanation')}</button>
      </form>}
    </>}
  </section>;
}
