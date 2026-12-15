"use client";
import { useTranslations as useUiCopy } from 'next-intl';
import PrivateAttachments from "../common/PrivateAttachments";
import {useRef,useState} from "react";
import {adminApi,trustApi,useAuthToken} from "@/components/shell/backend";
import {Notice,PageHeader,errorMessage} from "./ui";
import styles from "./admin.module.css";
type Sanction={id:string;scope:string;reason:string;reference:string;effectiveAt:string;expiresAt?:string;revokedAt?:string};
export default function AdminSanctions(){const token=useAuthToken();return <AdminSanctionsContent key={token??'guest'}/>;}
function AdminSanctionsContent(){
  const t = useUiCopy('adminOperations');

  const uiCopy = useUiCopy('ui');

 const [provider,setProvider]=useState(''),[reason,setReason]=useState(''),[reference,setReference]=useState(''),[scope,setScope]=useState('PROVIDER');
 const [rows,setRows]=useState<Sanction[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);const flight=useRef(false);
 const [support,setSupport]=useState<Array<{id:string;contact:string;description:string;createdAt:string}>>([]);
 const [appeals,setAppeals]=useState<Array<{id:string;sanctionId:string;explanation:string;version:number;submittedAt:string}>>([]);
 async function pending(){try{const r=await adminApi.pendingSanctionAppeals();if(!Array.isArray(r?.result))throw new Error('Invalid appeal queue');setAppeals(r.result);}catch(e){setError(errorMessage(e, t));}}
 async function review(id:string,accepted:boolean,version:number){if(flight.current||!reason.trim())return;flight.current=true;setBusy(true);try{await adminApi.reviewSanctionAppeal(id,{accepted,reason,expectedVersion:version});await pending();}catch(e){setError(errorMessage(e, t));}finally{flight.current=false;setBusy(false);}}
 
 async function load(){setError('');try{const r=await trustApi.getSanctions(provider);if(!Array.isArray(r?.result))throw new Error('Invalid sanctions list');setRows(r.result);}catch(e){setError(errorMessage(e, t));}}
 return <section className={styles.stack}><PageHeader title={uiCopy('cac6da33031')}/>{error&&<Notice tone="error">{error}</Notice>}<div className={`${styles.card} ${styles.cardPad} ${styles.stack}`}><label className={styles.field}>{uiCopy('c7511080b05')}{" "}<input value={provider} onChange={e=>setProvider(e.target.value)}/></label><button type="button" className={styles.btn} disabled={busy||!provider} onClick={load}>{uiCopy('cc0d7668aab')}</button>
 <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>ID</th><th>{uiCopy('c16c2c59f9c')}</th><th>{uiCopy('c1a51692b34')}</th><th>{uiCopy('cb7872d7ca2')}</th><th>{uiCopy('cf3243c3049')}</th></tr></thead><tbody>{rows.map(s=><tr key={s.id}><td>{s.id}</td><td>{s.scope}</td><td>{s.reason}</td><td>{s.effectiveAt}</td><td>{s.revokedAt??'—'}</td></tr>)}</tbody></table></div></div>
 <div className={`${styles.card} ${styles.cardPad} ${styles.stack}`}><h2>{uiCopy('c10f2e3f4ab')}</h2><button type="button" className={styles.btn} disabled={busy} onClick={async()=>{try{const r=await adminApi.securitySupport();if(!Array.isArray(r?.result))throw new Error('Invalid support queue');setSupport(r.result);}catch(e){setError(errorMessage(e, t));}}}>{uiCopy('c921534ef6a')}</button>{support.map(s=><article key={s.id}><p>{s.id} · {s.contact} · {s.createdAt}</p><p>{s.description}</p></article>)}</div>
 <div className={`${styles.card} ${styles.cardPad} ${styles.stack}`}><h2>{uiCopy('c40da4afc18')}</h2><button type="button" className={styles.btn} disabled={busy} onClick={pending}>{uiCopy('c9c034361d8')}</button>{appeals.map(a=><article key={a.id}><p>{a.id} · {a.sanctionId} · {a.submittedAt}</p><p>{a.explanation}</p><PrivateAttachments kind="sanction" id={a.sanctionId} canUpload={false} /><div className={styles.actions}><button type="button" className={styles.btn} disabled={busy||!reason.trim()} onClick={()=>review(a.id,true,a.version)}>{uiCopy('cf516c46885')}</button><button type="button" className={styles.btn} disabled={busy||!reason.trim()} onClick={()=>review(a.id,false,a.version)}>{uiCopy('cb61a0ebc42')}</button></div></article>)}</div>
 <div className={`${styles.card} ${styles.cardPad} ${styles.stack}`}><h2>{uiCopy('cc4d5234e27')}</h2><p>{uiCopy('cfdd9cd3539')}</p><button type="button" className={styles.btn} disabled={busy||!provider||!reason.trim()} onClick={async()=>{if(flight.current)return;flight.current=true;setBusy(true);try{await adminApi.initializeProviderReputation(provider,reason);await load();}catch(e){setError(errorMessage(e, t));}finally{flight.current=false;setBusy(false);}}}>{uiCopy('c60b6148289')}</button></div>
 <div className={`${styles.card} ${styles.cardPad} ${styles.stack}`}><h2>{uiCopy('c4a2d6d2df6')}</h2><p>{uiCopy('ca1fe210e1a')}</p>
 <button type="button" className={styles.btn} disabled={busy||!provider||!reason.trim()} onClick={async()=>{if(flight.current)return;flight.current=true;setBusy(true);try{await adminApi.approveRecovery(provider,reason);await load();}catch(e){setError(errorMessage(e, t));}finally{flight.current=false;setBusy(false);}}}>{uiCopy('cd571d1f35b')}</button>
 <button type="button" className={styles.btn} disabled={busy||!provider||!reason.trim()} onClick={async()=>{if(flight.current)return;flight.current=true;setBusy(true);try{await adminApi.completeRecovery(provider,reason);await load();}catch(e){setError(errorMessage(e, t));}finally{flight.current=false;setBusy(false);}}}>{uiCopy('cf28853e5ca')}</button></div>
 <form className={`${styles.card} ${styles.cardPad} ${styles.form}`} onSubmit={async e=>{e.preventDefault();if(flight.current)return;flight.current=true;setBusy(true);try{const r=await adminApi.createSanction(provider,{scope,reason,reference,effectiveAt:new Date().toISOString()});if(!r?.result?.id)throw new Error('Missing sanction receipt');await load();}catch(err){setError(errorMessage(err, t));}finally{flight.current=false;setBusy(false);}}}>
 <label className={styles.field}>{uiCopy('c16c2c59f9c')}{" "}<select value={scope} onChange={e=>setScope(e.target.value)}>{['PROVIDER','ACCOUNT','SECURITY'].map(s=><option key={s}>{s}</option>)}</select></label>
 <label className={styles.field}>{uiCopy('cf8fd3dc006')}{" "}<input required value={reference} onChange={e=>setReference(e.target.value)} maxLength={200}/></label><label className={styles.field}>{uiCopy('c1a51692b34')}{" "}<textarea required value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000}/></label><button className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy||!provider||!reason.trim()||!reference.trim()}>{uiCopy('ca9c9cd825b')}</button></form></section>;
}
