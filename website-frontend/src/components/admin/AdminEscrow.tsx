"use client";
import { useTranslations as useUiCopy } from 'next-intl';
import {useEffect,useState} from "react";
import {adminApi,useAuthToken} from "@/components/shell/backend";
import {Notice,PageHeader,StatusBadge,errorMessage,formatMoney} from "./ui";
import styles from "./admin.module.css";
type Escrow={escrowAccountId:string;orderId:string;heldAmount:number;status:string;fundingSource:string;currency:string};
export default function AdminEscrow(){const token=useAuthToken();return <AdminEscrowContent key={token??'guest'}/>;}
function AdminEscrowContent(){
  const t = useUiCopy('adminOperations');

  const uiCopy = useUiCopy('ui');
const token=useAuthToken();const [rows,setRows]=useState<Escrow[]>([]),[page,setPage]=useState(0),[pages,setPages]=useState(1),[error,setError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;adminApi.listEscrows(page).then((r:{result?:{content?:Escrow[];totalPages:number}})=>{if(!active)return;if(!Array.isArray(r.result?.content))throw new Error('Invalid escrow page');setRows(r.result.content);setPages(r.result.totalPages);}).catch((e:unknown)=>{if(active)setError(errorMessage(e, t));});return()=>{active=false;};},[page,reload,token,t]);
 return <section className={styles.stack}><PageHeader title={uiCopy('cdc57d8cdd2')}><button type="button" className={styles.btn} onClick={()=>setReload(n=>n+1)}>{uiCopy('c46140fa817')}</button></PageHeader>{error&&<Notice tone="error">{error}</Notice>}<div className={styles.card}><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{uiCopy('c6be090825c')}</th><th>{uiCopy('cc76d57b348')}</th><th>{uiCopy('c4cbdc55bad')}</th><th>{uiCopy('ccb31de8160')}</th></tr></thead><tbody>{rows.map(r=><tr key={r.escrowAccountId}><td className={styles.mono}>{r.orderId}</td><td>{r.fundingSource}</td><td>{formatMoney('vi-VN',r.heldAmount,r.currency)}</td><td><StatusBadge status={r.status}/></td></tr>)}</tbody></table></div><div className={styles.pagination}><button type="button" className={styles.btn} disabled={page===0} onClick={()=>setPage(n=>n-1)}>{uiCopy('c6339f24d13')}</button><span>{page+1}/{Math.max(1,pages)}</span><button type="button" className={styles.btn} disabled={page+1>=pages} onClick={()=>setPage(n=>n+1)}>{uiCopy('c6f2ec8d670')}</button></div></div></section>;
}
