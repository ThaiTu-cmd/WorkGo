"use client";

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import PostingRequirements from '@/components/common/PostingRequirements';
import { usePostingEligibility } from '../../hooks/usePostingEligibility';
import { useAuthToken } from '../../hooks/useAuthToken';
import { hasRole } from '../../utils/jwt';
import styles from './ServiceSetupPage.module.css';

export function ServiceSetupContent({ posting, onBack, onLogin = undefined, message = '' }) {
  const tr = useTranslations('posting');
  return <main className={styles.page}>
    <button type="button" className={styles.back} onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />{tr('backToServices')}</button>
    <h1>{tr('setupTitle')}</h1>
    <p className={styles.intro}>{tr('setupIntro')}</p>
    {message && <p role="alert">{message}</p>}
    <PostingRequirements key={posting.data?.personal?.userId ?? 'loading'} posting={posting} asProvider serviceSetup />
    {posting.status === 'login' && onLogin && <button type="button" className={styles.back} onClick={onLogin}>{tr('signIn')}</button>}
  </main>;
}

export default function ServiceSetupPage({ onBack, onContinue, onLogin }) {
  const posting = usePostingEligibility(true);
  const token = useAuthToken();
  const tr = useTranslations('posting');
  const hasProviderRole = hasRole(token, 'PROVIDER');
  useEffect(() => {
    if (posting.canCreate && hasProviderRole) onContinue();
  }, [posting.canCreate, hasProviderRole, onContinue]);

  return <div className={styles.route}>
    <ServiceSetupContent posting={posting} onBack={onBack} onLogin={onLogin} />
    {posting.canCreate && !hasProviderRole && <div className={styles.page}>
      <p>{tr('refreshRole')}</p>
      <button type="button" className={styles.back} onClick={onLogin}>{tr('signIn')}</button>
    </div>}
  </div>;
}
