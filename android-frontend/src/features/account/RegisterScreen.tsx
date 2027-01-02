import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { Text, View, type TextInputProps } from 'react-native';
import { z } from 'zod';

import { splitFullName } from '@/api/adapters';
import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { safeRedirect } from '@/auth/useRequireAuth';
import { translate, useT } from '@/i18n';
import { BrandLogo, Button, font, fonts, makeStyles, radius, Screen, spacing, TextField } from '@/ui';

const schema = z
  .object({
    fullName: z.string().trim().min(2, { error: () => translate('registerScreen.vui_long_nhap_ho_va') }),
    userName: z.string().trim().min(3, { error: () => translate('registerScreen.ten_dang_nhap_toi_thieu') }),
    email: z.string().trim().email({ error: () => translate('registerScreen.email_khong_hop_le') }),
    phone: z.string().trim().regex(/^0\d{9}$/, { error: () => translate('registerScreen.so_dien_thoai_gom_10') }),
    password: z.string().min(8, { error: () => translate('registerScreen.mat_khau_toi_thieu_8') }),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    get message() {
      return translate('registerScreen.mat_khau_nhap_lai_khong');
    },
  });
type Values = z.infer<typeof schema>;

// True when the backend wants the email code before login (no sign-in right after sign-up).
export function needsEmailVerification(result: { emailVerificationRequired?: boolean } | null | undefined): boolean {
  return result?.emailVerificationRequired === true;
}

const FIELDS: { name: FieldPath<Values>; label: string; input?: TextInputProps }[] = [
  {
    name: 'fullName',
    get label() {
      return translate('registerScreen.ho_va_ten');
    },
    input: { autoComplete: 'name' },
  },
  {
    name: 'userName',
    get label() {
      return translate('registerScreen.ten_dang_nhap');
    },
    input: { autoCapitalize: 'none', autoComplete: 'username-new' },
  },
  { name: 'email', label: 'Email', input: { autoCapitalize: 'none', keyboardType: 'email-address', autoComplete: 'email' } },
  {
    name: 'phone',
    get label() {
      return translate('registerScreen.so_dien_thoai');
    },
    input: { keyboardType: 'phone-pad', autoComplete: 'tel' },
  },
  {
    name: 'password',
    get label() {
      return translate('registerScreen.mat_khau');
    },
    input: { secureTextEntry: true, autoComplete: 'new-password' },
  },
  {
    name: 'confirmPassword',
    get label() {
      return translate('registerScreen.nhap_lai_mat_khau');
    },
    input: { secureTextEntry: true },
  },
];

export function RegisterScreen() {
  const t = useT();
  const styles = useStyles();
  const { signIn } = useAuth();
  const router = useRouter();
  const { redirect, viaLogin } = useLocalSearchParams<{ redirect?: string; viaLogin?: string }>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: '', userName: '', email: '', phone: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const res = await authApi.register({
        ...splitFullName(v.fullName),
        userName: v.userName.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        password: v.password,
      });
      if (needsEmailVerification(res.result)) {
        const target = safeRedirect(redirect);
        router.replace({ pathname: '/auth/verify-registration', params: { email: v.email.trim(), ...(target ? { redirect: target } : {}) } });
        return;
      }
      await signIn(v.userName.trim(), v.password);
      const target = safeRedirect(redirect);
      const opened = viaLogin === '1' ? 2 : 1;
      if (target) {
        if (opened > 1) router.dismiss(opened - 1);
        router.replace(target);
      } else if (router.canDismiss()) router.dismiss(opened);
      else router.replace('/');
    } catch (err) {
      setFormError(errorMessage(err));
    }
  });

  return (
    <Screen edges={['bottom']} contentStyle={styles.container}>
      <BrandLogo size={26} />
      <View style={styles.head}>
        <Text style={styles.title}>{t('registerScreen.tao_tai_khoan')}</Text>
        <Text style={styles.subtitle}>{t('auth.registerSubtitle')}</Text>
      </View>
      {formError ? (
        <View style={styles.errorBox}>
          <Text style={styles.formError} accessibilityRole="alert">
            {formError}
          </Text>
        </View>
      ) : null}
      <View style={styles.form}>
        {FIELDS.map(({ name, label, input }) => (
          <Controller
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <TextField
                label={label}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={errors[name]?.message}
                {...input}
              />
            )}
          />
        ))}
        <Button title={t('registerScreen.dang_ky')} variant="dark" size="lg" loading={isSubmitting} onPress={onSubmit} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { padding: spacing.xl, gap: spacing.lg, backgroundColor: colors.card, flexGrow: 1 },
  head: { gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: font.hero + 4, letterSpacing: -0.5, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: font.body, color: colors.textSecondary, lineHeight: 22 },
  errorBox: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerBg },
  formError: { fontFamily: fonts.medium, color: colors.dangerHover, fontSize: font.small + 2 },
  form: { gap: spacing.md },
}));
