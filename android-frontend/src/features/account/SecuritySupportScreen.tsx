import * as React from 'react';
import { Text } from 'react-native';

import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { useT } from '@/i18n';
import { Button, Card, fonts, makeStyles, Screen, TextField } from '@/ui';

export function SecuritySupportScreen() {
  const t = useT();
  const styles = useStyles();
  const [contact, setContact] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [receipt, setReceipt] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const flight = React.useRef(false);

  const submit = async () => {
    if (flight.current || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()) || !description.trim()) return;
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await authApi.requestSecuritySupport({ contact: contact.trim(), description: description.trim() });
      if (response?.code !== 1000 || !response.result?.id) throw new Error(t('securitySupport.failed'));
      setReceipt(response.result.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.title}>{t('securitySupport.title')}</Text>
      <Text style={styles.body}>{t('securitySupport.explanation')}</Text>
      <Card>
        {receipt ? (
          <Text selectable style={styles.success}>{t('securitySupport.receipt', { p0: receipt })}</Text>
        ) : (
          <>
            <TextField label={t('securitySupport.contact')} value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
            <TextField label={t('securitySupport.description')} value={description} onChangeText={setDescription} multiline maxLength={2000} />
            <Text style={styles.muted}>{t('securitySupport.noSecrets')}</Text>
            <Button
              title={t('securitySupport.submit')}
              disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()) || !description.trim()}
              loading={busy}
              onPress={() => void submit()}
            />
          </>
        )}
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, letterSpacing: -0.3, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  success: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.success, fontVariant: ['tabular-nums'] },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
