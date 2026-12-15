"use client";
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { completeGoogleLogin } from '@/marketplace/api/googleLogin';
import type { PageProps } from './LoginPage';
export default function GoogleCallbackPage({onNavigate}:Pick<PageProps,'onNavigate'>){
 const t=useTranslations('authRecovery');const started=useRef(false);const [error,setError]=useState('');
 useEffect(()=>{if(started.current)return;started.current=true;const search=window.location.search;window.history.replaceState({},'',`${window.location.pathname}?page=google-callback`);
  completeGoogleLogin(search).then(()=>onNavigate('home')).catch(err=>setError(err.message==='accountExists'?'accountExists':'googleRejected'));
 },[onNavigate]);
 return <main>{error?<><p role="alert">{t(error)}</p><button type="button" onClick={()=>onNavigate('login')}>{t('login')}</button></>:<p role="status">{t('googleWaiting')}</p>}</main>;
}
