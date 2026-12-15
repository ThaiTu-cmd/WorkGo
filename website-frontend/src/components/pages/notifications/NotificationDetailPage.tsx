"use client";

import { useEffect, useState } from 'react';
import PrivateAttachments from '../../common/PrivateAttachments';
import { useTranslations } from 'next-intl';
import axiosClient from '@/marketplace/api/axiosClient';
import { useAuthToken } from '@/marketplace/hooks/useAuthToken';
import type { CatalogFilterParams, PageKey } from '@/components/shell/MarketplaceShell';

const endpoints: Record<string, [string, string]> = {
  PROPOSAL: ['/job/proposals/', 'proposalId'], REPORT: ['/trust/reports/', 'reportId'],
  PAYOUT: ['/payment/wallet/payouts/', 'payoutId'], SANCTION: ['/identity/sanctions/', 'id'],
};

export default function NotificationDetailPage({ referenceType, referenceId, onNavigate }: {
  referenceType: string; referenceId: string; onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
}) {
  const t=useTranslations('notificationDetail');
  const token=useAuthToken();
  const [data,setData]=useState<Record<string, unknown> | null>(null);
  const [error,setError]=useState(false);
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(!token || !endpoints[referenceType]) return;
    let active=true;
    const [path,idField]=endpoints[referenceType];
    axiosClient.get(path+encodeURIComponent(referenceId)).then(response=>{
      if(response?.result?.[idField]!==referenceId) throw new Error('Invalid reference receipt');
      if(active){setData(response.result);setError(false);}
    }).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[token,referenceType,referenceId,reload]);
  if(!token) return <main><button onClick={()=>onNavigate('login')}>{t('login')}</button></main>;
  if(!endpoints[referenceType]) return <main><p role="alert">{t('unavailable')}</p></main>;
  return <main style={{maxWidth:800,margin:'40px auto',padding:20}}>
    <h1>{t(referenceType)}</h1>
    {error ? <div role="alert"><p>{t('unavailable')}</p><button onClick={()=>setReload(n=>n+1)}>{t('retry')}</button></div>
      : !data ? <p role="status">{t('loading')}</p> : <>
        <p>{t('reference')}: {referenceId}</p>
        {referenceType==='REPORT' && <PrivateAttachments kind="report" id={referenceId} canUpload={['PENDING','REVIEWING'].includes(String(data.status))} />}
        {referenceType==='SANCTION' && <PrivateAttachments kind="sanction" id={referenceId} />}
        <p>{t('status')}: {String(data.status ?? (data.revokedAt ? t('revoked') : t('active')))}</p>
        {['reason','description','message','resolutionNote','scope'].map(key=>typeof data[key]==='string' ? <p key={key}><strong>{t(key)}: </strong>{String(data[key])}</p> : null)}
        {data.amount!=null || data.price!=null ? <p>{t('amount')}: {Number(data.amount ?? data.price).toLocaleString()} VND</p> : null}
        {typeof data.jobId==='string' ? <button onClick={()=>onNavigate('job-detail',{jobId:String(data.jobId)})}>{t('openJob')}</button> : null}
      </>}
    <p><button onClick={()=>onNavigate('notifications')}>{t('back')}</button></p>
  </main>;
}
