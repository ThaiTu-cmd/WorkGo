import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import { qk } from '@/api/queryKeys';
import { trustApi, type PrivateEvidence } from '@/api/trustApi';
import type { DisputeDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage } from '@/api/errors';
import { useT , useT as useUiCopy } from '@/i18n';
import { saveSignedFile } from '@/lib/signedFile';
import { Badge, Button, Card, ErrorState, font, fonts, makeStyles, radius, Screen, spacing, useColors } from '@/ui';

const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
const MAX_EVIDENCE_FILES = 10;
const EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

type PickedEvidence = { uri: string; name: string; type: string };

type Props = {
  disputeId: string;
  initialDispute?: DisputeDto;
  onBack?: () => void;
};

export function DisputeDetailScreen({ disputeId, initialDispute, onBack }: Props) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const colors = useColors();
  const queryClient = useQueryClient();
  const t = useT();
  const { token } = useAuth();
  const tokenRef = React.useRef(token);
  const downloadController = React.useRef<AbortController | null>(null);
  React.useEffect(() => {
    tokenRef.current = token;
    return () => { tokenRef.current = null; downloadController.current?.abort(); };
  }, [token]);
  const [downloading, setDownloading] = React.useState<string | null>(null);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const [savedFile, setSavedFile] = React.useState<string | null>(null);

  const [evidenceFiles, setEvidenceFiles] = React.useState<PickedEvidence[]>([]);
  const progressQuery=useQuery({queryKey:['decisionProgress',disputeId],queryFn:async()=>(await trustApi.getDecisionProgress(disputeId)).result,retry:false});
  const evidenceQuery = useQuery({ queryKey: ['privateEvidence', disputeId], queryFn: async () => (await trustApi.getEvidence(disputeId)).result });
  const [showSupplementForm, setShowSupplementForm] = React.useState(false);
  const [supplementError, setSupplementError] = React.useState<string | null>(null);

  const disputeQuery = useQuery({
    queryKey: qk.dispute(disputeId),
    initialData: initialDispute ? { result: initialDispute } : undefined,
    queryFn: async () => (await trustApi.getDispute(disputeId)) ?? null,
  });

  const dispute = disputeQuery.data?.result ?? initialDispute;

  const cancelMutation = useMutation({
    mutationFn: () => trustApi.cancelDispute(disputeId, { reason: uiCopy('ui.c1830520d6c') }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.dispute(disputeId) });
      void queryClient.invalidateQueries({ queryKey: ['disputes'] });
    },
  });

  const supplementMutation = useMutation({
    mutationFn: async (batch: PickedEvidence[]) => {
      if (!batch.length) throw new Error('Select an evidence file');
      let uploaded = 0;
      const failed: PickedEvidence[] = [];
      let lastError: unknown = null;
      for (const file of batch) {
        try {
          await trustApi.supplementEvidence(disputeId, file);
          uploaded++;
        } catch (err) {
          failed.push(file);
          lastError = err;
        }
      }
      return { total: batch.length, uploaded, failed, lastError };
    },
    onSuccess: ({ total, uploaded, failed, lastError }) => {
      if (uploaded > 0) {
        void queryClient.invalidateQueries({ queryKey: qk.dispute(disputeId) });
        void queryClient.invalidateQueries({ queryKey: ['privateEvidence', disputeId] });
      }
      if (failed.length === 0) {
        setShowSupplementForm(false);
        setEvidenceFiles([]);
        setSupplementError(null);
      } else if (uploaded > 0) {
        setEvidenceFiles(failed);
        setSupplementError(t('dispute.evidence_partial', { p0: uploaded, p1: total }));
      } else {
        setSupplementError((lastError as Error)?.message || uiCopy('ui.c0c27538fa2'));
      }
    },
    onError: (err: Error) => {
      setSupplementError(err.message || uiCopy('ui.c0c27538fa2'));
    },
  });

  const handleSupplementSubmit = () => {
    if (!evidenceFiles.length) {
      setSupplementError(uiCopy('ui.c76303cd64f'));
      return;
    }
    setSupplementError(null);
    supplementMutation.mutate(evidenceFiles);
  };

  const pickEvidenceFiles = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: true,
      type: EVIDENCE_MIME_TYPES,
    });
    if (result.canceled) return;
    const seen = new Set(evidenceFiles.map((item) => item.uri));
    const added: PickedEvidence[] = [];
    let badSize = false;
    let overLimit = false;
    for (const f of result.assets) {
      if (!f.size || f.size <= 0 || f.size > MAX_EVIDENCE_BYTES) {
        badSize = true;
        continue;
      }
      if (seen.has(f.uri)) continue;
      if (evidenceFiles.length + added.length >= MAX_EVIDENCE_FILES) {
        overLimit = true;
        break;
      }
      seen.add(f.uri);
      added.push({ uri: f.uri, name: f.name, type: f.mimeType ?? 'application/octet-stream' });
    }
    setEvidenceFiles((prev) => [...prev, ...added]);
    if (badSize) setSupplementError(t('dispute.evidence_size'));
    else if (overLimit) setSupplementError(t('dispute.evidence_limit', { p0: MAX_EVIDENCE_FILES }));
    else setSupplementError(null);
  };

  const downloadEvidence = (file: PrivateEvidence) => {
    if (!token || downloading) return;
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloading(file.id);
    setDownloadError(null);
    setSavedFile(null);
    void (async () => {
      try {
        const { result } = await trustApi.getEvidenceDownloadUrl(file.id);
        const saved = await saveSignedFile({
          path: result.url, expectedPath: `/trust/evidence/${file.id}/content`,
          fileName: file.originalName, mimeType: file.mimeType, token,
          signal: controller.signal, isCurrent: () => tokenRef.current === token,
        });
        setSavedFile(saved);
      } catch (error) {
        if ((error as { code?: string })?.code !== 'ERR_PICKER_CANCELLED') setDownloadError(errorMessage(error));
      } finally { downloadController.current = null; setDownloading(null); }
    })();
  };

  if (!dispute) {
    return (
      <Screen>
        {disputeQuery.isError ? <ErrorState message={errorMessage(disputeQuery.error)} onRetry={() => void disputeQuery.refetch()} />
          : <Text style={styles.muted}>{uiCopy('ui.c7c16043832')}</Text>}
      </Screen>
    );
  }

  const isResolved =
    dispute.status === 'RESOLVED' ||
    dispute.status === 'RESOLVED_CLIENT' ||
    dispute.status === 'RESOLVED_PROVIDER';

  const settlementStatus=progressQuery.data?.paymentStatus??'RECONCILIATION_PENDING';

  return (
    <Screen refreshing={disputeQuery.isRefetching} onRefresh={() => void disputeQuery.refetch()}>
      {onBack ? (
        <Button title={uiCopy('ui.c1f21d91284')} variant="secondary" onPress={onBack} />
      ) : null}

      <Card style={styles.mainCard}>
        <View style={styles.row}>
          <Text style={styles.title}>{dispute.disputeId}</Text>
          <Badge
            label={
              dispute.status === 'OPEN'
                ? uiCopy('ui.c98235c77e6')
                : dispute.status === 'UNDER_REVIEW'
                ? uiCopy('ui.c79928bd7d1')
                : isResolved
                ? uiCopy('ui.c1c5b11f283')
                : uiCopy('ui.c6b9194983f')
            }
            tone={
              dispute.status === 'OPEN'
                ? 'warning'
                : dispute.status === 'UNDER_REVIEW'
                ? 'info'
                : isResolved
                ? 'success'
                : 'neutral'
            }
          />
        </View>

        <Text style={styles.label}>{uiCopy('ui.c5c7664bc21')}{" "}{dispute.orderId}</Text>
        <Text style={styles.metaText}>
          {uiCopy('ui.c79f4c84c0d')}{" "}{dispute.openedByRole || uiCopy('ui.c2dfff33ef9')} {" "}{uiCopy('ui.c118f4b6d59')}{" "}{dispute.createdAt?.slice(0, 10)}
        </Text>

        <Text style={styles.sectionHeader}>{uiCopy('ui.c992d05c271')}</Text>
        <Text style={styles.reasonText}>{dispute.reason}</Text>

        {dispute.description ? (
          <>
            <Text style={styles.sectionHeader}>{uiCopy('ui.c48e5b255f6')}</Text>
            <Text style={styles.bodyText}>{dispute.description}</Text>
          </>
        ) : null}

        {dispute.evidenceUrl ? (
          <>
            <Text style={styles.sectionHeader}>{uiCopy('ui.ce318895633')}</Text>
            <Text style={styles.linkText}>{dispute.evidenceUrl}</Text>
          </>
        ) : null}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('dispute.private_evidence')}</Text>
        {evidenceQuery.isError && <Button title={t('dispute.retry_evidence')} onPress={() => void evidenceQuery.refetch()} />}
        {(evidenceQuery.data ?? []).map(file => <View key={file.id} style={styles.supplementItem}>
          <Text style={styles.bodyText}>{file.originalName} · {file.createdAt?.slice(0, 10)}</Text>
          <Button title={t('dispute.download_evidence')} variant="secondary" disabled={!!downloading}
            loading={downloading === file.id} onPress={() => downloadEvidence(file)} />
        </View>)}
        {downloadError && <Text accessibilityRole="alert" style={styles.errorText}>{downloadError}</Text>}
        {savedFile && <Text style={styles.bodyText}>{t('dispute.saved', { p0: savedFile })}</Text>}
      </Card>

      {/* 4-Step Timeline */}
      <Card style={styles.timelineCard}>
        <Text style={styles.cardTitle}>{uiCopy('ui.cdc44f3ead0')}</Text>

        <View style={styles.timeline}>
          <View style={styles.timelineStep}>
            <View style={[styles.stepDot, styles.stepDotDone]} />
            <Text style={styles.stepTitle}>{uiCopy('ui.c62889f3fd6')}</Text>
            <Text style={styles.stepDesc}>
              {uiCopy('ui.c9fb0e491ba')}</Text>
          </View>

          <View style={styles.timelineStep}>
            <View
              style={[
                styles.stepDot,
                dispute.status !== 'OPEN' ? styles.stepDotDone : styles.stepDotActive,
              ]}
            />
            <Text style={styles.stepTitle}>{uiCopy('ui.c667bcb4f16')}</Text>
            <Text style={styles.stepDesc}>
              {uiCopy('ui.c72ecb70e87')}</Text>
          </View>

          <View style={styles.timelineStep}>
            <View
              style={[
                styles.stepDot,
                dispute.supplementaryEvidences && dispute.supplementaryEvidences.length > 0
                  ? styles.stepDotDone
                  : dispute.status === 'UNDER_REVIEW'
                  ? styles.stepDotActive
                  : null,
              ]}
            />
            <Text style={styles.stepTitle}>{uiCopy('ui.cfb001f9502')}</Text>
            <Text style={styles.stepDesc}>
              {uiCopy('ui.c780e0fc61f')}</Text>
          </View>

          <View style={styles.timelineStep}>
            <View
              style={[
                styles.stepDot,
                isResolved ? styles.stepDotDone : null,
              ]}
            />
            <Text style={styles.stepTitle}>{uiCopy('ui.c7e505630c6')}</Text>
            <Text style={styles.stepDesc}>
              {uiCopy('ui.ce9368747f6')}</Text>
          </View>
        </View>
      </Card>

      {/* 3-Way Admin Decision & Financial Settlement */}
      <Card style={styles.decisionCard}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>{uiCopy('ui.c1c7221c9c6')}</Text>
          <Badge
            label={uiCopy('ui.c5786b6184c', { p0: (settlementStatus) })}
            tone={
              settlementStatus === 'SETTLED'
                ? 'success'
                : settlementStatus === 'REFUNDED'
                ? 'info'
                : settlementStatus === 'SPLIT_COMPLETED'
                ? 'warning'
                : 'danger'
            }
          />
        </View>

        <View style={styles.decisionGrid}>
          <View
            style={[
              styles.decisionBox,
              dispute.decision?.type === 'RELEASE' || dispute.status === 'RESOLVED_PROVIDER'
                ? styles.decisionBoxSelected
                : null,
            ]}>
            <Text style={[styles.decisionTitle, { color: colors.success }]}>{uiCopy('ui.cb69c4617f0')}</Text>
            <Text style={styles.decisionDesc}>
              {uiCopy('ui.cd4dd0a051c')}</Text>
          </View>

          <View
            style={[
              styles.decisionBox,
              dispute.decision?.type === 'REFUND' || dispute.status === 'RESOLVED_CLIENT'
                ? styles.decisionBoxSelected
                : null,
            ]}>
            <Text style={[styles.decisionTitle, { color: colors.primary }]}>{uiCopy('ui.cef53512020')}</Text>
            <Text style={styles.decisionDesc}>
              {uiCopy('ui.c5f38c3a06a')}</Text>
          </View>

          <View
            style={[
              styles.decisionBox,
              dispute.decision?.type === 'REJECT' ? styles.decisionBoxSelected : null,
            ]}>
            <Text style={[styles.decisionTitle, { color: colors.warning }]}>{uiCopy('ui.c0b6d60d82b')}</Text>
            <Text style={styles.decisionDesc}>
              {uiCopy('ui.c7dfa705f81')}</Text>
          </View>
        </View>

        {dispute.decision?.type === 'SPLIT' ? <Text style={styles.muted}>{uiCopy('ui.cfa1178cda0')}</Text> : null}

        {dispute.resolution || dispute.decision?.reason ? (
          <View style={styles.resolutionBox}>
            <Text style={styles.resolutionTitle}>{uiCopy('ui.c0c598a1a9d')}</Text>
            <Text style={styles.resolutionText}>
              {dispute.decision?.reason ?? dispute.resolution}
            </Text>
          </View>
        ) : (
          <Text style={styles.muted}>
            {uiCopy('ui.c2116856a01')}</Text>
        )}
      </Card>

      {/* Supplementary Evidences List */}
      {dispute.supplementaryEvidences && dispute.supplementaryEvidences.length > 0 ? (
        <Card>
          <Text style={styles.cardTitle}>{uiCopy('ui.cbb10572c1a')}</Text>
          {dispute.supplementaryEvidences.map((ev, idx) => (
            <View key={idx} style={styles.supplementItem}>
              <Text style={styles.metaText}>{uiCopy('ui.cfbe0ffb4dd')}{" "}{ev.submittedAt}</Text>
              {ev.note ? <Text style={styles.bodyText}>{uiCopy('ui.c9b223cea94')}{" "}{ev.note}</Text> : null}
              {ev.evidenceUrl ? <Text style={styles.linkText}>{uiCopy('ui.c734fd77b36')}{" "}{ev.evidenceUrl}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {/* Supplement Evidence Form */}
      {(dispute.status === 'OPEN' || dispute.status === 'UNDER_REVIEW') && !showSupplementForm ? (
        <Button
          title={uiCopy('ui.c4a5955514b')}
          variant="secondary"
          onPress={() => setShowSupplementForm(true)}
        />
      ) : null}


      {showSupplementForm ? (
        <Card style={styles.formCard}>
          <View style={styles.row}>
            <Text style={styles.cardTitle}>{uiCopy('ui.c0edfeda618')}</Text>
            {evidenceFiles.length > 0 ? (
              <Text style={styles.metaText}>{t('dispute.evidence_count', { p0: evidenceFiles.length, p1: MAX_EVIDENCE_FILES })}</Text>
            ) : null}
          </View>

          <Button
            title={uiCopy('ui.ccbddf25db8')}
            variant="secondary"
            disabled={supplementMutation.isPending || evidenceFiles.length >= MAX_EVIDENCE_FILES}
            onPress={() => void pickEvidenceFiles()}
          />

          {evidenceFiles.map((file) => (
            <View key={file.uri} style={styles.pickedFileRow}>
              <Ionicons name="attach-outline" size={16} color={colors.muted} />
              <Text style={styles.pickedFileName} numberOfLines={1}>{file.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('dispute.evidence_remove', { p0: file.name })}
                disabled={supplementMutation.isPending}
                hitSlop={8}
                onPress={() => {
                  setEvidenceFiles((prev) => prev.filter((item) => item.uri !== file.uri));
                  setSupplementError(null);
                }}>
                <Ionicons name="close-circle-outline" size={20} color={colors.muted} />
              </Pressable>
            </View>
          ))}

          {supplementError ? <Text style={styles.errorText}>{supplementError}</Text> : null}

          <View style={styles.row}>
            <Button
              title={uiCopy('ui.c9c5552ca9a')}
              loading={supplementMutation.isPending}
              disabled={!evidenceFiles.length}
              onPress={handleSupplementSubmit}
            />
            <Button
              title={uiCopy('ui.c74fcd3522b')}
              variant="secondary"
              disabled={supplementMutation.isPending}
              onPress={() => setShowSupplementForm(false)}
            />
          </View>
        </Card>
      ) : null}

      {/* Cancel Action */}
      {dispute.status === 'OPEN' ? (
        <Button
          title={uiCopy('ui.c26fe81299d')}
          variant="danger"
          loading={cancelMutation.isPending}
          onPress={() => cancelMutation.mutate()}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  mainCard: { gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text, fontVariant: ['tabular-nums'], flexShrink: 1 },
  cardTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  sectionHeader: { fontFamily: fonts.semibold, fontSize: font.small, lineHeight: 18, color: colors.muted, marginTop: spacing.xs },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  metaText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  reasonText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  bodyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  linkText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.primary, textDecorationLine: 'underline' },
  timelineCard: { gap: spacing.md },
  timeline: { gap: spacing.md, paddingLeft: spacing.md, borderLeftWidth: 2, borderColor: colors.border },
  timelineStep: { gap: 2 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.borderStrong, position: 'absolute', left: -spacing.md - 6, top: 4 },
  stepDotDone: { backgroundColor: colors.success },
  stepDotActive: { backgroundColor: colors.primary },
  stepTitle: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, color: colors.text },
  stepDesc: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  decisionCard: { gap: spacing.md },
  decisionGrid: { gap: spacing.sm },
  decisionBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm + 2, gap: 2, backgroundColor: colors.surfaceSubtle },
  decisionBoxSelected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primaryLight },
  decisionTitle: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19 },
  decisionDesc: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  resolutionBox: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderSubtle, gap: spacing.xs },
  resolutionTitle: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, color: colors.text },
  resolutionText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  supplementItem: { paddingVertical: spacing.xs, borderBottomWidth: 1, borderColor: colors.borderSubtle },
  pickedFileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderSubtle },
  pickedFileName: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.text },
  formCard: { gap: spacing.sm },
  errorText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
}));
