import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { catalogApi } from '../../api/catalogApi';

export default function CatalogFaqEditor({ serviceId }) {
  const t = useTranslations('catalogExtras');
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    catalogApi.getFaqs(serviceId).then(r => { if (active) setRows(r.result); })
      .catch(() => { if (active) setError(t('loadFailed')); });
    return () => { active = false; };
  }, [serviceId, t]);
  const save = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { const r = await catalogApi.saveFaqs(serviceId, rows); setRows(r.result); }
    catch { setError(t('saveFailed')); }
    finally { setBusy(false); }
  };
  const edit = (i, field, value) => setRows(old => old.map((row, n) => n === i ? { ...row, [field]: value } : row));
  return <section><h2>{t('faqs')}</h2>{error && <p role="alert">{error}</p>}
    {rows?.map((row, i) => <fieldset key={i} disabled={busy}>
      <label>{t('question')}<input value={row.question} maxLength={255} onChange={e => edit(i, 'question', e.target.value)} /></label>
      <label>{t('answer')}<textarea value={row.answer} maxLength={5000} onChange={e => edit(i, 'answer', e.target.value)} /></label>
      <button type="button" onClick={() => setRows(old => old.filter((_, n) => n !== i))}>{t('remove')}</button>
    </fieldset>)}
    <button type="button" disabled={!rows || busy || rows.length >= 20} onClick={() => setRows(old => [...old, { question: '', answer: '' }])}>{t('add')}</button>
    <button type="button" disabled={!rows || busy || rows.some(r => !r.question.trim() || !r.answer.trim())} onClick={save}>{t('save')}</button>
  </section>;
}
