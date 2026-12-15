import * as React from 'react';
import { Text } from 'react-native';

import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { useT } from '@/i18n';
import { Button, Card, Screen, TextField } from '@/ui';

export function SecuritySupportScreen() {
  const t = useT();
  const [contact, setContact] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [receipt, setReceipt] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const flight = React.useRef(false);

  const submit = async () => {
    if (flight.current || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()) || !description.trim()) return;
    flight.current = true; setBusy(true); setError('');
    try {
      const response = await authApi.requestSecuritySupport({ contact: contact.trim(), description: description.trim() });
      if (response?.code !== 1000 || !response.result?.id) throw new Error(t('securitySupport.failed'));
      setReceipt(response.result.id);
    } catch (err) { setError(errorMessage(err)); }
    finally { flight.current = false; setBusy(false); }
  };

  return <Screen>
    <Text accessibilityRole="header">{t('securitySupport.title')}</Text>
    <Text>{t('securitySupport.explanation')}</Text>
    <Card>
      {receipt ? <Text selectable>{t('securitySupport.receipt', { p0: receipt })}</Text> : <>
        <TextField label={t('securitySupport.contact')} value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
        <TextField label={t('securitySupport.description')} value={description} onChangeText={setDescription} multiline maxLength={2000} />
        <Text>{t('securitySupport.noSecrets')}</Text>
        <Button title={t('securitySupport.submit')} disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()) || !description.trim()} loading={busy} onPress={() => void submit()} />
      </>}
      {error ? <Text accessibilityLiveRegion="polite">{error}</Text> : null}
    </Card>
  </Screen>;
}
