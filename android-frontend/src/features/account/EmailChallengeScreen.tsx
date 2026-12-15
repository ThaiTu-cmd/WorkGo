import * as React from 'react';
import { Text } from 'react-native';
import { useRouter } from 'expo-router';
import { authApi } from '@/api/authApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Button, Screen, TextField } from '@/ui';

export function EmailChallengeScreen({ verifyEmail = false }: { verifyEmail?: boolean }) {
 const {claims,status}=useAuth();
 return <EmailChallengeSession key={`${status}:${claims?.userId??''}:${verifyEmail}`} verifyEmail={verifyEmail}/>;
}
function EmailChallengeSession({verifyEmail=false}:{verifyEmail?:boolean}){
 const t=useT(); const router=useRouter(); const {status,signOut}=useAuth();
 const [email,setEmail]=React.useState('');const [code,setCode]=React.useState('');const [password,setPassword]=React.useState('');
 const [challenge,setChallenge]=React.useState<string|null>(null);const [seconds,setSeconds]=React.useState(0);
 const [busy,setBusy]=React.useState(false);const [error,setError]=React.useState('');const [done,setDone]=React.useState(false);
 React.useEffect(()=>{if(!seconds)return;const timer=setTimeout(()=>setSeconds(v=>Math.max(0,v-1)),1000);return()=>clearTimeout(timer);},[seconds]);
 const request=async()=>{if(busy||seconds)return;setBusy(true);setError('');try{
  const r=await authApi.requestEmailChallenge(email.trim(),verifyEmail);if(!r?.result?.challengeId)throw new Error();setChallenge(r.result.challengeId);setCode('');setSeconds(r.result.resendAfterSeconds);
 }catch(err){setError((err as {code?:number})?.code===1093?t('authRecovery.rateLimited'):t('authRecovery.unavailable'));}finally{setBusy(false);}};
 const confirm=async()=>{if(busy||!challenge)return;setBusy(true);setError('');try{
  await authApi.confirmEmailChallenge(challenge,code,password,verifyEmail);if(!verifyEmail){await signOut();router.replace('/auth/login');}setDone(true);setPassword('');setCode('');
 }catch{setError(t('authRecovery.invalid'));}finally{setBusy(false);}};
 if(verifyEmail&&status!=='signedIn')return <LoginRequired/>;
 return <Screen><Text>{t(verifyEmail?'authRecovery.verifyTitle':'authRecovery.resetTitle')}</Text>{done?<><Text>{t('authRecovery.done')}</Text><Button title={t(verifyEmail?'authRecovery.profile':'authRecovery.login')} onPress={()=>router.replace(verifyEmail?'/account/profile':'/auth/login')}/></>:<>
  <Text>{t('authRecovery.instructions')}</Text>{!verifyEmail?<TextField label={t('authRecovery.email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} value={email} onChangeText={setEmail} editable={!busy&&!challenge}/>:null}
  <Button title={seconds?t('authRecovery.resendIn',{seconds}):t(challenge?'authRecovery.resend':'authRecovery.send')} disabled={seconds>0||(!verifyEmail&&!email.trim())} loading={busy} onPress={()=>void request()}/>
  {challenge?<><Text>{t('authRecovery.sent')}</Text><TextField label={t('authRecovery.code')} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} value={code} onChangeText={setCode}/>
   {!verifyEmail?<TextField label={t('authRecovery.newPassword')} secureTextEntry autoComplete="new-password" maxLength={128} value={password} onChangeText={setPassword}/>:null}
   <Button title={t('authRecovery.confirm')} loading={busy} disabled={!/^\d{6}$/.test(code)||(!verifyEmail&&password.length<8)} onPress={()=>void confirm()}/></>:null}
  {error?<Text accessibilityRole="alert">{error}</Text>:null}</>}</Screen>;
}
