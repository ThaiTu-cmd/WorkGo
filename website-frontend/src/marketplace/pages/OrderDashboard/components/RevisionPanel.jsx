import { useEffect, useState } from 'react';
import { useTranslations , useTranslations as useUiCopy } from 'next-intl';
import { orderApi, orderErrorMessage } from '../../../api/orderApi';
import styles from './OrderFlow.module.css';

export default function RevisionPanel({ order, role, digital, onUpdated, onOpenDispute }) {
  const uiCopy = useUiCopy('ui');

  const adviceTr = useTranslations('revisionAdvice');
  const [rows, setRows] = useState([]);
  const [reload, setReload] = useState(0);
  const [response, setResponse] = useState('');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    orderApi.getRevisions(order.orderId).then(res => { if (!cancelled) setRows(res.result); })
      .catch(e => { if (!cancelled) setError(orderErrorMessage(e)); });
    return () => { cancelled = true; };
  }, [order.orderId, order.orderStatus, reload]);
  const run = async send => {
    if (busy) return;
    setBusy(true); setError('');
    try { await send(); setResponse(''); setDeadline(''); onUpdated(); }
    catch (e) { setError(orderErrorMessage(e)); }
    finally { setBusy(false); setReload(x => x + 1); }
  };
  const parsedDeadline = new Date(deadline);
  const validDeadline = Number.isFinite(parsedDeadline.getTime());
  const firstRequestAt = rows.reduce((first, row) => {
    const time = Date.parse(row.requestedAt ?? row.createdAt ?? '');
    return Number.isFinite(time) ? Math.min(first, time) : first;
  }, Infinity);
  const needsSupport = Number(digital?.revisionsUsed ?? 0) >= 3 || firstRequestAt < Date.now() - 7 * 86400000;
  return <section className={styles.panel} aria-label={uiCopy('c3f0ef1834c')}>
    <strong>{uiCopy('cba90a9029e')}</strong>
    <p>{uiCopy('c9c29c089b0')}</p>
    {needsSupport && <p role="status">{adviceTr('warning')} {onOpenDispute && <button type="button" onClick={onOpenDispute}>{adviceTr('openDispute')}</button>}</p>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} onClick={() => { setError(''); setReload(x => x + 1); }}>{uiCopy('c46140fa817')}</button>
    {rows.map(row => <article key={row.revisionRequestId}>
      <p>{uiCopy('c05e9153951')}{" "}{row.deliveryVersion ?? uiCopy('c077f96ca1d')} {" "}{uiCopy('cb6ea372a6d')}{" "}{row.agreementVersion ?? uiCopy('c077f96ca1d')} · {row.status}</p>
      <p>{row.criterionRefs?.join(', ')}: {row.reason}</p>
      {row.scopeSnapshot && <p>{uiCopy('ce4d5c73a45')}{" "}{row.scopeSnapshot}</p>}
      {row.criteriaSnapshot && <p>{uiCopy('c02056e1206')}{" "}{row.criteriaSnapshot}</p>}
      <p>{uiCopy('cf1cbe15270')}{" "}{row.responseDueAt ? new Date(row.responseDueAt).toLocaleString() : '—'} {" "}{uiCopy('caf42e22682')}{" "}{row.deadlineAgreementDueAt ? new Date(row.deadlineAgreementDueAt).toLocaleString() : '—'}</p>
      {row.adminSuggested && <p>{uiCopy('cb0e4811fb3')}</p>}
      {row.supportRequired && <p role="status">{uiCopy('c2d2fbeb9c6')}</p>}
      {row.providerResponse && <p>{uiCopy('c672f1efd8b')}{" "}{row.providerResponse}</p>}
      {row.proposedRepairDeadline && <p>{uiCopy('cea3e4b4e94')}{" "}{new Date(row.proposedRepairDeadline).toLocaleString()}</p>}
      {row.agreedRepairDeadline && <p>{uiCopy('cc308423d06')}{" "}{new Date(row.agreedRepairDeadline).toLocaleString()}</p>}
      {order.orderStatus === 'IN_PROGRESS' && ['OPEN', 'RESPONDED'].includes(row.status) && role === 'PROVIDER' && <>
        <label>{uiCopy('c99091dd768')}<textarea className={styles.input} value={response} maxLength={10000} onChange={e => setResponse(e.target.value)} /></label>
        <label>{uiCopy('c6f4c04c828')}<input className={styles.input} type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} /></label>
        <button disabled={busy || !response.trim() || !validDeadline} onClick={() => run(() => orderApi.respondRevision(order.orderId, row.revisionRequestId,
          { response: response.trim(), proposedRepairDeadline: parsedDeadline.toISOString() }))}>{uiCopy('ca8a9c9afad')}</button>
      </>}
      {order.orderStatus === 'IN_PROGRESS' && row.status === 'RESPONDED' && role === 'CLIENT' && <button disabled={busy}
        onClick={() => run(() => orderApi.confirmRepairDeadline(order.orderId, row.revisionRequestId, row.proposedRepairDeadline))}>{uiCopy('cb985fe8750')}</button>}
    </article>)}
  </section>;
}
