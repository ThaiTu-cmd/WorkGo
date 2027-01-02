import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { jobApi, type OrderSyncStatus, type ProposalDto } from '@/api/jobApi';
import type {RewardQuoteDto} from '@/api/types';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT , useT as useUiCopy } from '@/i18n';
import { formatDate, formatVnd } from '@/lib/format';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, font, fonts, makeStyles, radius, SkeletonList, spacing, useColors } from '@/ui';

export function ProposalReviewScreen({
  jobId: propJobId,
  onNavigateToOrder,
}: {
  jobId?: string;
  onNavigateToOrder?: (orderId: string) => void;
} = {}) {
  const { status, claims } = useAuth();
  if (status === 'loading') return null;
  if (status !== 'signedIn') return <LoginRequired edges={['top']} />;
  return <ProposalReviewContent key={claims?.userId ?? ''} jobId={propJobId} onNavigateToOrder={onNavigateToOrder} />;
}

function ProposalReviewContent({ jobId: propJobId, onNavigateToOrder }: { jobId?: string; onNavigateToOrder?: (orderId: string) => void }) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const t = useT();
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const activeJobId = propJobId || params.id || '';
  const [section, setSection] = React.useState<'proposals' | 'applications'>('proposals');

  // Concurrency Lock
  const [rewardQuotes,setRewardQuotes]=React.useState<Record<string,RewardQuoteDto>>({});
  const [processingId, setProcessingId] = React.useState<string | null>(null);

  // Sync state tracking per proposal: { status, orderId }
  const [syncStates, setSyncStates] = React.useState<Record<string, { status: OrderSyncStatus; orderId?: string }>>({});

  const proposalsQuery = useQuery({
    queryKey: qk.jobProposals(activeJobId),
    queryFn: async () => {
      const res = await jobApi.getJobProposals(activeJobId, { page: 0, size: 50 });
      return res.result?.data ?? [];
    },
    enabled: Boolean(activeJobId),
  });

  const applicationsQuery = useQuery({
    queryKey: ['jobApplications', activeJobId],
    queryFn: async () => {
      const res = await jobApi.getJobApplications(activeJobId, { page: 0, size: 50 });
      return res.result?.data ?? [];
    },
    enabled: Boolean(activeJobId),
  });

  const providerNameByProviderId = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const app of applicationsQuery.data ?? []) {
      const pid = app.provider?.providerId || app.providerId;
      if (pid && app.provider?.displayName) map.set(pid, app.provider.displayName);
    }
    return map;
  }, [applicationsQuery.data]);

  const proposals: ProposalDto[] = proposalsQuery.data ?? [];
  const hasAccepted = proposals.some((p) => p.status === 'ACCEPTED');
  const acceptedIds = proposals.filter(p => p.status === 'ACCEPTED').map(p => p.proposalId).join(',');
  React.useEffect(() => {
    let active = true;
    for (const id of acceptedIds.split(',').filter(Boolean)) {
      jobApi.orderSync(id).then(response => {
        if (!active) return;
        const value = response.result;
        setSyncStates(previous => ({ ...previous, [id]: { status: value.orderSyncStatus || value.status || 'PENDING', orderId: value.orderId } }));
      }).catch(() => { /* Status can be retried from the proposal card. */ });
    }
    return () => { active = false; };
  }, [acceptedIds]);

  const preview=useMutation({mutationFn:async(id:string)=>({id,quote:(await jobApi.getProposalRewardQuote(id)).result}),
    onSuccess:({id,quote})=>{if(!quote?.reference||!Number.isInteger(quote.points)){Alert.alert(uiCopy('ui.ce68991b785'),'Invalid reward quote');return;}setRewardQuotes(old=>({...old,[id]:quote}));},
    onError:(e:Error)=>Alert.alert(uiCopy('ui.ce68991b785'),e.message)});

  // Accept Mutation
  const acceptMutation = useMutation({
    mutationFn: async (proposalId: string) => {
      setProcessingId(proposalId);
      const res = await jobApi.acceptProposal(proposalId);
      return res.result;
    },
    onSuccess: (acceptance, proposalId) => {
      const initialStatus = acceptance.orderSyncStatus || acceptance.status || 'PENDING';
      setSyncStates((prev) => ({
        ...prev,
        [proposalId]: { status: initialStatus, orderId: acceptance.orderId },
      }));
      void queryClient.invalidateQueries({ queryKey: qk.jobProposals(activeJobId) });
      Alert.alert(uiCopy('ui.c310313b649'), uiCopy('ui.c8e75e50471'));

      // Check sync status
      pollSync(proposalId);
    },
    onError: (err: any) => {
      Alert.alert(uiCopy('ui.ce68991b785'), err?.code === 3020 ? t('jobs.acceptanceDisabled') : err?.message || uiCopy('ui.c50f38b65ef'));
    },
    onSettled: () => {
      setProcessingId(null);
    },
  });

  // Reject Mutation
  const rejectMutation = useMutation({
    mutationFn: async (proposalId: string) => {
      setProcessingId(proposalId);
      const res = await jobApi.rejectProposal(proposalId);
      return res.result;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.jobProposals(activeJobId) });
      Alert.alert(uiCopy('ui.c29bbbe234b'), uiCopy('ui.c88c3421a26'));
    },
    onError: (err: any) => {
      Alert.alert(uiCopy('ui.ce68991b785'), err?.message || uiCopy('ui.c4a1934c224'));
    },
    onSettled: () => {
      setProcessingId(null);
    },
  });

  // Retry Order Creation Mutation
  const retryOrderMutation = useMutation({
    mutationFn: async (proposalId: string) => {
      setProcessingId(proposalId);
      const res = await jobApi.retryOrder(proposalId);
      return res.result;
    },
    onSuccess: (acceptance, proposalId) => {
      const status = acceptance.orderSyncStatus || acceptance.status || 'PENDING';
      setSyncStates((prev) => ({
        ...prev,
        [proposalId]: { status, orderId: acceptance.orderId },
      }));
      pollSync(proposalId);
    },
    onError: (err: any) => {
      Alert.alert(uiCopy('ui.ce68991b785'), err?.message || uiCopy('ui.c1f02b93a3e'));
    },
    onSettled: () => {
      setProcessingId(null);
    },
  });

  const pollSync = async (proposalId: string, attempts = 0) => {
    try {
      const syncRes = await jobApi.orderSync(proposalId);
      const r = syncRes.result;
      const status = r.orderSyncStatus || r.status || 'PENDING';
      setSyncStates((prev) => ({
        ...prev,
        [proposalId]: { status, orderId: r.orderId },
      }));
      if (['PENDING', 'PROCESSING', 'RETRY'].includes(status) && attempts < 5) {
        setTimeout(() => {
          void pollSync(proposalId, attempts + 1);
        }, 2000);
      }
    } catch {
      // Non-blocking
    }
  };

  const handleOpenOrder = (orderId: string) => {
    if (onNavigateToOrder) {
      onNavigateToOrder(orderId);
    } else {
      router.push(`/orders/${orderId}` as any);
    }
  };

  if (!activeJobId) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <EmptyState title={uiCopy('ui.c07c69c1215')} hint={uiCopy('ui.c12a61d675d')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>{uiCopy('ui.cadef759dd6')}</Text>
        <Text style={styles.subTitle}>{uiCopy('ui.c5e191c2d70')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={t('jobLifecycle.proposals')} selected={section === 'proposals'} onPress={() => setSection('proposals')} />
          <Chip label={t('jobLifecycle.applications')} selected={section === 'applications'} onPress={() => setSection('applications')} />
        </View>
      </View>

      {section === 'applications' ? applicationsQuery.isPending ? <SkeletonList count={3} />
        : applicationsQuery.isError ? <ErrorState message={t('jobLifecycle.applicationsFailed')} onRetry={() => void applicationsQuery.refetch()} />
        : <ScrollView contentContainerStyle={styles.list}>
          {(applicationsQuery.data ?? []).length ? (applicationsQuery.data ?? []).map(application => <Card key={application.applicationId} style={styles.proposalCard}>
            <Text style={styles.providerName}>{application.provider?.displayName || application.providerId}</Text>
            <Text style={styles.messageText}>{application.message}</Text><Text style={styles.dateText}>{application.status}</Text>
          </Card>) : <EmptyState title={t('jobLifecycle.noApplications')} />}
        </ScrollView> : proposalsQuery.isPending ? (
        <View style={styles.content}>
          <SkeletonList count={3} />
        </View>
      ) : proposalsQuery.isError ? (
        <ErrorState
          message={uiCopy('ui.c72aab53987')}
          onRetry={() => void proposalsQuery.refetch()}
        />
      ) : proposals.length === 0 ? (
        <EmptyState
          title={uiCopy('ui.caae7a158f7')}
          hint={uiCopy('ui.c54d6f38e2c')}
          action={<Button title={uiCopy('ui.c46140fa817')} variant="secondary" onPress={() => void proposalsQuery.refetch()} />}
        />
      ) : (
        <FlatList
          data={proposals}
          keyExtractor={(item) => item.proposalId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={proposalsQuery.isRefetching}
              onRefresh={() => void proposalsQuery.refetch()}
            />
          }
          renderItem={({ item }) => {
            const sync = syncStates[item.proposalId];
            const isItemProcessing = processingId === item.proposalId;

            return (
              <Card style={styles.proposalCard}>
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.providerName}>
                      {(item.providerId && providerNameByProviderId.get(item.providerId)) || item.provider?.businessName || uiCopy('ui.c08000fab4d')}
                    </Text>
                    <Text style={styles.dateText}>{uiCopy('ui.c60359bfe92')}{" "}{formatDate(item.createdAt)}</Text>
                  </View>
                  <Badge
                    label={
                      item.status === 'ACCEPTED'
                        ? uiCopy('ui.c7846e1ac56')
                        : item.status === 'REJECTED'
                        ? uiCopy('ui.c29bbbe234b')
                        : uiCopy('ui.c1f3977950b')
                    }
                    tone={
                      item.status === 'ACCEPTED'
                        ? 'success'
                        : item.status === 'REJECTED'
                        ? 'danger'
                        : 'warning'
                    }
                  />
                </View>

                <View style={styles.bidRow}>
                  <Text style={styles.priceText}>{formatVnd(item.price)}</Text>
                  <Text style={styles.durationText}>{uiCopy('ui.c05a747bf92')}{" "}{item.estimatedDays} {" "}{uiCopy('ui.cd3c54f9122')}</Text>
                </View>

                <Text style={styles.messageText}>{item.message}</Text>

                {item.terms ? (
                  <View style={styles.termsBox}>
                    <Text style={styles.termsLabel}>{uiCopy('ui.c9596c0a356')}</Text>
                    <Text style={styles.termsText}>{item.terms}</Text>
                  </View>
                ) : null}

                {/* Order Outbox Sync State Banner */}
                {item.status === 'ACCEPTED' ? (
                  <View style={styles.syncBanner}>
                    {sync?.status === 'SUCCEEDED' ? (
                      <View style={styles.syncSuccessRow}>
                        <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                        <Text style={styles.syncSuccessText}>
                          {uiCopy('ui.cffb8b53feb')}{" "}{sync.orderId ? `(#${sync.orderId.slice(0, 8)})` : ''}
                        </Text>
                        {sync.orderId ? (
                          <Button
                            title={uiCopy('ui.ce1fb0c0552')}
                            variant="primary"
                            onPress={() => handleOpenOrder(sync.orderId!)}
                          />
                        ) : null}
                      </View>
                    ) : sync?.status === 'FAILED' ? (
                      <View style={styles.syncFailedRow}>
                        <Ionicons name="alert-circle" size={18} color={colors.danger} />
                        <Text style={styles.syncFailedText}>{uiCopy('ui.c1a28277241')}</Text>
                        <Button
                          title={uiCopy('ui.cc58d068c7e')}
                          loading={retryOrderMutation.isPending && isItemProcessing}
                          disabled={Boolean(processingId)}
                          onPress={() => retryOrderMutation.mutate(item.proposalId)}
                        />
                      </View>
                    ) : (
                      <View style={styles.syncPendingRow}>
                        <ActivityIndicator size="small" color={colors.primary} />
                        <Text style={styles.syncPendingText}>{uiCopy('ui.c3a3b6035bf')}</Text>
                      </View>
                    )}
                  </View>
                ) : null}

                {/* Action buttons (with Concurrency Lock) */}
                {item.status === 'PENDING' && !hasAccepted ? (
                  <View style={styles.actionsRow}>
                    <View style={{ flex: 1 }}>
                      {rewardQuotes[item.proposalId]&&<Text style={styles.quoteText}>{uiCopy('ui.c7ce5c0f3ef')}{" "}{rewardQuotes[item.proposalId].points} {" "}{uiCopy('ui.cc3fc305666')}{" "}{rewardQuotes[item.proposalId].remainingPairCap}{uiCopy('ui.c0c82c667fe')}{" "}{rewardQuotes[item.proposalId].remainingProviderCap}.</Text>}
                      <Button
                        title={rewardQuotes[item.proposalId]?uiCopy('ui.cf516c46885'):uiCopy('ui.c6143fea77c')}
                        variant="primary"
                        loading={acceptMutation.isPending && isItemProcessing}
                        disabled={Boolean(processingId)}
                        onPress={() => {const q=rewardQuotes[item.proposalId];if(!q||Date.parse(q.expiresAt)<=Date.now())preview.mutate(item.proposalId);else acceptMutation.mutate(item.proposalId);}}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={uiCopy('ui.cb61a0ebc42')}
                        variant="secondary"
                        loading={rejectMutation.isPending && isItemProcessing}
                        disabled={Boolean(processingId)}
                        onPress={() => rejectMutation.mutate(item.proposalId)}
                      />
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  subTitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  content: { padding: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.md },
  proposalCard: { gap: spacing.sm, borderRadius: radius.lg },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  providerName: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  dateText: { fontFamily: fonts.regular, fontSize: font.small, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  bidRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceText: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  durationText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  messageText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  termsBox: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: 2,
  },
  termsLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.text },
  termsText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  syncBanner: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    marginTop: spacing.xs,
  },
  syncSuccessRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  syncSuccessText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.success, flex: 1 },
  syncFailedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  syncFailedText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.danger, flex: 1 },
  syncPendingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  syncPendingText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.primaryDark },
  quoteText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
}));
