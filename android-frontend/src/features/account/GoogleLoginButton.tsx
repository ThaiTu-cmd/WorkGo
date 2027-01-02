import Ionicons from '@expo/vector-icons/Ionicons';
import * as React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { Button, font, fonts, makeStyles, spacing, useColors } from '@/ui';

export function GoogleLoginButton() {
  const t = useT();
  const router = useRouter();
  const styles = useStyles();
  const colors = useColors();
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
      router.replace('/');
    } catch (err) {
      setError((err as Error).message || t('authRecovery.googleUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Button
        title={t('authRecovery.googleLogin')}
        size="lg"
        loading={busy}
        variant="secondary"
        leftIcon={<Ionicons name="logo-google" size={18} color={colors.text} />}
        onPress={() => void start()}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: spacing.xs },
  error: { fontFamily: fonts.medium, fontSize: font.small + 1, color: colors.danger, textAlign: 'center' },
}));
