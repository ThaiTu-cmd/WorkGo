"use client";
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { beginGoogleLogin } from '@/marketplace/api/googleLogin';
export default function GoogleLoginButton() {
 const t=useTranslations('authRecovery');const locale=useLocale();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const start=async()=>{if(busy)return;setBusy(true);setError('');try{await beginGoogleLogin(locale);}catch{setError(t('googleUnavailable'));setBusy(false);}};
 return <><button type="button" disabled={busy} onClick={start}>{t('googleLogin')}</button>{error&&<p role="alert">{error}</p>}</>;
}
