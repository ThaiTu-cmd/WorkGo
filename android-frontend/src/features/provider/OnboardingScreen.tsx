import { useRouter } from 'expo-router';
import { getDocumentAsync } from 'expo-document-picker';
import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { Badge, Button, Card, Chip, ErrorState, font, makeStyles, Screen, SkeletonList, spacing, TextField } from '@/ui';

import { useCreateProviderProfile, useMyProviderProfile } from './hooks';
import { verificationApi } from '@/api/verificationApi';
import { providerApi } from '@/api/providerApi';
import { qk } from '@/api/queryKeys';
import { translate, useT } from '@/i18n';

const STATUS_TEXT: Record<string, { label: string; hint: string; tone: 'warning' | 'success' | 'danger' }> = {
  PENDING: {
    get label() {
      return translate('onboardingScreen.dang_cho_duyet');
    },
    get hint() {
      return translate('onboardingScreen.admin_se_xem_xet_ho');
    },
    tone: 'warning',
  },
  VERIFIED: {
    get label() {
      return translate('onboardingScreen.da_duyet');
    },
    get hint() {
      return translate('onboardingScreen.ho_so_da_duoc_duyet');
    },
    tone: 'success',
  },
  REJECTED: {
    get label() {
      return translate('onboardingScreen.bi_tu_choi');
    },
    get hint() {
      return translate('onboardingScreen.ho_so_chua_dat_yeu');
    },
    tone: 'danger',
  },
};

export function OnboardingScreen() {
  const t = useT();
  const styles = useStyles();
  const signedIn = useRequireAuth();
  const router = useRouter();
  const { claims, refresh } = useAuth();
  const queryClient = useQueryClient();
  const profile = useMyProviderProfile(signedIn);
  const create = useCreateProviderProfile();
  const [providerType, setProviderType] = React.useState<'INDIVIDUAL' | 'COMPANY'>('INDIVIDUAL');
  const [businessName, setBusinessName] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [cccdNumber, setCccdNumber] = React.useState('');
  const [kycFiles, setKycFiles] = React.useState<Array<{ uri: string; name: string; type: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editBio, setEditBio] = React.useState('');
  const [editAccepting, setEditAccepting] = React.useState(false);
  const saveProfile = useMutation({
    mutationFn: (body: Parameters<typeof providerApi.updateMyProfile>[0]) => providerApi.updateMyProfile(body),
    onSuccess: (response) => {
      queryClient.setQueryData(qk.providerMe(), response.result);
      void queryClient.invalidateQueries({ queryKey: qk.services() });
      void queryClient.invalidateQueries({ queryKey: ['service'] });
      setEditing(false);
      setError(null);
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const verifications = useQuery({
    queryKey: ['providerVerifications', claims?.userId],
    enabled: signedIn && Boolean(profile.data),
    queryFn: async () => (await verificationApi.getMy(0, 20)).result.data,
  });
  const submitVerification = useMutation({
    mutationFn: async (number: string) => {
      const created = await verificationApi.submit({ verificationType: 'IDENTITY_CARD', documentType: `CCCD: ${number}` });
      const verificationId = created.result?.providerVerificationId;
      if (verificationId && kycFiles.length > 0 && verificationApi.uploadDocument) {
        for (const file of kycFiles) {
          await verificationApi.uploadDocument(verificationId, file);
        }
      }
      return created;
    },
    onSuccess: () => { setCccdNumber(''); setKycFiles([]); setError(null); void verifications.refetch(); },
    onError: (err) => setError(errorMessage(err)),
  });
  const pickKycFiles = async () => {
    try {
      const sel = await getDocumentAsync({ copyToCacheDirectory: true, multiple: true, type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] });
      if (sel.canceled) return;
      const assets = sel.assets.slice(0, 5).map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? 'image/jpeg' }));
      if (sel.assets.some((a) => (a.size ?? 0) > 10 * 1024 * 1024)) {
        setError('Mỗi tệp tài liệu xác minh tối đa 10 MB.');
        return;
      }
      setKycFiles(assets);
      setError(null);
    } catch (err) {
      setError(errorMessage(err as Error));
    }
  };

  if (!signedIn) return <LoginRequired edges={['bottom']} />;
  if (profile.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={2} height={120} />
      </Screen>
    );
  }
  if (profile.isError) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} />
      </Screen>
    );
  }

  const updateRoles = async () => {
    setRefreshing(true);
    const ok = await refresh();
    setRefreshing(false);
    if (ok) router.replace('/provider/services');
  };

  if (profile.data) {
    const s = STATUS_TEXT[profile.data.verificationStatus ?? 'PENDING'] ?? STATUS_TEXT.PENDING;
    const records = verifications.data ?? [];
    const pending = records.some((row) => row.verificationStatus === 'PENDING');
    const verified = profile.data.verificationStatus === 'VERIFIED' || records.some((row) => row.verificationStatus === 'VERIFIED');
    const submitExisting = () => {
      const number = cccdNumber.trim();
      if (!/^\d{9,12}$/.test(number)) { setError(t('onboardingScreen.invalid_document_number')); return; }
      setError(null);
      void submitVerification.mutateAsync(number).catch(() => undefined);
    };
    const startEditing = () => {
      setEditName(profile.data!.businessName ?? '');
      setEditBio(profile.data!.bio ?? '');
      setEditAccepting(profile.data!.acceptingOrders ?? profile.data!.isAcceptingOrders ?? false);
      setEditing(true);
      setError(null);
    };
    const saveEditing = () => {
      if (editName.trim().length < 2 || editBio.trim().length < 20) {
        setError(t('onboardingScreen.invalid_profile_edit'));
        return;
      }
      void saveProfile.mutateAsync({ businessName: editName.trim(), bio: editBio.trim(), isAcceptingOrders: editAccepting }).catch(() => undefined);
    };
    return (
      <Screen edges={['bottom']}>
        <Card>
          <Text style={styles.title}>{profile.data.businessName}</Text>
          <Badge label={s.label} tone={s.tone} />
          <Text style={styles.muted}>{s.hint}</Text>
          {editing ? <>
            <TextField label={t('onboardingScreen.edit_name')} value={editName} onChangeText={setEditName} />
            <TextField label={t('onboardingScreen.edit_bio')} value={editBio} onChangeText={setEditBio} multiline style={styles.multiline} />
            <Chip label={t('onboardingScreen.accepting_orders')} selected={editAccepting} onPress={() => setEditAccepting(true)} />
            <Chip label={t('onboardingScreen.pause_orders')} selected={!editAccepting} onPress={() => setEditAccepting(false)} />
            <Button title={t('onboardingScreen.save_profile')} loading={saveProfile.isPending} onPress={saveEditing} />
            <Button title={t('onboardingScreen.cancel_edit')} variant="secondary" onPress={() => { setEditing(false); setError(null); }} />
          </> : <Button title={t('onboardingScreen.edit_profile')} variant="secondary" onPress={startEditing} />}
        </Card>
        <Card>
          <Text style={styles.title}>{t('onboardingScreen.verification_history')}</Text>
          {verifications.isPending ? <Text>{t('onboardingScreen.loading_verifications')}</Text> : null}
          {verifications.isError ? <Button title={t('onboardingScreen.retry_verifications')} onPress={() => void verifications.refetch()} /> : null}
          {records.map((row) => (
            <View key={row.providerVerificationId} style={styles.record}>
              <Text>{row.documentType?.split(':')[0] || 'CCCD'} · {STATUS_TEXT[row.verificationStatus]?.label ?? row.verificationStatus}</Text>
              {row.submittedAt ? <Text style={styles.muted}>{row.submittedAt.slice(0, 10)}</Text> : null}
            </View>
          ))}
          {verifications.isSuccess && !pending && !verified ? <>
            <TextField label={t('onboardingScreen.document_number')} value={cccdNumber} onChangeText={setCccdNumber} keyboardType="number-pad" />
            <Button title="Chọn ảnh/PDF giấy tờ (tuỳ chọn)" variant="secondary" onPress={() => void pickKycFiles()} />
            {kycFiles.map((f, i) => <Text key={`${f.uri}-${i}`} style={styles.muted}>{f.name}</Text>)}
            <Button title={t('onboardingScreen.submit_verification')} loading={submitVerification.isPending} onPress={submitExisting} />
          </> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Card>
        {hasRole(claims, 'PROVIDER') ? (
          <Button title={t('onboardingScreen.den_dich_vu_cua_toi')} onPress={() => router.replace('/provider/services')} />
        ) : (
          <Button title={t('onboardingScreen.cap_nhat_quyen')} loading={refreshing} onPress={() => void updateRoles()} />
        )}
      </Screen>
    );
  }

  const submit = async () => {
    setError(null);
    if (businessName.trim().length < 2) return setError(t('onboardingScreen.vui_long_nhap_ten_hien'));
    if (bio.trim().length < 20) return setError(t('onboardingScreen.gioi_thieu_toi_thieu_20'));
    const cleanCccd = cccdNumber.trim();
    if (cleanCccd && !/^\d{9,12}$/.test(cleanCccd)) return setError(t('onboardingScreen.invalid_document_number'));
    try {
      await create.mutateAsync({ providerType, businessName: businessName.trim(), bio: bio.trim() });
      if (cleanCccd) {
        await submitVerification.mutateAsync(cleanCccd);
      }
    } catch (err) {
      setError(errorMessage(err as Error));
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Text style={styles.title}>{t('onboardingScreen.tro_thanh_chuyen_gia')}</Text>
      <Text style={styles.muted}>{t('onboardingScreen.gui_ho_so_de_admin')}</Text>
      <View style={styles.row}>
        <Chip
          label={t('onboardingScreen.ca_nhan')}
          selected={providerType === 'INDIVIDUAL'}
          onPress={() => setProviderType('INDIVIDUAL')}
        />
        <Chip label={t('onboardingScreen.doanh_nghiep')} selected={providerType === 'COMPANY'} onPress={() => setProviderType('COMPANY')} />
      </View>
      <TextField label={t('onboardingScreen.ten_hien_thi')} value={businessName} onChangeText={setBusinessName} />
      <TextField label={t('onboardingScreen.gioi_thieu')} value={bio} onChangeText={setBio} multiline style={styles.multiline} />
      <TextField label={t('onboardingScreen.document_number')} value={cccdNumber} onChangeText={setCccdNumber} keyboardType="number-pad" />
      <Button title="Chọn ảnh/PDF giấy tờ (tuỳ chọn)" variant="secondary" onPress={() => void pickKycFiles()} />
      {kycFiles.map((f, i) => <Text key={`${f.uri}-${i}`} style={styles.muted}>{f.name}</Text>)}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={t('onboardingScreen.gui_ho_so')} loading={create.isPending} onPress={() => void submit()} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontSize: font.title + 2, fontWeight: '700', color: colors.text },
  muted: { fontSize: font.body, color: colors.muted },
  row: { flexDirection: 'row', gap: spacing.sm },
  multiline: { minHeight: 100, textAlignVertical: 'top', paddingTop: spacing.sm },
  record: { gap: spacing.xs, paddingVertical: spacing.sm },
  error: { fontSize: font.body, color: colors.danger },
}));
