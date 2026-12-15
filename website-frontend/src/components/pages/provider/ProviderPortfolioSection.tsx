"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { authApi, identityMediaUrl, providerApi } from "../../shell/backend";
import { portfolioDraftBody, portfolioMediaUrls } from "@/marketplace/api/providerShowcase";
import styles from "./ProviderProfilePage.module.css";

type Item = { portfolioItemId: string; title: string; description?: string | null; coverUrl?: string | null;
  mediaUrlsJson?: string | null; projectUrl?: string | null; completedDate?: string | null; status: string };
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function ProviderPortfolioSection({ providerId, owner, onShowToast }: {
  providerId: string; owner: boolean; onShowToast: (message: string) => void;
}) {
  const t = useTranslations('providerProfile');
  const [result, setResult] = useState<{ key: string; items: Item[]; error: boolean } | null>(null);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>('PUBLISHED');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [retainedUrls, setRetainedUrls] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const key = `${providerId}|${owner}|${revision}`;
  const items = result?.key === key ? result.items : null;
  const error = result?.key === key && result.error;

  useEffect(() => {
    let active = true;
    const request = owner ? providerApi.getMyPortfolio() : providerApi.getPortfolio(providerId);
    request.then((response: { result?: Item[] }) => {
      if (active) setResult({ key, items: Array.isArray(response.result) ? response.result : [], error: false });
    }).catch(() => { if (active) setResult({ key, items: [], error: true }); });
    return () => { active = false; };
  }, [key, owner, providerId]);

  const begin = (item: Item | 'new') => {
    setEditing(item); setTitle(item === 'new' ? '' : item.title);
    setDescription(item === 'new' ? '' : item.description || '');
    setProjectUrl(item === 'new' ? '' : item.projectUrl || '');
    setCompletedDate(item === 'new' ? '' : item.completedDate || '');
    setStatus(item === 'new' ? 'PUBLISHED' : item.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
    setCoverUrl(item === 'new' ? null : item.coverUrl || null);
    setRetainedUrls(item === 'new' ? [] : portfolioMediaUrls(item.mediaUrlsJson));
    setFiles([]);
  };

  const save = async () => {
    if (!editing || busy) return;
    if (files.length + retainedUrls.length > 8 || files.some(file => file.size > 5 * 1024 * 1024 || !IMAGE_TYPES.includes(file.type))) {
      onShowToast(t('portfolioFilesInvalid')); return;
    }
    if (!portfolioDraftBody({ title, description, projectUrl, completedDate, status, coverUrl, mediaUrls: retainedUrls })) {
      onShowToast(t('portfolioInvalid')); return;
    }
    setBusy(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const response = await authApi.uploadProfileMedia(file, 'PORTFOLIO_MEDIA');
        const url = identityMediaUrl(response?.result?.url);
        if (!url) throw new Error(t('portfolioUploadFailed'));
        uploaded.push(url);
      }
      const body = portfolioDraftBody({ title, description, projectUrl, completedDate, status,
        coverUrl: coverUrl || uploaded[0] || null, mediaUrls: [...retainedUrls, ...uploaded] });
      if (!body) throw new Error(t('portfolioInvalid'));
      const response = editing === 'new' ? await providerApi.createPortfolio(body)
        : await providerApi.updatePortfolio(editing.portfolioItemId, body);
      if (response?.code !== 1000 || !response?.result?.portfolioItemId) throw new Error(t('portfolioSaveFailed'));
      setEditing(null); setRevision(value => value + 1); onShowToast(t('portfolioSaved'));
    } catch (err) { onShowToast((err as Error).message); }
    finally { setBusy(false); }
  };

  const remove = async (itemId: string) => {
    if (busy || deleteTarget !== itemId) { setDeleteTarget(itemId); return; }
    setBusy(true);
    try {
      const response = await providerApi.deletePortfolio(itemId);
      if (response?.code !== 1000) throw new Error(t('portfolioDeleteFailed'));
      setDeleteTarget(null); setRevision(value => value + 1); onShowToast(t('portfolioDeleted'));
    } catch (err) { onShowToast((err as Error).message); }
    finally { setBusy(false); }
  };

  return <section className={styles.panel} aria-label={t('portfolio')}>
    <div className={styles.panelHead}><h2>{t('portfolio')}</h2>
      {owner && items && items.length < 12 && !editing ? <button type="button" className={styles.secondary} onClick={() => begin('new')}>{t('addPortfolio')}</button> : null}
    </div>
    {error ? <p role="alert">{t('portfolioLoadFailed')} <button type="button" onClick={() => setRevision(value => value + 1)}>{t('retry')}</button></p> : null}
    {!items && !error ? <p>{t('loading')}</p> : null}
    {items && !editing ? items.length ? <ul className={styles.portfolioGrid}>{items.map(item => <li key={item.portfolioItemId} className={styles.portfolioCard}>
      {item.coverUrl ? <Image src={item.coverUrl} alt="" width={320} height={180} unoptimized /> : null}
      <h3>{item.title}</h3>{item.description ? <p>{item.description}</p> : null}
      {item.completedDate ? <p>{item.completedDate}</p> : null}
      {item.projectUrl && /^https?:\/\//i.test(item.projectUrl) ? <a href={item.projectUrl} target="_blank" rel="noopener noreferrer">{t('viewProject')}</a> : null}
      {owner ? <p>{item.status}</p> : null}
      {owner ? <div className={styles.actions}><button type="button" className={styles.secondary} onClick={() => begin(item)}>{t('edit')}</button>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => void remove(item.portfolioItemId)}>{deleteTarget === item.portfolioItemId ? t('confirmDelete') : t('delete')}</button></div> : null}
    </li>)}</ul> : <p>{t('noPortfolio')}</p> : null}
    {owner && editing ? <div className={styles.editCard}>
      <label className={styles.editField}><span>{t('portfolioTitle')}</span><input value={title} maxLength={160} onChange={event => setTitle(event.target.value)} /></label>
      <label className={styles.editField}><span>{t('portfolioDescription')}</span><textarea value={description} maxLength={10000} onChange={event => setDescription(event.target.value)} /></label>
      <label className={styles.editField}><span>{t('projectUrl')}</span><input type="url" value={projectUrl} maxLength={500} onChange={event => setProjectUrl(event.target.value)} /></label>
      <label className={styles.editField}><span>{t('completedDate')}</span><input type="date" value={completedDate} onChange={event => setCompletedDate(event.target.value)} /></label>
      <label className={styles.editField}><span>{t('portfolioStatus')}</span><select value={status} onChange={event => setStatus(event.target.value as 'DRAFT' | 'PUBLISHED')}><option value="PUBLISHED">{t('published')}</option><option value="DRAFT">{t('draft')}</option></select></label>
      {coverUrl ? <button type="button" className={styles.secondary} onClick={() => setCoverUrl(null)}>{t('removeCover')}</button> : null}
      {retainedUrls.length ? <ul className={styles.chips}>{retainedUrls.map(url => <li key={url}><button type="button" onClick={() => setRetainedUrls(previous => previous.filter(value => value !== url))}>{t('removeMedia')}</button></li>)}</ul> : null}
      <label className={styles.editField}><span>{t('portfolioImages')}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => setFiles(Array.from(event.target.files || []))} /></label>
      <p>{t('portfolioImageLimit')}</p>
      <div className={styles.actions}><button type="button" className={styles.primary} disabled={busy} onClick={() => void save()}>{t('save')}</button><button type="button" className={styles.secondary} disabled={busy} onClick={() => setEditing(null)}>{t('cancel')}</button></div>
    </div> : null}
  </section>;
}
