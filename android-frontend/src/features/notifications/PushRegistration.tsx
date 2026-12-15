import * as React from 'react';
import { AppState, Text } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card } from '@/ui';
import { useT } from '@/i18n';
import { FCM_ENABLED, readPushConsent, registerPushToken, setPushConsent } from './pushTokens';

export function PushRegistration(){
 const {token}=useAuth();
 React.useEffect(()=>{
  if(!FCM_ENABLED||!token)return;let active=true;
  const register=async()=>{if(active&&await readPushConsent())await registerPushToken();};
  void register().catch(()=>{});
  let rotated:{remove:()=>void}|undefined;
  void import('expo-notifications').then(Notifications=>{if(active)rotated=Notifications.addPushTokenListener(()=>{void register().catch(()=>{});});});
  const foreground=AppState.addEventListener('change',state=>{if(state==='active')void register().catch(()=>{});});
  return()=>{active=false;rotated?.remove();foreground.remove();};
 },[token]);return null;
}
export function PushSettingsCard(){
 const t=useT();const {token,status}=useAuth();const client=useQueryClient();
 const consent=useQuery({queryKey:['pushConsent'],queryFn:readPushConsent});
 const update=useMutation({mutationFn:()=>setPushConsent(!consent.data,token),onSuccess:()=>{void client.invalidateQueries({queryKey:['pushConsent']});}});
 return <Card><Text>{t('push.title')}</Text><Text>{t(FCM_ENABLED?'push.description':'push.unavailable')}</Text>
  <Button title={t(consent.data?'push.disable':'push.enable')} variant="secondary" disabled={!FCM_ENABLED||status!=='signedIn'||consent.isPending||consent.isError} loading={update.isPending} onPress={()=>update.mutate()}/>
  {update.isError?<Text accessibilityRole="alert">{(update.error as Error).message||t('push.failed')}</Text>:null}
 </Card>;
}
