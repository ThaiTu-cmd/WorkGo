import * as React from 'react';
import { Text, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { authApi } from '@/api/authApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Button, Card, Screen } from '@/ui';

export function ChangePasswordScreen() {
  const { status, signOut } = useAuth();
  const router = useRouter();
  const t = useT();
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  if (status !== 'signedIn') return <LoginRequired />;
  const submit = async () => {
    if (busy) return;
    if (next.length < 8 || next !== confirm) { setError(t('changePassword.mismatch')); return; }
    setBusy(true); setError('');
    try {
      await authApi.changePassword(current, next);
      setCurrent(''); setNext(''); setConfirm('');
      await signOut();
      router.replace('/auth/login');
    } catch (cause) { setError((cause as Error)?.message || t('changePassword.failed')); }
    finally { setBusy(false); }
  };
  return <Screen edges={['bottom']}><Card>
    <Text>{t('changePassword.title')}</Text>
    <TextInput accessibilityLabel={t('changePassword.current')} secureTextEntry autoComplete="current-password" value={current} onChangeText={setCurrent} />
    <TextInput accessibilityLabel={t('changePassword.next')} secureTextEntry autoComplete="new-password" value={next} onChangeText={setNext} />
    <TextInput accessibilityLabel={t('changePassword.confirm')} secureTextEntry autoComplete="new-password" value={confirm} onChangeText={setConfirm} />
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
    <Button title={t('changePassword.title')} loading={busy} onPress={() => void submit()} />
  </Card></Screen>;
}
