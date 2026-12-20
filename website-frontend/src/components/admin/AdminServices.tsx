"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useTranslations } from 'next-intl';
import axiosClient from '@/marketplace/api/axiosClient';
import { hasRole, useAuthToken } from '@/components/shell/backend';
import { AdminModal, AdminTable, Notice, PageHeader, cx, useAdminList } from './ui';
import styles from './admin.module.css';
import { localizedPagePath } from '@/lib/routes';

type Row = { serviceId: string; title: string; moderationHidden: boolean; moderationReason?: string; moderationVersion: number };
export default function AdminServices() {
  const t = useTranslations('catalogExtras');
  const locale=useLocale();
  const token = useAuthToken();
  const list = useAdminList<Row>(page => axiosClient.get('/catalog/admin/services', { params: { page, size: 12 } }), 'services');
  const [selected, setSelected] = useState<Row | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');
  const submit = async () => {
    if (!selected || !reason.trim() || busy) return;
    setBusy(true); setModalError('');
    try {
      const r = await axiosClient.put(`/catalog/admin/services/${selected.serviceId}/moderation`, { hidden: !selected.moderationHidden, expectedVersion: selected.moderationVersion, reason: reason.trim() });
      if (r.result?.serviceId !== selected.serviceId || r.result.moderationHidden !== !selected.moderationHidden) throw new Error();
      setSelected(null); list.reload();
    } catch { setModalError(t('saveFailed')); list.reload(); }
    finally { setBusy(false); }
  };
  // Kiểm duyệt dịch vụ là việc của ADMIN (BE: hasRole('ADMIN')). SUPER_ADMIN không kèm ADMIN
  // vẫn thấy nút nhưng bị khoá, kèm lời nhắc tự cấp thêm quyền ADMIN.
  const canModerate = hasRole(token, 'ADMIN');
  return <><PageHeader title={t('moderation')} sub={t('moderationSub')} />
    {!canModerate && <Notice>{t('needAdminRole')}</Notice>}
    <AdminTable headers={[t('service'), t('status'), t('reason'), t('actions')]} list={list}>
      {list.items.map(row => <tr key={row.serviceId}>
        <td><Link href={localizedPagePath(locale, "detail", { serviceId: row.serviceId })} target="_blank" rel="noopener noreferrer">{row.title}</Link></td>
        <td><span className={cx(styles.badge, row.moderationHidden ? styles.badgeDanger : styles.badgeSuccess)}>{t(row.moderationHidden ? 'hidden' : 'visible')}</span></td>
        <td>{row.moderationReason || '—'}</td>
        <td><button type="button" className={cx(styles.btn, row.moderationHidden ? styles.btnSuccess : styles.btnDanger)} disabled={busy || !canModerate} title={canModerate ? undefined : t('needAdminRole')} onClick={() => { setSelected(row); setReason(''); setModalError(''); }}>{t(row.moderationHidden ? 'restore' : 'hide')}</button></td>
      </tr>)}
    </AdminTable>
    {selected && <AdminModal title={`${t(selected.moderationHidden ? 'restore' : 'hide')}: ${selected.title}`} busy={busy} onClose={() => setSelected(null)}>
      <div className={styles.form}>
        {modalError && <Notice tone="error">{modalError}</Notice>}
        <label className={styles.field}>{t('reason')}<textarea rows={4} maxLength={1000} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></label>
        <div className={styles.actions}>
          <button type="button" className={cx(styles.btn, styles.btnPrimary)} disabled={busy || !reason.trim()} onClick={submit}>{t('save')}</button>
          <button type="button" className={styles.btn} disabled={busy} onClick={() => setSelected(null)}>{t('cancel')}</button>
        </div>
      </div>
    </AdminModal>}
  </>;
}
