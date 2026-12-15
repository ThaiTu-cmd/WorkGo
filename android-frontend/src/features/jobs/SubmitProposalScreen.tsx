import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { jobApi, type ProposalSubmitRequest } from '@/api/jobApi';
import { paymentApi } from '@/api/paymentApi';
import { providerApi } from '@/api/providerApi';
import { trustApi } from '@/api/trustApi';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { formatVnd } from '@/lib/format';
import { useT , useT as useUiCopy } from '@/i18n';
import { Button, Card, font, makeStyles, radius, spacing, TextField, useColors } from '@/ui';

export function SubmitProposalScreen({
  jobId: propJobId,
  onSuccess,
}: {
  jobId?: string;
  onSuccess?: () => void;
} = {}) {
  const { status, claims } = useAuth();
  if (status === 'loading') return null;
  if (status !== 'signedIn') return <LoginRequired edges={['top']} />;
  return <SubmitProposalContent key={claims?.userId ?? ''} jobId={propJobId} onSuccess={onSuccess} />;
}

function SubmitProposalContent({ jobId: propJobId, onSuccess }: { jobId?: string; onSuccess?: () => void }) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const t = useT();
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const activeJobId = propJobId || params.id || '';
  const jobQuery = useQuery({ queryKey: qk.job(activeJobId), enabled: !!activeJobId,
    queryFn: async () => (await jobApi.getJob(activeJobId)).result });

  const [bidRaw, setBidRaw] = React.useState('');
  const [durationRaw, setDurationRaw] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [terms, setTerms] = React.useState('');
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(timer); }, []);

  // 1. Check Wallet Debt Guard
  const walletQuery = useQuery({
    queryKey: qk.wallet(),
    queryFn: async () => {
      const res = await paymentApi.getWallet();
      return res.result;
    },
  });

  const wallet = walletQuery.data;
  const isWalletBlocked = wallet?.mayStartNewWork === false || Number(wallet?.outstandingFee ?? 0) > 0 || Number(wallet?.balance ?? 0) < 0;
  const debtAmount = wallet?.outstandingFee ?? 0;

  // 2. Check Provider Profile & Sanction Guard
  const profileQuery = useQuery({
    queryKey: qk.providerMe(),
    queryFn: async () => {
      const res = await providerApi.getMyProfile();
      return res.result;
    },
  });

  const profile = profileQuery.data;
  const sanctionsQuery = useQuery({
    queryKey: ['providerSanctions', profile?.providerProfileId],
    enabled: Boolean(profile?.providerProfileId),
    queryFn: async () => (await trustApi.getProviderSanctions(profile!.providerProfileId)).result,
  });
  const activeSanction = sanctionsQuery.data?.find((row) => !row.revokedAt && Date.parse(row.effectiveAt) <= now && (!row.expiresAt || Date.parse(row.expiresAt) > now));
  const acceptingOrders = profile ? (profile.acceptingOrders ?? profile.isAcceptingOrders) : undefined;
  const sanctionBlockReason = activeSanction
    ? activeSanction.reason
    : !profile
    ? null
    : (profile.isFinanciallyRestricted ?? profile.financiallyRestricted) === true
      ? t('jobs.financiallyRestricted')
    : profile.verificationStatus === 'SUSPENDED'
      ? uiCopy('ui.c952ec1e5f6')
      : profile.verificationStatus === 'REJECTED'
        ? uiCopy('ui.cbcca6fc83d')
        : profile.verificationStatus === 'PENDING'
          ? uiCopy('ui.c7b62583a15')
          : acceptingOrders === false
            ? uiCopy('ui.c85d244cbdb')
            : null;
  const isSanctionBlocked = Boolean(sanctionBlockReason);

  // Submit Mutation
  const submitMutation = useMutation({
    mutationFn: async () => {
      const price = Number(bidRaw.replace(/[^\d]/g, ''));
      const estimatedDays = Number(durationRaw);
      const cleanMsg = message.trim();
      const cleanTerms = terms.trim();

      // Step 1: Apply to job
      let applicationId: string | null = null;
      try {
        const appRes = await jobApi.applyJob(activeJobId, { message: cleanMsg });
        applicationId = appRes.result?.applicationId ?? null;
      } catch (err: any) {
        // If already applied (409), look up existing application
        try {
          const myApps = await jobApi.getMyApplications({ page: 0, size: 50 });
          const existingApp = (myApps.result?.data ?? []).find(
            (a) => a.jobId === activeJobId
          );
          if (existingApp?.applicationId) {
            applicationId = existingApp.applicationId;
          } else {
            throw err;
          }
        } catch {
          throw err;
        }
      }

      if (!applicationId) {
        throw new Error(uiCopy('ui.c60a9a18121'));
      }

      // Step 2: Submit proposal
      const proposalPayload: ProposalSubmitRequest = {
        price,
        estimatedDays,
        message: cleanMsg,
        terms: cleanTerms || undefined,
      };

      const res = await jobApi.submitProposal(applicationId, proposalPayload);
      return res.result;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.jobProposals(activeJobId) });
      void queryClient.invalidateQueries({ queryKey: qk.myApplications() });
      Alert.alert(uiCopy('ui.c310313b649'), uiCopy('ui.c9ba0156a1a'));
      if (onSuccess) {
        onSuccess();
      } else {
        router.back();
      }
    },
    onError: (err: any) => {
      Alert.alert(uiCopy('ui.cc64bae6539'), err?.message || uiCopy('ui.cf1ef0460e8'));
    },
  });

  // Validations
  const bidNum = Number(bidRaw.replace(/[^\d]/g, ''));
  const durationNum = Number(durationRaw);
  const isBidValid = Number.isFinite(bidNum) && bidNum >= 50_000 && bidNum <= 100_000_000;
  const isDurationValid = Number.isInteger(durationNum) && durationNum >= 1;
  const isMessageValid = message.trim().length >= 20;

  const isFormValid =
    isBidValid &&
    isDurationValid &&
    isMessageValid &&
    !isWalletBlocked &&
    !isSanctionBlocked &&
    walletQuery.isSuccess && profileQuery.isSuccess && sanctionsQuery.isSuccess;

  const handleSubmit = () => {
    if (isWalletBlocked) {
      Alert.alert(uiCopy('ui.cd9cbe4120c'), uiCopy('ui.c769f370bcf', { p0: (formatVnd(debtAmount)) }));
      return;
    }
    if (isSanctionBlocked) {
      Alert.alert(uiCopy('ui.c7c9ebbddfb'), sanctionBlockReason ?? uiCopy('ui.cb80242ace6'));
      return;
    }
    if (!isFormValid) {
      Alert.alert(uiCopy('ui.c6a8b63deba'), uiCopy('ui.cb683c4b30a'));
      return;
    }
    submitMutation.mutate();
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.headerTitle}>{uiCopy('ui.cb3cef7c282')}</Text>
          <Text style={styles.headerSub}>{uiCopy('ui.cb6fbf8532f')}</Text>
          {jobQuery.data?.clientId ? <Button title={t('clientProfile.view')} variant="secondary"
            onPress={() => router.push({ pathname: '/users/[id]', params: { id: jobQuery.data.clientId } })} /> : null}

          {/* Guard 1: Negative Wallet Balance Banner */}
          {isWalletBlocked ? (
            <Card style={styles.debtBanner}>
              <View style={styles.bannerHeader}>
                <Ionicons name="warning-outline" size={20} color={colors.danger} />
                <Text style={styles.debtTitle}>{uiCopy('ui.c7629064aa5')}{formatVnd(debtAmount)})</Text>
              </View>
              <Text style={styles.bannerDesc}>
                {uiCopy('ui.c4f65a293af')}</Text>
            </Card>
          ) : null}

          {/* Guard 2: Sanction Banner */}
          {isSanctionBlocked ? (
            <Card style={styles.sanctionBanner}>
              <View style={styles.bannerHeader}>
                <Ionicons name="shield-outline" size={20} color={colors.danger} />
                <Text style={styles.sanctionTitle}>{uiCopy('ui.c62e5e00dc4')}</Text>
              </View>
              <Text style={styles.bannerDesc}>
                {sanctionBlockReason}
              </Text>
            </Card>
          ) : null}
          {(walletQuery.isError || profileQuery.isError || sanctionsQuery.isError) ? <Text style={styles.bannerDesc}>{t('jobs.proposalEligibilityUnavailable')}</Text> : null}

          <TextField
            label={uiCopy('ui.c1e5570ca69')}
            placeholder={uiCopy('ui.ce4afedcfa1')}
            keyboardType="numeric"
            value={bidRaw}
            onChangeText={setBidRaw}
          />

          <TextField
            label={uiCopy('ui.c4dc0b32992')}
            placeholder={uiCopy('ui.c9c9ed20d90')}
            keyboardType="numeric"
            value={durationRaw}
            onChangeText={setDurationRaw}
          />

          <TextField
            label={uiCopy('ui.ccfa5dbbd54')}
            placeholder={uiCopy('ui.c58b7572672')}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
          />

          <TextField
            label={uiCopy('ui.cef2f3049f2')}
            placeholder={uiCopy('ui.c1e8f7206d8')}
            value={terms}
            onChangeText={setTerms}
            multiline
            numberOfLines={2}
          />

          <Button
            title={uiCopy('ui.ccd31e42643')}
            loading={submitMutation.isPending}
            disabled={!isFormValid || submitMutation.isPending}
            onPress={handleSubmit}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, gap: spacing.md },
  headerTitle: { fontSize: font.title, fontWeight: '700', color: colors.text },
  headerSub: { fontSize: font.small, color: colors.muted, marginTop: -spacing.xs },
  debtBanner: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sanctionBanner: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  bannerHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  debtTitle: { fontSize: font.body, fontWeight: '700', color: colors.danger },
  sanctionTitle: { fontSize: font.body, fontWeight: '700', color: colors.danger },
  bannerDesc: { fontSize: font.small, color: colors.text, lineHeight: 18 },
}));
