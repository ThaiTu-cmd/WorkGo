"use client";

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { localizedPagePath } from '@/lib/routes';
import { authApi, splitFullName, joinFullName } from '@/marketplace/api/authApi';
import { providerApi } from '@/marketplace/api/providerApi';
import { getAccessToken } from '@/marketplace/api/axiosClient';
import { validatePostingProfile } from '@/marketplace/utils/postingEligibility';
import styles from './PostingRequirements.module.css';

export default function PostingRequirements({ posting, asProvider = false, serviceSetup = false }) {
  const tr = useTranslations('posting');
  const locale = useLocale();
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const data = posting.data;

  const save = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get('fullName') ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const phone = String(form.get('phone') ?? '').trim();
    const errors = validatePostingProfile(fullName, phone);
    setFields(errors);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError('');
    const capturedToken = getAccessToken();
    try {
      await authApi.updateMyInfo({ ...splitFullName(fullName), phone });
      if (capturedToken !== getAccessToken()) return;
      const fresh = await posting.reload();
      if (fresh && !fresh.personal.profileComplete) setError(tr('incomplete'));
    } catch { if (capturedToken === getAccessToken()) setError(tr('saveFailed')); }
    finally { setSaving(false); }
  };

  const enableOrders = async () => {
    setSaving(true);
    setError('');
    const capturedToken = getAccessToken();
    try {
      await providerApi.updateMyProfile({ isAcceptingOrders: true });
      if (capturedToken === getAccessToken()) await posting.reload();
    } catch { if (capturedToken === getAccessToken()) setError(tr('saveFailed')); }
    finally { setSaving(false); }
  };

  const retryEligibility = async () => {
    setRetrying(true);
    setError('');
    try {
      await posting.reload();
    } catch {
      // The eligibility hook sets the status to error so the user can retry again.
    } finally {
      setRetrying(false);
    }
  };

  const retryButton = <button type="button" disabled={saving || retrying} onClick={retryEligibility}>{tr('retry')}</button>;

  return <section id="posting-requirements" className={styles.panel} aria-label={tr('title')}>
    <h2>{tr('title')}</h2>
    {(posting.status === 'loading' || retrying) && <p role="status">{tr('loading')}</p>}
    {posting.status === 'login' && <p>{tr('login')}</p>}
    {posting.status === 'error' && <>
      {!retrying && <p role="alert">{tr('unavailable')}</p>}
      {retryButton}
    </>}
    {posting.status === 'ready' && <>
      {data.personal.profileComplete ? <p className={styles.ready}>{tr(serviceSetup ? 'personalReady' : 'ready')}</p> : <>
        <p>{tr(serviceSetup ? 'setupIncomplete' : 'incomplete')}</p>
        <form onSubmit={save} noValidate className={styles.form}>
          <div className={styles.field}>
            <label htmlFor="posting-full-name">{tr('fullName')}</label>
            <input id="posting-full-name" name="fullName" autoComplete="name" defaultValue={joinFullName(data)} required disabled={saving} aria-invalid={Boolean(fields.fullName)} aria-describedby={fields.fullName ? 'posting-name-error' : undefined} />
            {fields.fullName && <span id="posting-name-error" className={styles.error}>{tr(fields.fullName)}</span>}
          </div>
          <div className={styles.field}>
            <label htmlFor="posting-phone">{tr('phone')}</label>
            <input id="posting-phone" name="phone" type="tel" autoComplete="tel" defaultValue={data.phone ?? ''} required disabled={saving} aria-invalid={Boolean(fields.phone)} aria-describedby={fields.phone ? 'posting-phone-error' : undefined} />
            {fields.phone && <span id="posting-phone-error" className={styles.error}>{tr(fields.phone)}</span>}
          </div>
          <button type="submit" disabled={saving}>{saving ? tr('saving') : tr('save')}</button>
        </form>
      </>}
      {asProvider && !data.provider && <p>{tr('providerRequired')} <a href={localizedPagePath(locale, "provider-onboarding")} target="_blank" rel="noopener noreferrer">{tr('openProvider')}</a></p>}
      {asProvider && data.provider && <>
        {(data.provider.reasons ?? []).filter(reason => reason !== 'PROFILE_INCOMPLETE' || data.personal.profileComplete).map(reason =>
          <p key={reason}>{tr.has(reason) ? tr(reason) : tr('restricted')}</p>
        )}
        {data.financiallyRestricted && <p>{tr('FINANCIAL_RESTRICTION')}</p>}
        {data.personal.profileComplete && data.provider.reasons?.includes('NOT_ACCEPTING_ORDERS') &&
          <button type="button" disabled={saving || retrying} onClick={enableOrders}>{saving ? tr('saving') : tr(serviceSetup ? 'enableToCreate' : 'enableOrders')}</button>}
        {data.personal.profileComplete && !posting.canPublish && retryButton}
        {!posting.canPublish && <p><a href={localizedPagePath(locale, "provider-profile")} target="_blank" rel="noopener noreferrer">{tr('openProvider')}</a></p>}
      </>}
    </>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
