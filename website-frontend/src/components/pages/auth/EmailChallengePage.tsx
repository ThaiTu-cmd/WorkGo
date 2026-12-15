"use client";
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { authApi, useAuthToken } from '../../shell/backend';
import type { PageProps } from './LoginPage';
import PasswordInput from './PasswordInput';
import styles from './LoginPage.module.css';

export default function EmailChallengePage({ verifyEmail = false, onNavigate }: Pick<PageProps, 'onNavigate'> & { verifyEmail?: boolean }) {
  const t = useTranslations('authRecovery'); const auth = useTranslations('authUi'); const token = useAuthToken();
  const [email, setEmail] = useState(''); const [code, setCode] = useState(''); const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null); const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { if (!seconds) return; const timer = setTimeout(() => setSeconds(v => Math.max(0, v - 1)), 1000); return () => clearTimeout(timer); }, [seconds]);
  const request = async () => {
    if (busy || seconds) return; setBusy(true); setError('');
    try { const r = await authApi.requestEmailChallenge(email, verifyEmail); if (!r?.result?.challengeId) throw new Error(); setChallenge(r.result.challengeId); setCode(''); setSeconds(r.result.resendAfterSeconds); }
    catch (err) { setError((err as { code?: number })?.code === 1093 ? t('rateLimited') : t('unavailable')); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    if (busy || !challenge) return; setBusy(true); setError('');
    try { await authApi.confirmEmailChallenge(challenge, code, password, verifyEmail); if (!verifyEmail) { await authApi.logout(); onNavigate('login'); } setDone(true); setPassword(''); setCode(''); }
    catch { setError(t('invalid')); }
    finally { setBusy(false); }
  };
  return <main className={styles.page}><section className={styles.card}><h1>{t(verifyEmail ? 'verifyTitle' : 'resetTitle')}</h1>
    {verifyEmail && !token ? <button type="button" onClick={() => onNavigate('login')}>{t('login')}</button> : done ? <><p role="status">{t('done')}</p><button type="button" onClick={() => onNavigate(verifyEmail ? 'profile-settings' : 'login')}>{t(verifyEmail ? 'profile' : 'login')}</button></> : <>
      <form onSubmit={e => { e.preventDefault(); void request(); }}><p>{t('instructions')}</p>{!verifyEmail && <label className={styles.field}>{t('email')}<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} disabled={busy || Boolean(challenge)} /></label>}
        <button type="submit" disabled={busy || seconds > 0}>{seconds ? t('resendIn', { seconds }) : t(challenge ? 'resend' : 'send')}</button></form>
      {challenge && <form onSubmit={e => { e.preventDefault(); void confirm(); }}><p role="status">{t('sent')}</p><label className={styles.field}>{t('code')}<input inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required maxLength={6} value={code} onChange={e => setCode(e.target.value)} /></label>
        {!verifyEmail && <label className={styles.field}>{t('newPassword')}<PasswordInput required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} showLabel={auth('showPassword')} hideLabel={auth('hidePassword')} /></label>}
        <button type="submit" disabled={busy}>{t('confirm')}</button></form>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section></main>;
}
