import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { http } from '@/api/client';
import { API_BASE_URL } from '@/lib/env';
import { translate } from '@/i18n';
export const FCM_ENABLED=process.env.EXPO_PUBLIC_ENABLE_FCM==='true';
// Load the native module only when push is explicitly enabled.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadNotifications=():typeof import('expo-notifications')=>require('expo-notifications');
const INSTALLATION='workgo.push.installation',CONSENT='workgo.push.enabled';
let installation:Promise<string>|null=null;
async function installationKey(){
 if(!installation)installation=(async()=>{const saved=await SecureStore.getItemAsync(INSTALLATION);if(saved&&/^[A-Za-z0-9_-]{43}$/.test(saved))return saved;
  const value=btoa(String.fromCharCode(...await Crypto.getRandomBytesAsync(32))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');await SecureStore.setItemAsync(INSTALLATION,value);return value;
 })().catch(err=>{installation=null;throw err;});
 return installation;
}
export async function readPushConsent(){return await SecureStore.getItemAsync(CONSENT)==='true';}
export async function registerPushToken(requestPermission=false){
 if(!FCM_ENABLED||Platform.OS!=='android')throw new Error(translate('push.unavailable'));
 const Notifications=loadNotifications();
 await Notifications.setNotificationChannelAsync('default',{name:'WorkGo',importance:Notifications.AndroidImportance.DEFAULT});
 let permission=await Notifications.getPermissionsAsync();if(permission.status!=='granted'&&requestPermission)permission=await Notifications.requestPermissionsAsync();
 if(permission.status!=='granted')throw new Error(translate('push.denied'));
 const device=await Notifications.getDevicePushTokenAsync();if(device.type!=='android'||typeof device.data!=='string')throw new Error(translate('push.unavailable'));
 const response=await http.put<{result:{registrationId:string}}>('/communication/push-tokens',{installationKey:await installationKey(),token:device.data});
 if(!/^[a-f0-9]{64}$/.test(response.result?.registrationId??''))throw new Error(translate('push.failed'));
}
async function revokeOnServer(token:string|null){
 if(!token)return;const key=await SecureStore.getItemAsync(INSTALLATION);if(!key)return;
 // Use the old credential explicitly: a late logout cannot revoke the next account's registration.
 await fetch(`${API_BASE_URL}/communication/push-tokens/revoke`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({installationKey:key}),signal:AbortSignal.timeout(5000)});
}
export async function setPushConsent(enabled:boolean,token:string|null){
 if(enabled){await registerPushToken(true);await SecureStore.setItemAsync(CONSENT,'true');}
 else {const Notifications=loadNotifications();await Notifications.unregisterForNotificationsAsync();await SecureStore.setItemAsync(CONSENT,'false');await revokeOnServer(token).catch(()=>{});}
}
export async function unregisterPushOnLogout(token:string|null){
 if(!FCM_ENABLED)return;
 const Notifications=loadNotifications();
 await Notifications.unregisterForNotificationsAsync().catch(()=>{});
 await revokeOnServer(token).catch(()=>{});
}
