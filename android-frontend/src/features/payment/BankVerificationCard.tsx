import * as Crypto from 'expo-crypto';
import * as React from 'react';
import { Text } from 'react-native';

import { paymentApi } from '@/api/paymentApi';
import { useT } from '@/i18n';
import { Button, Card, font, fonts, makeStyles, TextField } from '@/ui';

type Bank = { id: string; bankCode: string; accountName: string; accountNumber: string };

export function BankVerificationCard({ onVerified }: { onVerified: (bank: Bank) => void }) {
  const t = useT();
  const styles = useStyles();
  const [bankCode, setBankCode] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [accountName, setAccountName] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const attempt = React.useRef<{ payload: string; id: string } | null>(null);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const bank = { bankCode: bankCode.trim(), accountNumber: accountNumber.trim(), accountName: accountName.trim().toUpperCase() };
    const payload = JSON.stringify(bank);
    if (attempt.current?.payload !== payload) attempt.current = { payload, id: Crypto.randomUUID() };
    const id = attempt.current!.id;
    try {
      const response = await paymentApi.verifyBeneficiary({ ...bank, verifiedBeneficiaryId: id });
      const b = response?.result;
      if (b?.id !== id || b.bankCode !== bank.bankCode || b.accountNumber !== bank.accountNumber || b.accountName !== bank.accountName) throw new Error();
      onVerified(b);
      attempt.current = null;
      setBankCode('');
      setAccountNumber('');
      setAccountName('');
    } catch (err) {
      setError((err as { code?: number }).code === 3721 ? t('bankVerification.rateLimited') : t('bankVerification.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Text style={styles.title}>{t('bankVerification.title')}</Text>
      <Text style={styles.muted}>{t('bankVerification.description')}</Text>
      <TextField label={t('bankVerification.bankCode')} value={bankCode} onChangeText={setBankCode} maxLength={30} editable={!busy} />
      <TextField label={t('bankVerification.accountNumber')} value={accountNumber} onChangeText={setAccountNumber} maxLength={19} keyboardType="number-pad" editable={!busy} />
      <TextField label={t('bankVerification.accountName')} value={accountName} onChangeText={setAccountName} maxLength={255} autoCapitalize="characters" editable={!busy} />
      <Button
        title={t(busy ? 'bankVerification.verifying' : 'bankVerification.verify')}
        loading={busy}
        disabled={!/^[A-Za-z0-9_-]{2,30}$/.test(bankCode.trim()) || !/^\d{8,19}$/.test(accountNumber.trim()) || accountName.trim().length < 2}
        onPress={() => void submit()}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
