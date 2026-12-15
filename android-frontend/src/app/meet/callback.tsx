import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';
import { orderApi } from '@/api/orderApi';
import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { Button, Screen } from '@/ui';

export default function MeetCallbackScreen() {
  const t = useT();
  const router = useRouter();
  const { state, code } = useLocalSearchParams<{ state?: string; code?: string }>();
  const { status } = useAuth();
  const attempted = React.useRef(false);
  const [message, setMessage] = React.useState(t('livePreview.authorizationPending'));
  React.useEffect(() => {
    if (status !== 'signedIn' || !state || !code || attempted.current) return;
    attempted.current = true;
    orderApi.completeMeetAuthorization(state, code).then(response => {
      setMessage(response.result === true ? t('livePreview.authorized') : t('livePreview.authorizationFailed'));
    }).catch(() => setMessage(t('livePreview.authorizationFailed')));
  }, [status, state, code, t]);
  return <Screen><View style={{ padding: 20, gap: 12 }}>
    <Text>{t('livePreview.authorizationTitle')}</Text>
    <Text accessibilityRole="alert">{status === 'signedIn' ? message : t('livePreview.signInFirst')}</Text>
    <Button title={t('livePreview.back')} onPress={() => router.back()} />
  </View></Screen>;
}
