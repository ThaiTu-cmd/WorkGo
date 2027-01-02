import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text } from 'react-native';

import { authApi } from '@/api/authApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Button, Card, font, fonts, makeStyles, Screen, TextField } from '@/ui';

export function ChangePasswordScreen() {
  const { status, signOut } = useAuth();
  const styles = useStyles();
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
    if (next.length < 8 || next !== confirm) {
      setError(t('changePassword.mismatch'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authApi.changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      await signOut();
      router.replace('/auth/login');
    } catch (cause) {
      setError((cause as Error)?.message || t('changePassword.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Card>
        <Text style={styles.title}>{t('changePassword.title')}</Text>
        <TextField
          label={t('changePassword.current')}
          accessibilityLabel={t('changePassword.current')}
          secureTextEntry
          autoComplete="current-password"
          value={current}
          onChangeText={setCurrent}
        />
        <TextField
          label={t('changePassword.next')}
          accessibilityLabel={t('changePassword.next')}
          secureTextEntry
          autoComplete="new-password"
          value={next}
          onChangeText={setNext}
        />
        <TextField
          label={t('changePassword.confirm')}
          accessibilityLabel={t('changePassword.confirm')}
          secureTextEntry
          autoComplete="new-password"
          value={confirm}
          onChangeText={setConfirm}
        />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Button title={t('changePassword.title')} loading={busy} onPress={() => void submit()} />
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
