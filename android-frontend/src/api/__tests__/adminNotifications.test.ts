import { trustApi } from '../trustApi';
import { http } from '../client';
import { pageItems } from '../adapters';
import type { NotificationDto } from '../notificationApi';

jest.mock('../client',()=>({http:{get:jest.fn()}}));
jest.mock('@/i18n',()=>({translate:(key:string)=>key}),{virtual:true});
jest.mock('@/lib/env',()=>({resolveMediaUrl:jest.fn()}),{virtual:true});

it('keeps support messages and report replies in the same inbox page',()=>{
  const page={result:{data:[
    {referenceType:'SECURITY_SUPPORT',content:'More information needed'},
    {referenceType:'POST',content:'Please edit this listing'}
  ]}};
  expect(pageItems<NotificationDto>(page).map(item=>item.content)).toEqual(['More information needed','Please edit this listing']);
});
it('accepts score recovery receipts with a maximum-length reason',async ()=>{
  const row={providerId:'provider',reviewId:'r',score:3,sourceVersion:2,outcome:'RECOVERY_APPROVED',
    reason:'x'.repeat(1000),reference:'review',reviewedAt:'2026-01-01T12:00:00Z',sanctionId:null};
  (http.get as jest.Mock).mockResolvedValue({code:1000,result:[row]});
  expect((await trustApi.getProviderScoreReviews('provider')).result?.[0].reason).toHaveLength(1000);
  await expect(trustApi.getProviderScoreReviews('other')).rejects.toThrow();
});
