"use client";
import { useTranslations as useUiCopy } from 'next-intl';
import {useRef,useState} from 'react';
export default function SecuritySupport(){
  const uiCopy = useUiCopy('ui');
const [contact,setContact]=useState(''),[description,setDescription]=useState(''),[receipt,setReceipt]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const flight=useRef(false);
 return <main style={{maxWidth:640,margin:'48px auto',padding:24}}><h1>{uiCopy('c39bf31678f')}</h1><p>{uiCopy('c2032c2b1b9')}</p>
 {receipt?<p role="status">{uiCopy('c1421af7d56')}{" "}{receipt}{uiCopy('c87e710208f')}</p>:<form onSubmit={async e=>{e.preventDefault();if(flight.current)return;flight.current=true;setBusy(true);setError('');try{const r=await fetch('/api/v1/identity/support/security-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contact,description}),credentials:'omit'});const body=await r.json();if(!r.ok||!body?.result?.id)throw new Error(body?.message??uiCopy('cb930552191'));setReceipt(body.result.id);}catch(err){setError((err as Error).message);}finally{flight.current=false;setBusy(false);}}}>
 <label>{uiCopy('cbf07c24929')}{" "}<input type="email" required maxLength={254} value={contact} onChange={e=>setContact(e.target.value)}/></label><label>{uiCopy('cd72886ed66')}{" "}<textarea required maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label><p>{uiCopy('cb0ffd09457')}</p><button disabled={busy}>{uiCopy('ce573dc5070')}</button></form>}{error&&<p role="alert">{error}</p>}</main>;
}
