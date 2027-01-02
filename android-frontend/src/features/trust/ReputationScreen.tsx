import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { providerApi } from '@/api/providerApi';
import { qk } from '@/api/queryKeys';
import { trustApi } from '@/api/trustApi';
import type { AppealReq, ReputationLedgerEntry } from '@/api/types';
import { Badge, Button, Card, font, fonts, makeStyles, Screen, spacing, TextField, useColors } from '@/ui';
import { useT , useT as useUiCopy } from '@/i18n';
import { PrivateAttachments } from './PrivateAttachments';

type Props = {
  providerId?: string;
  onBack?: () => void;
};

export function ReputationScreen({ providerId: requestedProviderId, onBack }: Props) {
  const uiCopy = useUiCopy();

  const t = useT();
  const queryClient = useQueryClient();
  const {claims,status}=useAuth();
  const profile=useQuery({queryKey:['ownProvider',claims?.userId],enabled:status==='signedIn',queryFn:async()=>(await providerApi.getMyProfile()).result});
  const providerId=requestedProviderId??profile.data?.providerProfileId??'';
  const styles = useStyles();
  const colors = useColors();

  const [showAppeal, setShowAppeal] = React.useState(false);
  const [appealRefId, setAppealRefId] = React.useState('');
  const [appealReason, setAppealReason] = React.useState('');
  const [appealExplanation, setAppealExplanation] = React.useState('');
  const [appealError, setAppealError] = React.useState<string | null>(null);
  const [appealSuccess, setAppealSuccess] = React.useState(false);

  const repQuery = useQuery({
    queryKey: qk.reputation(providerId),
    enabled:Boolean(providerId),
    queryFn: async () => (await trustApi.getProviderReputation(providerId)).result,
  });

  const appealMutation = useMutation({
    mutationFn: async () => {
      const body: AppealReq = {
        sanctionId: appealRefId.trim() || undefined,
        reason: appealReason.trim(),
        explanation: appealExplanation.trim(),
      };
      return (await trustApi.submitAppeal(body)).result;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mySanctionAppeals', claims?.userId] });
      setAppealSuccess(true);
      setShowAppeal(false);
      setAppealRefId('');
      setAppealReason('');
      setAppealExplanation('');
      setAppealError(null);
    },
    onError: (err: Error) => {
      setAppealError(err.message || uiCopy('ui.cff072745a8'));
    },
  });

  const handleAppealSubmit = () => {
    if (!appealRefId || appealMutation.isPending) return;
    if (appealReason.trim().length < 20) {
      setAppealError(uiCopy('ui.c23a55a8eb7'));
      return;
    }
    setAppealError(null);
    appealMutation.mutate();
  };

  const ledgerQuery=useQuery({queryKey:['reputationLedger',claims?.userId],enabled:status==='signedIn'&&Boolean(profile.data?.providerProfileId)&&providerId===profile.data?.providerProfileId,queryFn:async()=>(await trustApi.getReputationLedger()).result});
  const isOwner = status === 'signedIn' && Boolean(providerId) && providerId === profile.data?.providerProfileId;
  const appeals = useQuery({ queryKey: ['mySanctionAppeals', claims?.userId], enabled: isOwner,
    queryFn: async () => (await trustApi.getMyAppeals()).result });
  const scoreReviews = useQuery({queryKey:['providerScoreReviews',claims?.userId,providerId],enabled:isOwner,queryFn:async()=>(await trustApi.getProviderScoreReviews(providerId)).result});
  const sanctionQuery = useQuery({queryKey:['providerSanctions',claims?.userId,providerId],enabled:isOwner,queryFn:async()=>(await trustApi.getProviderSanctions(providerId)).result});
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const activeSanctions = (sanctionQuery.data ?? []).filter(row => !row.revokedAt && Date.parse(row.effectiveAt) <= now && (!row.expiresAt || Date.parse(row.expiresAt) > now));
  const score = repQuery.data?.score ?? null;
  const ledger:ReputationLedgerEntry[]=(ledgerQuery.data?.content??[]).map(e=>({id:e.id,timestamp:e.createdAt,event:e.kind,source:e.kind,delta:e.appliedDelta,balance:e.afterScore,referenceId:e.orderId,note:e.reason}));

  const getTier = (s: number) => {
    if (s >= 80) return { label: uiCopy('ui.c97f07ce4b4'), tone: 'success' as const, max: uiCopy('ui.cb5e4641ad4') };
    if (s >= 60) return { label: uiCopy('ui.c48d71a1a3e'), tone: 'info' as const, max: uiCopy('ui.c622875a9cf') };
    if (s >= 40) return { label: uiCopy('ui.cc826a4d47c'), tone: 'warning' as const, max: uiCopy('ui.cda51771bb3') };
    if (s >= 20) return { label: uiCopy('ui.cff4f7b30fc'), tone: 'danger' as const, max: uiCopy('ui.c094fbd5695') };
    return { label: s < 5 ? uiCopy('ui.c4e840d1e5a') : uiCopy('ui.c4a2d6d2df6'), tone: 'danger' as const, max: uiCopy('ui.c48958e4929') };
  };

  const tier = score===null?{label:uiCopy('ui.c9fba1e5033'),tone:'neutral' as const,max:uiCopy('ui.ca2999de40a')}:getTier(score);

  return (
    <Screen refreshing={repQuery.isRefetching || scoreReviews.isRefetching || sanctionQuery.isRefetching} onRefresh={() => {
      void repQuery.refetch();
      if (isOwner) { void ledgerQuery.refetch(); void scoreReviews.refetch(); void sanctionQuery.refetch(); }
    }}>
      {onBack ? (
        <Button title={uiCopy('ui.cb742a87b01')} variant="secondary" onPress={onBack} />
      ) : null}

      {(repQuery.error||profile.error||ledgerQuery.error)&&<Text accessibilityRole="alert" style={styles.errorText}>{(repQuery.error??profile.error??ledgerQuery.error)?.message}</Text>}
      {/* Score Overview Card */}
      <Card style={styles.scoreCard}>
        <Text style={styles.title}>{uiCopy('ui.c78e9245ee5')}</Text>
        <Text style={styles.subtitle}>
          {uiCopy('ui.ce5ed4741c3')}</Text>

        <View style={styles.scoreRow}>
          <View style={styles.scoreCircle}>
            <Text style={styles.scoreNumber}>{score ?? "?"}</Text>
            <Text style={styles.scoreMax}>/ 100</Text>
          </View>

          <View style={styles.tierInfo}>
            <Badge label={tier.label} tone={tier.tone} />
            <Text style={styles.tierLimit}>{uiCopy('ui.c15cf518bce')}{" "}{tier.max}{uiCopy('ui.cc0296fbe0e')}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{uiCopy('ui.c56f8c92999')}</Text>
        <View style={styles.rulesGrid}>
          <Text style={styles.ruleItem}>{uiCopy('ui.c42029460be')}{" "}<Text style={styles.rulePos}>{uiCopy('ui.cc15eeecc12')}</Text></Text>
          <Text style={styles.ruleItem}>{uiCopy('ui.c5ddc48e7c5')}{" "}<Text style={styles.rulePos}>{uiCopy('ui.caead33851d')}</Text></Text>
          <Text style={styles.ruleItem}>{uiCopy('ui.c95e66171e8')}{" "}<Text style={styles.ruleNeg}>{uiCopy('ui.cdd2a106a8a')}</Text></Text>
          <Text style={styles.ruleItem}>{uiCopy('ui.c4ba102b2b6')}{" "}<Text style={styles.ruleNeg}>{uiCopy('ui.c608448c9d0')}</Text></Text>
          <Text style={styles.ruleItem}>{uiCopy('ui.c67824d8aca')}{" "}<Text style={styles.ruleNeg}>{uiCopy('ui.c9bafa1bc90')}</Text></Text>
        </View>
      </Card>

      {/* History Ledger Card */}
      <Card style={styles.ledgerCard}>
        <Text style={styles.cardTitle}>{uiCopy('ui.c1efc538756')}</Text>
        <Text style={styles.muted}>
          {uiCopy('ui.c5bd5adcca1')}</Text>

        <View style={styles.ledgerList}>
          {ledger.map((item) => (
            <View key={item.id} style={styles.ledgerItem}>
              <View style={styles.row}>
                <Text style={styles.ledgerEvent}>{item.event}</Text>
                <Text style={item.delta >= 0 ? styles.deltaPos : styles.deltaNeg}>
                  {item.delta >= 0 ? `+${item.delta}` : item.delta}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.metaText}>{uiCopy('ui.c17cee6e37a')}{" "}{item.referenceId} • {item.timestamp}</Text>
                <Text style={styles.metaText}>{uiCopy('ui.cedaa3675e0')}{" "}{item.balance}/100</Text>
              </View>

              {item.note ? <Text style={styles.noteText}>{item.note}</Text> : null}
            </View>
          ))}
        </View>
      </Card>

      {isOwner && <Card style={styles.ledgerCard}>
        <Text style={styles.cardTitle}>{uiCopy('ui.c5ed9c712e2')}</Text>
        {scoreReviews.isPending ? <Text style={styles.muted}>{uiCopy('ui.ced9a09cf4d')}</Text> : scoreReviews.error ? <Text accessibilityRole="alert" style={styles.errorText}>{scoreReviews.error.message}</Text> : <>
          {!scoreReviews.data?.length && <Text style={styles.muted}>{uiCopy('ui.c2d15904799')}</Text>}
          {scoreReviews.data?.map(row => <View key={row.reviewId} style={styles.ledgerItem}>
            <Text style={styles.ledgerEvent}>{row.outcome === 'BAN_PROVIDER' ? uiCopy('ui.ce2e5d491ed') : row.outcome === 'RECOVERY_APPROVED' ? uiCopy('ui.scoreRecoveryApproved') : row.outcome === 'RECOVERY_REJECTED' ? uiCopy('ui.scoreRecoveryRejected') : uiCopy('ui.c391476939f')}</Text>
            <Text style={styles.metaText}>{uiCopy('ui.c19a81d3f2a')}{" "}{row.score} {" "}{uiCopy('ui.c9a0c5e4e53')}{" "}{row.sourceVersion} · {row.reviewedAt}</Text>
            <Text style={styles.bodyText}>{row.reason} {" "}{uiCopy('ui.cf1296a6eb9')}{" "}{row.reference}</Text>
            {row.sanctionId && <Text style={styles.metaText}>{uiCopy('ui.c6650823176')}{" "}{row.sanctionId}</Text>}
          </View>)}
          <Text style={styles.muted}>{uiCopy('ui.cdb2827e823')}</Text>
        </>}
      </Card>}

      {isOwner && <Card style={styles.sanctionCard}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>{uiCopy('ui.cacba141942')}</Text>
          <Badge label={sanctionQuery.isPending || sanctionQuery.error ? uiCopy('ui.c7234bfeeb1') : activeSanctions.length ? uiCopy('ui.cbd525632f3') : uiCopy('ui.c3bfaff334b')} tone={sanctionQuery.isPending || sanctionQuery.error ? 'neutral' : activeSanctions.length ? 'danger' : 'success'} />
        </View>
        {sanctionQuery.error && <Text accessibilityRole="alert" style={styles.errorText}>{sanctionQuery.error.message}</Text>}
        <Text style={styles.sectionTitle}>{t('reputation.my_appeals')}</Text>
        {appeals.isError ? <Button title={t('reputation.reload_appeals')} onPress={() => void appeals.refetch()} /> : null}
        {appeals.data?.map((appeal) => <View key={appeal.id} style={styles.ledgerItem}>
          <Text style={styles.metaText}>{appeal.sanctionId} · {appeal.status}</Text>
          {appeal.decisionReason ? <Text style={styles.bodyText}>{appeal.decisionReason}</Text> : null}
        </View>)}
        {sanctionQuery.data?.map(row => <View key={row.id} style={styles.ledgerItem}>
          <Text style={styles.ledgerEvent}>{row.scope} · {row.reason}</Text><Text style={styles.metaText}>{uiCopy('ui.c275a15b381')}{" "}{row.reference} {" "}{uiCopy('ui.c90e615cd60')}{" "}{row.effectiveAt}</Text>
          <Text style={styles.metaText}>{row.revokedAt ? uiCopy('ui.c7ace163b1b', { p0: (row.revokedAt) }) : row.expiresAt ? uiCopy('ui.c382554360b', { p0: (row.expiresAt) }) : uiCopy('ui.c8c4cabe2de')}</Text>
          {!row.revokedAt && now >= Date.parse(row.effectiveAt) && now <= Date.parse(row.effectiveAt) + 7 * 86400000 && <Button title={uiCopy('ui.cd7262c4560')} variant="secondary" size="sm" onPress={() => { setAppealRefId(row.id); setShowAppeal(true); setAppealError(null); setAppealSuccess(false); }} />}
        </View>)}

        {appealSuccess ? (
          <Text style={[styles.bodyText, { color: colors.success, fontFamily: fonts.bold }]}>
            {uiCopy('ui.cf7855928f6')}</Text>
        ) : null}


        {showAppeal ? (
          <View style={styles.appealForm}>
            <Text style={styles.sectionTitle}>{uiCopy('ui.c6f07a3f6f5')}</Text>

            <Text style={styles.metaText}>{uiCopy('ui.c6650823176')}{" "}{appealRefId}</Text>
            {/^[0-9a-f-]{36}$/i.test(appealRefId) ? <PrivateAttachments kind="sanction" id={appealRefId} /> : null}

            <TextField
              label={uiCopy('ui.c9ee6f0c955')}
              placeholder={uiCopy('ui.c6f83fd096c')}
              value={appealReason}
              onChangeText={setAppealReason}
            />

            <TextField
              label={uiCopy('ui.c8b4ddbf7c1')}
              placeholder={uiCopy('ui.cf8163d53ff')}
              value={appealExplanation}
              onChangeText={setAppealExplanation}
              multiline
              numberOfLines={3}
            />


            {appealError ? <Text style={styles.errorText}>{appealError}</Text> : null}

            <View style={styles.row}>
              <Button
                title={uiCopy('ui.ca17657ff9d')}
                loading={appealMutation.isPending}
                onPress={handleAppealSubmit}
              />
              <Button
                title={uiCopy('ui.c74fcd3522b')}
                variant="secondary"
                onPress={() => setShowAppeal(false)}
              />
            </View>
          </View>
        ) : null}
      </Card>}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scoreCard: { gap: spacing.md },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.sm },
  scoreCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 4,
    borderColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: { fontFamily: fonts.extrabold, fontSize: 32, color: colors.text, lineHeight: 38, fontVariant: ['tabular-nums'] },
  scoreMax: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
  tierInfo: { gap: spacing.xs, flex: 1 },
  tierLimit: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] },
  sectionTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text, marginTop: spacing.xs },
  rulesGrid: { gap: 4, paddingLeft: spacing.xs },
  ruleItem: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  rulePos: { fontFamily: fonts.bold, color: colors.success, fontVariant: ['tabular-nums'] },
  ruleNeg: { fontFamily: fonts.bold, color: colors.danger, fontVariant: ['tabular-nums'] },
  ledgerCard: { gap: spacing.sm },
  cardTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  ledgerList: { gap: spacing.sm, marginTop: spacing.xs },
  ledgerItem: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.borderSubtle, gap: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  ledgerEvent: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.text, flex: 1 },
  deltaPos: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.success, fontVariant: ['tabular-nums'] },
  deltaNeg: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.danger, fontVariant: ['tabular-nums'] },
  metaText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  noteText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontStyle: 'italic' },
  sanctionCard: { gap: spacing.md },
  bodyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  appealForm: { gap: spacing.sm, marginTop: spacing.xs },
  errorText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
}));
