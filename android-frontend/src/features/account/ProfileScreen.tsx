import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';
import { z } from 'zod';

import { joinFullName, splitFullName } from '@/api/adapters';
import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { Avatar, Button, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, TextField } from '@/ui';
import { pickImage } from '@/lib/image';

import { phoneMessage } from './addressSchema';
import { useMe, useUpdateMe } from './hooks';
import { translate, useT } from '@/i18n';

const schema = z.object({
  fullName: z.string().trim().min(2, { error: () => translate('profileScreen.vui_long_nhap_ho_va') }),
  email: z.string().trim().email({ error: () => translate('profileScreen.email_khong_hop_le') }),
  phone: z.string().trim().regex(/^0\d{9}$/, { error: phoneMessage }),
  bio: z.string().trim().max(2000),
  dateOfBirth: z.string().trim().refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)), { error: () => translate('profileScreen.ngay_sinh_khong_hop_le') }),
  gender: z.string().trim().max(20),
  city: z.string().trim().max(120),
  languages: z.string().trim().max(255),
});
type Values = z.infer<typeof schema>;

export function ProfileScreen() {
  const signedIn = useRequireAuth();
  const me = useMe(signedIn);
  if (!signedIn) return <LoginRequired edges={['bottom']} />;
  if (me.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={60} />
      </Screen>
    );
  }
  if (me.isError || !me.data) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      </Screen>
    );
  }
  return (
    <ProfileForm
      initial={{ fullName: joinFullName(me.data), email: me.data.email ?? '', phone: me.data.phone ?? '',
        bio: me.data.bio ?? '', dateOfBirth: me.data.dateOfBirth ?? '', gender: me.data.gender ?? '',
        city: me.data.city ?? '', languages: me.data.languages ?? '' }}
      avatarUrl={me.data.avatarUrl}
      userName={me.data.userName}
    />
  );
}

function ProfileForm({ initial, avatarUrl, userName }: { initial: Values; avatarUrl?: string | null; userName: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const update = useUpdateMe();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pickedAvatar, setPickedAvatar] = React.useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      let savedAvatarUrl = avatarUrl ?? undefined;
      if (pickedAvatar) {
        const response = await authApi.uploadProfileMedia(pickedAvatar, 'USER_AVATAR');
        const url = response.result?.url;
        if (response.code !== 1000 || !url || !/^\/api\/v1\/identity\/profile-media\/[0-9a-f-]+\/content$/i.test(url)) {
          throw new Error(t('profileScreen.tai_anh_that_bai'));
        }
        savedAvatarUrl = url;
      }
      await update.mutateAsync({ ...splitFullName(v.fullName), email: v.email.trim(), phone: v.phone.trim(),
        avatarUrl: savedAvatarUrl, bio: v.bio.trim(), dateOfBirth: v.dateOfBirth.trim() || undefined,
        gender: v.gender.trim(), city: v.city.trim(), languages: v.languages.trim() });
      router.back();
    } catch (err) {
      setFormError(errorMessage(err));
    }
  });

  const chooseAvatar = async () => {
    setFormError(null);
    try {
      const picked = await pickImage('library');
      if (picked) setPickedAvatar(picked.uri);
    } catch (err) {
      setFormError(errorMessage(err));
    }
  };

  const field = (name: keyof Values, label: string, extra: object = {}) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f }) => (
        <TextField label={label} value={f.value} onChangeText={f.onChange} onBlur={f.onBlur} error={errors[name]?.message} {...extra} />
      )}
    />
  );

  return (
    <Screen edges={['bottom']}>
      {formError ? <Text style={styles.error}>{formError}</Text> : null}
      <Avatar name={initial.fullName || userName} size={72} uri={pickedAvatar ?? avatarUrl} />
      <Button title={t('profileScreen.chon_anh_dai_dien')} variant="secondary" disabled={isSubmitting} onPress={() => void chooseAvatar()} />
      {field('fullName', t('profileScreen.ho_va_ten'))}
      {field('email', 'Email', { autoCapitalize: 'none', keyboardType: 'email-address' })}
      {field('phone', t('profileScreen.so_dien_thoai'), { keyboardType: 'phone-pad' })}
      {field('bio', t('profileScreen.gioi_thieu'), { multiline: true })}
      {field('dateOfBirth', t('profileScreen.ngay_sinh'), { placeholder: 'YYYY-MM-DD' })}
      {field('gender', t('profileScreen.gioi_tinh'))}
      {field('city', t('profileScreen.thanh_pho'))}
      {field('languages', t('profileScreen.ngon_ngu'))}
      <Button title={t('profileScreen.luu')} loading={isSubmitting} onPress={onSubmit} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: font.small + 1, lineHeight: 20 },
}));
