import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text } from 'react-native';

import { authApi } from '@/api/authApi';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { safeRedirect } from '@/auth/useRequireAuth';
import { useT } from '@/i18n';
import { Button, Card, font, fonts, makeStyles, Screen, TextField } from '@/ui';

// reset: forgot password (email + code + new password). verify: signed-in user confirms email.
// register: right after sign-up, guest, no password: the email comes in as a param and the code is requested once.
export type ChallengeMode = 'reset' | 'verify' | 'register';

export function EmailChallengeScreen({ verifyEmail = false, mode, email = '', redirect }: { verifyEmail?: boolean; mode?: ChallengeMode; email?: string; redirect?: string }) {
  const { claims, status } = useAuth();
  const resolved: ChallengeMode = mode ?? (verifyEmail ? 'verify' : 'reset');
  return <EmailChallengeSession key={`${status}:${claims?.userId ?? ''}:${resolved}`} mode={resolved} initialEmail={email} redirect={redirect} />;
}

function EmailChallengeSession({ mode, initialEmail, redirect }: { mode: ChallengeMode; initialEmail: string; redirect?: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const { status, signOut } = useAuth();
  const verifyEmail = mode === 'verify';
  const isRegister = mode === 'register';
  const [email, setEmail] = React.useState(initialEmail);
  const [code, setCode] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [challenge, setChallenge] = React.useState<string | null>(null);
  const [seconds, setSeconds] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [done, setDone] = React.useState(false);
  const autoRequested = React.useRef(false);

  React.useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const request = React.useCallback(async () => {
    if (busy || seconds) return;
    setBusy(true);
    setError('');
    try {
      const r = isRegister ? await authApi.requestRegistrationVerification(email.trim()) : await authApi.requestEmailChallenge(email.trim(), verifyEmail);
      if (!r?.result?.challengeId) throw new Error();
      setChallenge(r.result.challengeId);
      setCode('');
      setSeconds(r.result.resendAfterSeconds);
    } catch (err) {
      setError((err as { code?: number })?.code === 1093 ? t('authRecovery.rateLimited') : t('authRecovery.unavailable'));
    } finally {
      setBusy(false);
    }
  }, [busy, seconds, email, verifyEmail, isRegister, t]);

  React.useEffect(() => {
    if (isRegister && initialEmail && !autoRequested.current) {
      autoRequested.current = true;
      void request();
    }
  }, [isRegister, initialEmail, request]);

  const confirm = async () => {
    if (busy || !challenge) return;
    setBusy(true);
    setError('');
    try {
      if (isRegister) {
        await authApi.confirmRegistrationVerification(challenge, code);
        setCode('');
        const target = safeRedirect(redirect);
        router.replace(target ? { pathname: '/auth/login', params: { redirect: target } } : '/auth/login');
        return;
      }
      await authApi.confirmEmailChallenge(challenge, code, password, verifyEmail);
      if (!verifyEmail) {
        await signOut();
        router.replace('/auth/login');
      }
      setDone(true);
      setPassword('');
      setCode('');
    } catch {
      setError(t('authRecovery.invalid'));
    } finally {
      setBusy(false);
    }
  };

  if (verifyEmail && status !== 'signedIn') return <LoginRequired />;
  const titleKey = verifyEmail ? 'authRecovery.verifyTitle' : isRegister ? 'authRecovery.registerTitle' : 'authRecovery.resetTitle';

  return (
    <Screen>
      <Card>
        <Text style={styles.title}>{t(titleKey)}</Text>
        {done ? (
          <>
            <Text style={styles.success}>{t('authRecovery.done')}</Text>
            <Button title={t(verifyEmail ? 'authRecovery.profile' : 'authRecovery.login')} onPress={() => router.replace(verifyEmail ? '/account/profile' : '/auth/login')} />
          </>
        ) : (
          <>
            <Text style={styles.body}>{t('authRecovery.instructions')}</Text>
            {!verifyEmail ? (
              <TextField
                label={t('authRecovery.email')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChangeText={setEmail}
                editable={!busy && !challenge}
              />
            ) : null}
            <Button
              title={seconds ? t('authRecovery.resendIn', { seconds }) : t(challenge ? 'authRecovery.resend' : 'authRecovery.send')}
              variant={challenge ? 'secondary' : 'primary'}
              disabled={seconds > 0 || (!verifyEmail && !email.trim())}
              loading={busy}
              onPress={() => void request()}
            />
            {challenge ? (
              <>
                <Text style={styles.sent}>{t('authRecovery.sent')}</Text>
                <TextField label={t('authRecovery.code')} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} value={code} onChangeText={setCode} />
                {mode === 'reset' ? <TextField label={t('authRecovery.newPassword')} secureTextEntry autoComplete="new-password" maxLength={128} value={password} onChangeText={setPassword} /> : null}
                <Button title={t('authRecovery.confirm')} loading={busy} disabled={!/^\d{6}$/.test(code) || (mode === 'reset' && password.length < 8)} onPress={() => void confirm()} />
              </>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </>
        )}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  sent: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.primaryDark },
  success: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.success },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
