import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { trustApi } from '../../../api/trustApi';
import { canConfirmReschedule, canRecordContact, canReportNoShow } from './onsiteIncidentPolicy.js';
import styles from './OrderFlow.module.css';

export default function OnsiteIncidentPanel({ order, role }) {
  const t = useTranslations('onsiteIncident');
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  const [channel, setChannel] = useState('CHAT');
  const [contactNote, setContactNote] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [confirmReason, setConfirmReason] = useState('');
  const [type, setType] = useState('NO_SHOW');
  const [description, setDescription] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [locationSignal, setLocationSignal] = useState('');

  useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, []);
  useEffect(() => {
    let active = true;
    trustApi.getOnsiteIncident(order.orderId).then(response => {
      if (active) { setIncident(response.result); setError(''); }
    }).catch(err => { if (active) setError(err?.message || t('loadFailed')); });
    return () => { active = false; };
  }, [order.orderId, revision, t]);

  const run = async (action) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await action();
      if (response?.result?.orderId !== order.orderId) throw new Error(t('receiptMismatch'));
      setIncident(response.result);
      setRevision(value => value + 1);
    } catch (err) { setError(err?.message || t('actionFailed')); }
    finally { setBusy(false); }
  };
  const active = ['CONFIRMED', 'IN_PROGRESS'].includes(order.orderStatus) && incident?.status !== 'CASE_OPENED';
  const mayContact = now > 0 && canRecordContact(order, incident, now);
  const mayNoShow = now > 0 && canReportNoShow(order, incident, role, now);
  const mayConfirm = canConfirmReschedule(incident, role);
  const proposedStart = Date.parse(start);
  const proposedEnd = Date.parse(end);
  const canPropose = Number.isFinite(proposedStart) && Number.isFinite(proposedEnd) && proposedStart > now && proposedEnd > proposedStart && !!rescheduleReason.trim();
  const canReport = type === 'NO_SHOW' ? mayNoShow : ['SAFETY_HAZARD', 'SCOPE_MISMATCH'].includes(type) && !!evidenceUrl.trim();
  const present = incident?.notices?.filter(row => row.noticeType === 'CONTACT_ATTEMPT' && row.actorRole === role).length ?? 0;

  return <section className={styles.panel} aria-label={t('title')}>
    <strong>{t('title')}</strong>
    {!incident && !error ? <p>{t('loading')}</p> : null}
    {error ? <p role="alert" className={styles.warn}>{error}</p> : null}
    {incident ? <>
      <p>{t('status')}: {incident.status} · {t('contacts', { p0: present })}</p>
      {incident.effectiveScheduledStart ? <p>{t('scheduled')}: {new Date(incident.effectiveScheduledStart).toLocaleString()}</p> : null}
      {incident.disputeId ? <p>{t('caseOpened', { p0: incident.disputeId })}</p> : null}
      {incident.rescheduleStatus === 'AWAITING_COUNTERPART_CONFIRMATION' ? <p>{t('proposalPending', {
        p0: new Date(incident.proposedScheduledStart).toLocaleString(), p1: new Date(incident.proposedScheduledEnd).toLocaleString(),
      })}</p> : null}
      {mayConfirm ? <form onSubmit={event => { event.preventDefault(); if (!confirmReason.trim()) return;
        void run(() => trustApi.confirmOnsiteReschedule({ orderId: order.orderId,
          proposedStart: incident.proposedScheduledStart, proposedEnd: incident.proposedScheduledEnd,
          reason: confirmReason.trim(), expectedVersion: incident.version })); }}>
        <label>{t('confirmReason')}<textarea className={styles.input} value={confirmReason} onChange={event => setConfirmReason(event.target.value)} /></label>
        <button type="submit" disabled={busy || !confirmReason.trim()}>{t('confirmReschedule')}</button>
      </form> : null}
      {mayContact ? <form onSubmit={event => { event.preventDefault(); if (!contactNote.trim()) return;
        void run(() => trustApi.recordOnsiteContact({ orderId: order.orderId, channel, note: contactNote.trim() })); }}>
        <label>{t('channel')}<select className={styles.input} value={channel} onChange={event => setChannel(event.target.value)}><option value="CHAT">{t('chat')}</option><option value="PHONE">{t('phone')}</option></select></label>
        <label>{t('contactNote')}<textarea className={styles.input} value={contactNote} onChange={event => setContactNote(event.target.value)} /></label>
        <button type="submit" disabled={busy || !contactNote.trim()}>{t('recordContact')}</button>
      </form> : null}
      {active ? <form onSubmit={event => { event.preventDefault(); if (!canPropose) return;
        void run(() => trustApi.proposeOnsiteReschedule({ orderId: order.orderId,
          proposedStart: new Date(proposedStart).toISOString(), proposedEnd: new Date(proposedEnd).toISOString(),
          reason: rescheduleReason.trim(), expectedVersion: incident.version })); }}>
        <h3>{t('reschedule')}</h3>
        <label>{t('newStart')}<input className={styles.input} type="datetime-local" value={start} onChange={event => setStart(event.target.value)} /></label>
        <label>{t('newEnd')}<input className={styles.input} type="datetime-local" value={end} onChange={event => setEnd(event.target.value)} /></label>
        <label>{t('reason')}<textarea className={styles.input} value={rescheduleReason} onChange={event => setRescheduleReason(event.target.value)} /></label>
        <button type="submit" disabled={busy || !canPropose}>{t('proposeReschedule')}</button>
      </form> : null}
      {['CONFIRMED', 'IN_PROGRESS', 'DELIVERED'].includes(order.orderStatus) && !incident.disputeId ? <form onSubmit={event => {
        event.preventDefault(); if (!canReport || !description.trim()) return;
        void run(() => trustApi.reportOnsiteIncident({ orderId: order.orderId, incidentType: type,
          description: description.trim(), ...(evidenceUrl.trim() && { evidenceUrl: evidenceUrl.trim() }),
          ...(locationSignal.trim() && { locationSignal: locationSignal.trim() }) })); }}>
        <h3>{t('report')}</h3>
        <label>{t('incidentType')}<select className={styles.input} value={type} onChange={event => setType(event.target.value)}>
          <option value="NO_SHOW">{t('noShow')}</option><option value="SAFETY_HAZARD">{t('safety')}</option><option value="SCOPE_MISMATCH">{t('scopeMismatch')}</option>
        </select></label>
        {type === 'NO_SHOW' && !mayNoShow ? <p>{t('noShowWait')}</p> : null}
        <label>{t('description')}<textarea className={styles.input} value={description} onChange={event => setDescription(event.target.value)} /></label>
        <label>{t('evidence')}<input className={styles.input} value={evidenceUrl} onChange={event => setEvidenceUrl(event.target.value)} /></label>
        <label>{t('location')}<input className={styles.input} value={locationSignal} onChange={event => setLocationSignal(event.target.value)} /></label>
        <button type="submit" disabled={busy || !canReport || !description.trim()}>{t('submitReport')}</button>
      </form> : null}
    </> : null}
  </section>;
}
