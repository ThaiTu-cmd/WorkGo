import Ionicons from '@expo/vector-icons/Ionicons';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';
import { z } from 'zod';

import { ApiError, errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { safeRedirect } from '@/auth/useRequireAuth';
import { translate, useT } from '@/i18n';
import { BrandLogo, Button, font, fonts, makeStyles, radius, Screen, spacing, TextField, useColors } from '@/ui';
import { GoogleLoginButton } from './GoogleLoginButton';

const schema = z.object({
  userName: z.string().trim().min(1, { error: () => translate('loginScreen.vui_long_nhap_ten_dang') }),
  password: z.string().min(1, { error: () => translate('loginScreen.vui_long_nhap_mat_khau') }),
});
type Values = z.infer<typeof schema>;

// Error 1095 (HTTP 403): right password, email not verified yet. Returns the email to prefill
// ('' when the login was a username), or null for any other error.
export function unverifiedEmailOf(err: unknown, identifier: string): string | null {
  if (!(err instanceof ApiError && err.status === 403 && err.code === 1095)) return null;
  return identifier.includes('@') ? identifier.trim() : '';
}

export function LoginScreen() {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const { signIn } = useAuth();
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = React.useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { userName: '', password: '' } });

  const onSubmit = handleSubmit(async ({ userName, password }) => {
    setFormError(null);
    setUnverifiedEmail(null);
    try {
      await signIn(userName.trim(), password);
      const target = safeRedirect(redirect);
      if (target) router.replace(target);
      else if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (err) {
      const unverified = unverifiedEmailOf(err, userName);
      if (unverified !== null) {
        setUnverifiedEmail(unverified);
        setFormError(t('loginScreen.email_chua_xac_minh'));
        return;
      }
      const badCredentials = err instanceof ApiError && (err.status === 401 || (err.status === 404 && err.code === 1006));
      setFormError(badCredentials ? t('loginScreen.sai_ten_dang_nhap_hoac') : errorMessage(err));
    }
  });

  return (
    <Screen edges={['bottom']} contentStyle={styles.container}>
      <View style={styles.brand}>
        <BrandLogo size={26} />
      </View>

      <View style={styles.head}>
        <Text style={styles.title}>{t('loginScreen.dang_nhap_workgo')}</Text>
        <Text style={styles.subtitle}>{t('auth.loginSubtitle')}</Text>
      </View>

      {formError ? (
        <View style={styles.errorBox}>
          <Text style={styles.formError} accessibilityRole="alert">
            {formError}
          </Text>
        </View>
      ) : null}

      {unverifiedEmail !== null ? (
        <Button
          title={t('loginScreen.xac_minh_email')}
          variant="secondary"
          onPress={() =>
            router.push({ pathname: '/auth/verify-registration', params: { email: unverifiedEmail, ...(redirect ? { redirect } : {}) } })
          }
        />
      ) : null}

      <View style={styles.form}>
        <Controller
          control={control}
          name="userName"
          render={({ field }) => (
            <TextField
              label={t('loginScreen.ten_dang_nhap')}
              autoCapitalize="none"
              autoComplete="username"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.userName?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <TextField
              label={t('loginScreen.mat_khau')}
              secureTextEntry
              autoComplete="password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.password?.message}
            />
          )}
        />
        <View style={styles.rowEnd}>
          <Link href="/auth/password-reset" style={styles.inlineLink}>
            {t('authRecovery.forgotPassword')}
          </Link>
        </View>

        <Button title={t('loginScreen.dang_nhap')} variant="dark" size="lg" loading={isSubmitting} onPress={onSubmit} />
      </View>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>{t('auth.or')}</Text>
        <View style={styles.dividerLine} />
      </View>

      <GoogleLoginButton />

      <View style={styles.links}>
        <Link
          href={{ pathname: '/auth/register', params: { viaLogin: '1', ...(redirect ? { redirect } : {}) } }}
          style={styles.link}>
          {t('loginScreen.chua_co_tai_khoan_dang')}
        </Link>
        <Link href="/auth/security-support" style={styles.linkMuted}>
          {t('securitySupport.link')}
        </Link>
      </View>

      {/* Compact brand trust strip mirroring website Auth right panel */}
      <View style={styles.trustPanel}>
        {[t('auth.trustPoint1'), t('auth.trustPoint2'), t('auth.trustPoint3')].map((pt) => (
          <View key={pt} style={styles.trustRow}>
            <Ionicons name="checkmark-circle-outline" size={18} color={colors.brand400} />
            <Text style={styles.trustText}>{pt}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { padding: spacing.xl, gap: spacing.lg, backgroundColor: colors.card, flexGrow: 1 },
  brand: { marginBottom: spacing.xs },
  head: { gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: font.hero + 4, letterSpacing: -0.5, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: font.body, color: colors.textSecondary, lineHeight: 22 },
  errorBox: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerBg },
  formError: { fontFamily: fonts.medium, color: colors.dangerHover, fontSize: font.small + 2 },
  form: { gap: spacing.md },
  rowEnd: { alignItems: 'flex-end', marginTop: -spacing.xs },
  inlineLink: { fontFamily: fonts.semibold, color: colors.primaryDark, fontSize: font.small + 1, textDecorationLine: 'underline' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.8, color: colors.muted },
  links: { gap: spacing.xs, alignItems: 'center' },
  link: { fontFamily: fonts.semibold, color: colors.primaryDark, fontSize: font.body, textAlign: 'center', paddingVertical: 6 },
  linkMuted: { fontFamily: fonts.regular, color: colors.muted, fontSize: font.small + 1, textAlign: 'center', paddingVertical: 4 },
  trustPanel: {
    marginTop: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.brand900,
    gap: spacing.sm + 2,
  },
  trustRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  trustText: { flex: 1, fontFamily: fonts.regular, fontSize: font.small + 1, lineHeight: 19, color: 'rgba(255,255,255,0.9)' },
}));
