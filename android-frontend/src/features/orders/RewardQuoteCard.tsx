import { useT as useUiCopy } from '@/i18n';
import {useQuery} from '@tanstack/react-query';
import {Text} from 'react-native';import {orderApi} from '@/api/orderApi';import {Card} from '@/ui';
export function RewardQuoteCard({orderId,amendmentId,revision}:{orderId:string;amendmentId?:string;revision?:string|null}){
  const uiCopy = useUiCopy();

 const q=useQuery({queryKey:['orderRewardQuote',orderId,amendmentId,revision],retry:false,queryFn:async()=>((amendmentId?await orderApi.getAmendmentRewardQuote(orderId,amendmentId):await orderApi.getOrderRewardQuote(orderId))).result});
 return <Card><Text>{uiCopy('ui.c7ce5c0f3ef')}</Text>{q.data?<Text>{q.data.points} {" "}{uiCopy('ui.cc9b9f4ba4a')}{" "}{q.data.remainingPairCap}{uiCopy('ui.c0c82c667fe')}{" "}{q.data.remainingProviderCap} {" "}{uiCopy('ui.c326356ed95')}{" "}{q.data.modelVersion}{uiCopy('ui.cfb2bfcbc4d')}</Text>:<Text>{q.error?.message??uiCopy('ui.c7562993a7b')}</Text>}</Card>;
}
