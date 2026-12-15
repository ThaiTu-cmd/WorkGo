"use client";
import { useEffect, useRef, useState } from 'react';
import { useTranslations , useTranslations as useUiCopy } from 'next-intl';
import axiosClient, { getAccessToken, getSessionGeneration } from '@/marketplace/api/axiosClient';
import { attachmentRoutes, privateDownloadUrl } from '@/marketplace/api/privateAttachments';
type FileRow={id?:string;storedFileId?:string;originalName?:string;sizeBytes?:number;mimeType?:string;[key:string]:unknown};
type Props={kind:'cancellation'|'report'|'sanction';id:string;canUpload?:boolean};
export default function PrivateAttachments(props:Props){const t=useTranslations('privateFiles');return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(props.id)?<AttachmentSession key={`${props.kind}:${props.id}`} {...props}/>:<p role="alert">{t('failed')}</p>;}
function AttachmentSession({kind,id,canUpload=true}:Props){
  const uiCopy = useUiCopy('ui');

 const t=useTranslations('privateFiles');const routes=attachmentRoutes(kind,id);const [files,setFiles]=useState<FileRow[]|null>(null);const [selected,setSelected]=useState<File[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [refresh,setRefresh]=useState(0);
 const active=useRef(true);const flight=useRef(false);
 useEffect(()=>{active.current=true;let current=true;axiosClient.get(routes.list).then(r=>{if(!Array.isArray(r?.result)||r.result.some((file:FileRow)=>file[routes.owner]!==id))throw new Error();if(current)setFiles(r.result);}).catch(()=>{if(current)setError(t('failed'));});return()=>{current=false;active.current=false;};},[routes.list,routes.owner,id,refresh,t]);
 const upload=async()=>{if(flight.current||!selected.length)return;flight.current=true;setBusy(true);setError('');const generation=getSessionGeneration();
  try{for(const file of selected){if(file.size>10*1024*1024)throw new Error();const body=new FormData();body.append('file',file);const r=await axiosClient.post(routes.upload,body);if(!active.current||generation!==getSessionGeneration())return;if(!r?.result?.[routes.field]||r.result[routes.owner]!==id)throw new Error();}setSelected([]);setRefresh(v=>v+1);}
  catch{if(active.current)setError(t('failed'));}finally{flight.current=false;if(active.current)setBusy(false);}};
 const download=async(file:FileRow)=>{if(flight.current)return;flight.current=true;setBusy(true);setError('');const generation=getSessionGeneration();const token=getAccessToken();
  try{const fileId=String(file[routes.field]);const r=await axiosClient.get(routes.download(fileId));const path=privateDownloadUrl(r?.result?.url,routes.content(fileId),window.location.origin);const response=await fetch(path,{headers:{Authorization:`Bearer ${token}`},redirect:'error'});if(!response.ok)throw new Error();const blob=await response.blob();if(!active.current||generation!==getSessionGeneration())return;const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=(file.originalName||'attachment').replace(/[\\/]/g,'_');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  catch{if(active.current)setError(t('failed'));}finally{flight.current=false;if(active.current)setBusy(false);}};
 return <section><h3>{t(kind)}</h3><p>{t('limits')}</p>{error&&<p role="alert">{error}<button type="button" disabled={busy} onClick={()=>{setError('');setRefresh(v=>v+1);}}>{t('retry')}</button></p>}
  {!files&&!error&&<p role="status">{t('loading')}</p>}<ul>{files?.map(file=><li key={String(file[routes.field])}><button type="button" disabled={busy} onClick={()=>void download(file)}>{file.originalName||t('download')} · {Math.ceil(Number(file.sizeBytes??0)/1024)} {" "}{uiCopy('c59281a6b29')}</button></li>)}</ul>
  {canUpload&&<><label>{t('select')}<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy||!files||files.length>=10} onChange={e=>setSelected(Array.from(e.target.files??[]))}/></label><button type="button" disabled={busy||!selected.length||selected.length+(files?.length??0)>10} onClick={()=>void upload()}>{t('upload')}</button></>}
 </section>;
}
