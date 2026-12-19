"use client";
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { paymentApi } from '../../shell/backend';
import styles from './PayoutSettingsPage.module.css';
type Bank={id:string;bankCode:string;accountName:string;accountNumber:string};
export default function BankVerificationForm({onVerified}:{onVerified:(bank:Bank)=>void}){
 const t=useTranslations('bankVerification');const [bankCode,setBankCode]=useState('');const [accountNumber,setAccountNumber]=useState('');const [accountName,setAccountName]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const attempt=useRef<{payload:string;id:string}|null>(null);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError('');
  const bank={bankCode:bankCode.trim(),accountNumber:accountNumber.trim(),accountName:accountName.trim().toUpperCase()};const payload=JSON.stringify(bank);
  if(attempt.current?.payload!==payload)attempt.current={payload,id:crypto.randomUUID()};const id=attempt.current!.id;
  try{const response=await paymentApi.verifyBeneficiary({...bank,verifiedBeneficiaryId:id});const b=response?.result;if(b?.id!==id||b.bankCode!==bank.bankCode||b.accountNumber!==bank.accountNumber||b.accountName!==bank.accountName)throw new Error();onVerified(b);attempt.current=null;setBankCode('');setAccountName('');setAccountNumber('');}
  catch(err){setError((err as {code?:number}).code===3721?t('rateLimited'):t('failed'));}finally{setBusy(false);}};
 return (
  <form className={styles.form} onSubmit={submit}>
   <p className={styles.sub}>{t('description')}</p>
   <fieldset className={styles.bankFields} disabled={busy}>
    <label className={styles.field}>{t('bankCode')}<input required pattern="[A-Za-z0-9_\-]{2,30}" maxLength={30} value={bankCode} onChange={e=>setBankCode(e.target.value)}/></label>
    <label className={styles.field}>{t('accountNumber')}<input required inputMode="numeric" pattern="[0-9]{8,19}" maxLength={19} autoComplete="off" value={accountNumber} onChange={e=>setAccountNumber(e.target.value)}/></label>
    <label className={styles.field}>{t('accountName')}<input required minLength={2} maxLength={255} autoComplete="off" value={accountName} onChange={e=>setAccountName(e.target.value.toUpperCase())}/></label>
    <button type="submit" className={styles.submit}>{t(busy?'verifying':'verify')}</button>
   </fieldset>
   {error && <p role="alert" className={styles.error}>{error}</p>}
  </form>
 );
}
