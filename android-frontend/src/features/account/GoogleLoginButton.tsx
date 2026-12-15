import * as React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { Button } from '@/ui';
export function GoogleLoginButton(){
 const t=useT();const router=useRouter();const {signInWithGoogle}=useAuth();const [busy,setBusy]=React.useState(false);const [error,setError]=React.useState('');
 const start=async()=>{if(busy)return;setBusy(true);setError('');try{await signInWithGoogle();router.replace('/');}catch(err){setError((err as Error).message||t('authRecovery.googleUnavailable'));}finally{setBusy(false);}};
 return <View><Button title={t('authRecovery.googleLogin')} loading={busy} variant="secondary" onPress={()=>void start()}/>{error?<Text accessibilityRole="alert">{error}</Text>:null}</View>;
}
