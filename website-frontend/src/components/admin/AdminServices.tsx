"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useTranslations } from 'next-intl';
import axiosClient from '@/marketplace/api/axiosClient';
import { hasRole, useAuthToken } from '@/components/shell/backend';
import { AdminTable, Notice, PageHeader, useAdminList } from './ui';
import styles from './admin.module.css';

type Row = { serviceId: string; title: string; moderationHidden: boolean; moderationReason?: string; moderationVersion: number };
export default function AdminServices() {
  const t = useTranslations('catalogExtras');
  const locale=useLocale();
  const token = useAuthToken();
  const list = useAdminList<Row>(page => axiosClient.get('/catalog/admin/services', { params: { page, size: 12 } }), 'services');
  const [selected, setSelected] = useState<Row | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!selected || !reason.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const r = await axiosClient.put(`/catalog/admin/services/${selected.serviceId}/moderation`, { hidden: !selected.moderationHidden, expectedVersion: selected.moderationVersion, reason: reason.trim() });
      if (r.result?.serviceId !== selected.serviceId || r.result.moderationHidden !== !selected.moderationHidden) throw new Error();
      setSelected(null); list.reload();
    } catch { setError(t('saveFailed')); list.reload(); }
    finally { setBusy(false); }
  };
  return <><PageHeader title={t('moderation')} sub={t('moderationSub')} />{error && <Notice tone="error">{error}</Notice>}
    <AdminTable headers={[t('service'), t('status'), t('reason'), t('actions')]} list={list}>
      {list.items.map(row => <tr key={row.serviceId}><td><Link href={`/${locale}?page=detail&serviceId=${row.serviceId}`} target="_blank" rel="noopener noreferrer">{row.title}</Link></td><td>{t(row.moderationHidden ? 'hidden' : 'visible')}</td><td>{row.moderationReason}</td><td>{hasRole(token, 'ADMIN') && <button type="button" className={styles.btn} disabled={busy} onClick={() => { setSelected(row); setReason(''); setError(''); }}>{t(row.moderationHidden ? 'restore' : 'hide')}</button>}</td></tr>)}
    </AdminTable>
    {selected && <section className={styles.card}><h2>{selected.title}</h2><label>{t('reason')}<textarea maxLength={1000} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></label><button type="button" disabled={busy || !reason.trim()} onClick={submit}>{t('save')}</button><button type="button" disabled={busy} onClick={() => setSelected(null)}>{t('cancel')}</button></section>}
  </>;
}
