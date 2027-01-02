import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Alert, Text, View } from 'react-native';

import { jobApi, type JobDetailDto } from '@/api/jobApi';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';
import { formatDate, formatVnd } from '@/lib/format';
import { useT , useT as useUiCopy } from '@/i18n';
import { saveSignedFile } from '@/lib/signedFile';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { Badge, Button, Card, EmptyState, ErrorState, Screen, TextField, font, fonts, makeStyles, radius, SkeletonList, spacing, useColors } from '@/ui';

export function JobDetailScreen({
  jobId: propJobId,
  onSubmitProposal,
  onReviewProposals,
}: {
  jobId?: string;
  onSubmitProposal?: (jobId: string) => void;
  onReviewProposals?: (jobId: string) => void;
} = {}) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const t = useT();
  const colors = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const activeJobId = propJobId || params.id || '';

  let currentUserId: string | undefined;
  let token: string | null = null;
  try {
    const auth = useAuth();
    currentUserId = auth?.claims?.userId;
    token = auth?.token ?? null;
  } catch {
    currentUserId = undefined;
  }

  const jobQuery = useQuery({
    queryKey: qk.job(activeJobId),
    queryFn: async () => {
      const res = await jobApi.getJob(activeJobId);
      return res.result;
    },
    enabled: Boolean(activeJobId),
  });

  const job: JobDetailDto | undefined = jobQuery.data;
  const tokenRef = React.useRef(token);
  React.useEffect(() => { tokenRef.current = token; }, [token]);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);
  const downloadAttachment = async (id: string, fileName: string, mimeType?: string) => {
    if (!token || downloadingId) return;
    setDownloadingId(id);
    setDownloadError(null);
    try {
      const { result } = await jobApi.getAttachmentDownloadUrl(activeJobId, id);
      await saveSignedFile({
        path: result.url, expectedPath: `/job/jobs/attachments/${id}/content`,
        fileName, mimeType, token, isCurrent: () => tokenRef.current === token,
      });
    } catch (error) { setDownloadError((error as Error).message); }
    finally { setDownloadingId(null); }
  };
  const isOwner = Boolean(currentUserId && job?.clientId === currentUserId);
  const [editing, setEditing] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [actionBusy, setActionBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState('');
  const act = async (action: 'edit' | 'pause' | 'open' | 'close' | 'delete') => {
    if (!job || !isOwner || actionBusy) return;
    setActionBusy(true); setActionError('');
    try {
      if (action === 'delete') await jobApi.deleteJob(activeJobId);
      else {
        const body = action === 'edit' ? { title: editTitle.trim(), description: editDescription.trim() }
          : { status: (action === 'pause' ? 'PAUSED' : action === 'open' ? 'OPEN' : 'CLOSED') as 'PAUSED' | 'OPEN' | 'CLOSED' };
        const receipt = await jobApi.updateJob(activeJobId, body);
        if (receipt.result?.jobId !== activeJobId) throw new Error(t('jobLifecycle.invalidReceipt'));
      }
      if (action === 'delete') router.back();
      else { setEditing(false); await jobQuery.refetch(); }
    } catch (error) {
      setActionError((error as { status?: number })?.status === 409 ? t('jobLifecycle.conflict')
        : (error as Error)?.message ?? t('jobLifecycle.actionFailed'));
      await jobQuery.refetch();
    } finally { setActionBusy(false); }
  };
  const confirmEnd = (action: 'close' | 'delete') => Alert.alert(t('jobLifecycle.confirmEnd'), '', [
    { text: t('jobLifecycle.cancel'), style: 'cancel' },
    { text: t(action === 'close' ? 'jobLifecycle.close' : 'jobLifecycle.delete'), style: 'destructive', onPress: () => void act(action) },
  ]);

  const handleSubmitProposal = () => {
    if (onSubmitProposal) {
      onSubmitProposal(activeJobId);
    } else {
      router.push(`/jobs/${activeJobId}/proposal` as any);
    }
  };

  const handleReviewProposals = () => {
    if (onReviewProposals) {
      onReviewProposals(activeJobId);
    } else {
      router.push(`/jobs/${activeJobId}/review` as any);
    }
  };

  if (!activeJobId) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState title={uiCopy('ui.cc74c667ccf')} hint={uiCopy('ui.cc5f4b0e78a')} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} scroll={!jobQuery.isPending && !jobQuery.isError && Boolean(job)} contentStyle={styles.scroll}>
      {jobQuery.isPending ? (
        <View style={styles.content}>
          <SkeletonList count={4} />
        </View>
      ) : jobQuery.isError || !job ? (
        <ErrorState
          message={uiCopy('ui.c310440d4b7')}
          onRetry={() => void jobQuery.refetch()}
        />
      ) : (
        <>
          <Card style={styles.mainCard}>
            <View style={styles.metaRow}>
              <Badge
                label={job.executionType === 'DIGITAL' ? uiCopy('ui.c2bc355c8ad') : uiCopy('ui.c68afbf567e')}
                tone={job.executionType === 'DIGITAL' ? 'info' : 'warning'}
              />
              <Text style={styles.dateText}>{uiCopy('ui.c0961ce3b42')}{" "}{formatDate(job.createdAt)}</Text>
            </View>

            <Text style={styles.title}>{job.title}</Text>
            {job.clientId ? <Button title={t('clientProfile.view')} variant="secondary"
              onPress={() => router.push({ pathname: '/users/[id]', params: { id: job.clientId } })} /> : null}

            <View style={styles.budgetBox}>
              <Text style={styles.budgetLabel}>{uiCopy('ui.c1f46295d3a')}</Text>
              <Text style={styles.budgetValue}>
                {job.budgetMin ? formatVnd(job.budgetMin) : uiCopy('ui.cb0db186616')}
                {job.budgetMax && job.budgetMax !== job.budgetMin ? ` - ${formatVnd(job.budgetMax)}` : ''}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionHeading}>{uiCopy('ui.c3f79f5a715')}</Text>
              <Text style={styles.descText}>{job.description}</Text>
            </View>

            {job.locationSnapshot ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>{uiCopy('ui.c9907adb700')}</Text>
                <View style={styles.inlineInfo}>
                  <Ionicons name="location-outline" size={18} color={colors.muted} />
                  <Text style={styles.infoText}>{job.locationSnapshot}</Text>
                </View>
              </View>
            ) : null}

            {job.deadlineAt ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>{uiCopy('ui.cf36b6e29dd')}</Text>
                <View style={styles.inlineInfo}>
                  <Ionicons name="time-outline" size={18} color={colors.muted} />
                  <Text style={styles.infoText}>{formatDate(job.deadlineAt)}</Text>
                </View>
              </View>
            ) : null}

            {job.attachments?.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>{t('job.attachments')}</Text>
                {job.attachments.map((file) => {
                  const id = file.attachmentId ?? file.id;
                  return id ? <Button key={id} title={file.fileName || t('job.download_file')} variant="secondary"
                    loading={downloadingId === id} onPress={() => void downloadAttachment(id, file.fileName, file.mimeType)} /> : null;
                })}
                {downloadError ? <Text style={styles.infoText}>{downloadError}</Text> : null}
              </View>
            ) : null}

            {(job.client?.displayName || job.client?.fullName) ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>{uiCopy('ui.c09f02fa6a0')}</Text>
                <View style={styles.inlineInfo}>
                  <Ionicons name="person-circle-outline" size={20} color={colors.muted} />
                  <Text style={styles.infoText}>{job.client.displayName || job.client.fullName}</Text>
                </View>
              </View>
            ) : null}
          </Card>

          <View style={styles.actionSection}>
            {isOwner ? (
              <>
                <Button title={uiCopy('ui.c1e21bc9c48')} variant="primary" onPress={handleReviewProposals} />
                {actionError ? <Text style={styles.infoText}>{actionError}</Text> : null}
                {(job.status === 'OPEN' || job.status === 'PAUSED') ? <>
                  <Button title={t('jobLifecycle.edit')} onPress={() => { setEditTitle(job.title); setEditDescription(job.description); setEditing(v => !v); }} />
                  {editing ? <><TextField label={t('jobLifecycle.title')} value={editTitle} onChangeText={setEditTitle} />
                    <TextField label={t('jobLifecycle.description')} value={editDescription} onChangeText={setEditDescription} multiline />
                    <Button title={t('jobLifecycle.save')} disabled={actionBusy || !editTitle.trim() || !editDescription.trim()} onPress={() => void act('edit')} /></> : null}
                  <Button title={job.status === 'OPEN' ? t('jobLifecycle.pause') : t('jobLifecycle.publish')} disabled={actionBusy} onPress={() => void act(job.status === 'OPEN' ? 'pause' : 'open')} />
                  <Button title={t('jobLifecycle.close')} disabled={actionBusy} onPress={() => confirmEnd('close')} />
                  <Button title={t('jobLifecycle.delete')} disabled={actionBusy} onPress={() => confirmEnd('delete')} />
                </> : null}
              </>
            ) : (
              <Button
                title={uiCopy('ui.ca60873c868')}
                variant="primary"
                onPress={handleSubmitProposal}
              />
            )}
          </View>
          <ReportTargetCard targetType="JOB" targetId={job.jobId} />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { padding: spacing.lg },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  mainCard: { gap: spacing.md, borderRadius: radius.lg },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  dateText: { fontFamily: fonts.regular, fontSize: font.small, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.text, letterSpacing: -0.2 },
  budgetBox: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  budgetLabel: { fontFamily: fonts.medium, fontSize: font.small, lineHeight: 18, color: colors.muted },
  budgetValue: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  section: { gap: spacing.xs },
  sectionHeading: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  descText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 22, color: colors.textSecondary },
  inlineInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  infoText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text, fontVariant: ['tabular-nums'] },
  actionSection: { gap: spacing.sm, marginTop: spacing.xs },
}));
