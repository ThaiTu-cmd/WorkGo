import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { joinFullName, splitFullName } from '@/api/adapters';
import { authApi } from '@/api/authApi';
import { providerApi } from '@/api/providerApi';
import { qk } from '@/api/queryKeys';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/vi';
import { Badge, Button, Card, fonts, makeStyles, spacing, TextField, useColors } from '@/ui';

import { validatePostingProfile, type PostingFieldErrors } from './postingEligibility';
import type { PostingEligibilityState } from './usePostingEligibility';

const REASON_KEYS: Record<string, MessageKey> = {
  ACCOUNT_INACTIVE: 'posting.ACCOUNT_INACTIVE',
  SANCTION_ACTIVE: 'posting.SANCTION_ACTIVE',
  REPUTATION_PENDING: 'posting.REPUTATION_PENDING',
  LOW_REPUTATION: 'posting.LOW_REPUTATION',
  NOT_ACCEPTING_ORDERS: 'posting.NOT_ACCEPTING_ORDERS',
  PROVIDER_NOT_VERIFIED: 'posting.PROVIDER_NOT_VERIFIED',
  PROFILE_INCOMPLETE: 'posting.PROFILE_INCOMPLETE',
  FINANCIAL_RESTRICTION: 'posting.FINANCIAL_RESTRICTION',
};

export function PostingRequirementsCard({
  posting,
  asProvider = false,
}: {
  posting: PostingEligibilityState;
  asProvider?: boolean;
}) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();

  const data = posting.data;
  const [fullNameDraft, setFullNameDraft] = React.useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const [error, setError] = React.useState('');
  const [fields, setFields] = React.useState<PostingFieldErrors>({});

  const fullName = fullNameDraft ?? (data ? joinFullName(data) : '');
  const phone = phoneDraft ?? (data?.phone ?? '');

  const title = asProvider ? t('posting.serviceTitle') : t('posting.title');

  const retryEligibility = async () => {
    setRetrying(true);
    setError('');
    try {
      await posting.reload();
    } catch {
      // usePostingEligibility reflects error state
    } finally {
      setRetrying(false);
    }
  };

  const saveProfile = async () => {
    const cleanName = fullName.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const cleanPhone = phone.trim();
    const nextErrors = validatePostingProfile(cleanName, cleanPhone);
    setFields(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    setError('');
    try {
      await authApi.updateMyInfo({ ...splitFullName(cleanName), phone: cleanPhone });
      void queryClient.invalidateQueries({ queryKey: qk.me() });
      const fresh = await posting.reload();
      if (fresh && !fresh.personal.profileComplete) setError(t('posting.incomplete'));
    } catch {
      setError(t('posting.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const enableOrders = async () => {
    setSaving(true);
    setError('');
    try {
      await providerApi.updateMyProfile({ isAcceptingOrders: true });
      void queryClient.invalidateQueries({ queryKey: qk.providerMe() });
      await posting.reload();
    } catch {
      setError(t('posting.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const reasons = (data?.provider?.reasons ?? []).filter(
    (reason) => reason !== 'PROFILE_INCOMPLETE' || data?.personal.profileComplete
  );

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons
            name={posting.canCreate ? 'shield-checkmark-outline' : 'alert-circle-outline'}
            size={18}
            color={posting.canCreate ? colors.success : colors.warning}
          />
          <Text style={styles.title}>{title}</Text>
        </View>
        {posting.status === 'ready' ? (
          <Badge
            label={posting.canCreate ? t('posting.ready') : t('posting.restricted')}
            tone={posting.canCreate ? 'success' : 'warning'}
            dot
          />
        ) : null}
      </View>

      {posting.status === 'loading' || retrying ? (
        <Text style={styles.muted}>{t('posting.loading')}</Text>
      ) : null}

      {posting.status === 'login' ? (
        <Text style={styles.muted}>{t('posting.login')}</Text>
      ) : null}

      {posting.status === 'error' ? (
        <View style={styles.stack}>
          {!retrying ? <Text accessibilityRole="alert" style={styles.errorText}>{t('posting.unavailable')}</Text> : null}
          <Button title={t('posting.retry')} variant="secondary" size="sm" disabled={saving || retrying} onPress={() => void retryEligibility()} />
        </View>
      ) : null}

      {posting.status === 'ready' && data ? (
        <View style={styles.stack}>
          {data.personal.profileComplete ? (
            <Text style={styles.readyText}>{t('posting.ready')}</Text>
          ) : (
            <View style={styles.stack}>
              <Text style={styles.body}>{t('posting.incomplete')}</Text>
              <TextField
                label={t('posting.fullName')}
                value={fullName}
                onChangeText={(value) => {
                  setFullNameDraft(value);
                  if (fields.fullName) setFields((prev) => ({ ...prev, fullName: undefined }));
                }}
                editable={!saving}
                autoComplete="name"
                error={fields.fullName ? t(`posting.${fields.fullName}`) : undefined}
              />
              <TextField
                label={t('posting.phone')}
                value={phone}
                onChangeText={(value) => {
                  setPhoneDraft(value);
                  if (fields.phone) setFields((prev) => ({ ...prev, phone: undefined }));
                }}
                editable={!saving}
                keyboardType="phone-pad"
                autoComplete="tel"
                error={fields.phone ? t(`posting.${fields.phone}`) : undefined}
              />
              <Button
                title={saving ? t('posting.saving') : t('posting.save')}
                loading={saving}
                onPress={() => void saveProfile()}
              />
            </View>
          )}

          {asProvider && !data.provider ? (
            <View style={styles.stack}>
              <Text style={styles.body}>{t('posting.providerRequired')}</Text>
              <Button
                title={t('posting.openProvider')}
                variant="secondary"
                size="sm"
                onPress={() => router.push('/provider/onboarding')}
              />
            </View>
          ) : null}

          {asProvider && data.provider ? (
            <View style={styles.stack}>
              {reasons.map((reason) => (
                <Text key={reason} style={styles.reasonText}>
                  {t(REASON_KEYS[reason] ?? 'posting.restricted')}
                </Text>
              ))}
              {data.financiallyRestricted ? (
                <Text style={styles.errorText}>{t('posting.FINANCIAL_RESTRICTION')}</Text>
              ) : null}
              <View style={styles.actions}>
                {data.personal.profileComplete && data.provider.reasons?.includes('NOT_ACCEPTING_ORDERS') ? (
                  <Button
                    title={saving ? t('posting.saving') : t('posting.enableOrders')}
                    size="sm"
                    loading={saving}
                    disabled={retrying}
                    onPress={() => void enableOrders()}
                  />
                ) : null}
                {data.personal.profileComplete && !posting.canPublish ? (
                  <Button
                    title={t('posting.retry')}
                    variant="secondary"
                    size="sm"
                    disabled={saving || retrying}
                    onPress={() => void retryEligibility()}
                  />
                ) : null}
                {!posting.canPublish ? (
                  <Button
                    title={t('posting.openProvider')}
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push('/provider/edit-profile')}
                  />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: spacing.sm },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  title: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.text, flexShrink: 1 },
  stack: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  readyText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.success },
  reasonText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.warning },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  errorText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
