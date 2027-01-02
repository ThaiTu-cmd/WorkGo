import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text } from 'react-native';

import { errorMessage } from '@/api/errors';
import { trustApi } from '@/api/trustApi';
import type { ReportTargetType } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { Button, Card, fonts, makeStyles, TextField } from '@/ui';

import { PrivateAttachments } from './PrivateAttachments';

export function ReportTargetCard({ targetType, targetId }: { targetType: ReportTargetType; targetId: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const { status } = useAuth();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [receipt, setReceipt] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const flight = React.useRef(false);

  const submit = async () => {
    if (flight.current || !targetId || reason.trim().length < 20) return;
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await trustApi.submitReport({ targetType, targetId, reason: reason.trim() });
      if (response?.result?.targetId !== targetId || !response.result.reportId) throw new Error(t('reportTarget.failed'));
      setReceipt(response.result.reportId);
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  return (
    <Card>
      {receipt ? <PrivateAttachments kind="report" id={receipt} /> : null}
      {receipt ? (
        <Text selectable style={styles.success}>{t('reportTarget.receipt', { p0: receipt })}</Text>
      ) : (
        <>
          <Button
            title={t('reportTarget.open')}
            variant="secondary"
            size="sm"
            onPress={() => (status === 'signedIn' ? setOpen((value) => !value) : router.push('/auth/login'))}
          />
          {open ? (
            <>
              <TextField label={t('reportTarget.reason')} value={reason} onChangeText={setReason} maxLength={150} multiline />
              <Button title={t('reportTarget.submit')} disabled={busy || reason.trim().length < 20} loading={busy} onPress={() => void submit()} />
            </>
          ) : null}
        </>
      )}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  success: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.success, fontVariant: ['tabular-nums'] },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
