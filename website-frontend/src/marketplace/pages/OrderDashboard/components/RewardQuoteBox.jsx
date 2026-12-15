import { useTranslations as useUiCopy } from 'next-intl';
import React,{useEffect,useState} from 'react';
import {orderApi} from '../../../api/orderApi';
export default function RewardQuoteBox({orderId,amendmentId,revision}){
  const uiCopy = useUiCopy('ui');

 const [quote,setQuote]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;setQuote(null);setError('');
  const request=amendmentId?orderApi.getAmendmentRewardQuote(orderId,amendmentId):orderApi.getOrderRewardQuote(orderId);
  request.then(r=>{if(!r?.result?.reference||!Number.isInteger(r.result.points))throw new Error('Invalid quote receipt');if(active)setQuote(r.result);}).catch(e=>{if(active)setError(e?.status===404?uiCopy('cb87b890ac6'):e.message||uiCopy('c9d4af10349'));});
  return()=>{active=false;};
 },[orderId,amendmentId,revision, uiCopy]);
 return <div role="status">{quote?<p>{uiCopy('c7ce5c0f3ef')}{" "}{quote.points} {" "}{uiCopy('cc9b9f4ba4a')}{" "}{quote.remainingPairCap}{uiCopy('c0c82c667fe')}{" "}{quote.remainingProviderCap} {" "}{uiCopy('c326356ed95')}{" "}{quote.modelVersion}{uiCopy('cbf357e0bf3')}</p>:<p>{error||uiCopy('c7562993a7b')}</p>}</div>;
}
