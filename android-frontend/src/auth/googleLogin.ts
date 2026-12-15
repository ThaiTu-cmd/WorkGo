import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { authApi } from '@/api/authApi';
import { getLanguage, translate } from '@/i18n';
const base64url=(value:string)=>value.replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export async function googleLogin(){
 const bytes=await Crypto.getRandomBytesAsync(32);
 const verifier=base64url(btoa(String.fromCharCode(...bytes)));
 const challenge=base64url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,verifier,{encoding:Crypto.CryptoEncoding.BASE64}));
 const started=await authApi.startGoogle(challenge,getLanguage());
 if(!started.result?.authorizationUrl?.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'))throw new Error(translate('authRecovery.googleUnavailable'));
 const result=await WebBrowser.openAuthSessionAsync(started.result.authorizationUrl,'workgo://auth/google-callback');
 if(result.type!=='success')throw new Error(translate('authRecovery.googleRejected'));
 const url=new URL(result.url);
 if(url.protocol!=='workgo:'||url.hostname!=='auth'||url.pathname!=='/google-callback'||url.searchParams.get('flowId')!==started.result.flowId)throw new Error(translate('authRecovery.googleRejected'));
 if(url.searchParams.has('error'))throw new Error(translate(url.searchParams.get('error')==='accountExists'?'authRecovery.accountExists':'authRecovery.googleRejected'));
 return authApi.completeGoogle(started.result.flowId,url.searchParams.get('ticket')??'',verifier);
}
