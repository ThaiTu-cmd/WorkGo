import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { qk } from '@/api/queryKeys';
import { trustApi } from '@/api/trustApi';
import type { DisputeCreateReq, DisputeDto, DisputeKind, DisputeStatus, ReportReq, ReportTargetType } from '@/api/types';
import { Badge, Button, Card, Chip, EmptyState, font, fonts, makeStyles, Screen, SkeletonList, spacing, TextField } from '@/ui';
import { useT , useT as useUiCopy } from '@/i18n';

type Props = {
  onSelectDispute?: (dispute: DisputeDto) => void;
  onOpenReputation?: () => void;
};

export function DisputeCenterScreen({ onSelectDispute, onOpenReputation }: Props) {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ orderId?: string }>();

  const [filter, setFilter] = React.useState<'ALL' | DisputeStatus>('ALL');
  const [showForm, setShowForm] = React.useState(Boolean(params.orderId));
  const [kind, setKind] = React.useState<DisputeKind>('DISPUTE');
  const [orderId, setOrderId] = React.useState(params.orderId ?? '');
  const [targetType, setTargetType] = React.useState<ReportTargetType>('USER');
  const [targetId, setTargetId] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const disputesQuery = useInfiniteQuery({
    queryKey: qk.disputes(filter), initialPageParam: 0,
    queryFn: async ({ pageParam }) => (await trustApi.getMyDisputes(filter, pageParam)).result,
    getNextPageParam: (last) => last.currentPage !== undefined && last.totalPages !== undefined && last.currentPage + 1 < last.totalPages ? last.currentPage + 1 : undefined,
  });
  const reportsQuery = useInfiniteQuery({
    queryKey: ['myReports'], initialPageParam: 0,
    queryFn: async ({ pageParam }) => (await trustApi.getMyReports(pageParam)).result,
    getNextPageParam: (last) => last.currentPage !== undefined && last.totalPages !== undefined && last.currentPage + 1 < last.totalPages ? last.currentPage + 1 : undefined,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (kind === 'DISPUTE') {
        const body: DisputeCreateReq = {
          orderId: orderId.trim(),
          reason: reason.trim(),
          description: description.trim() || undefined,
        };
        return (await trustApi.createDispute(body)).result;
      } else {
        const body: ReportReq = {
          targetType,
          targetId: targetId.trim(),
          reason: reason.trim(),
          description: description.trim() || undefined,
        };
        return (await trustApi.submitReport(body)).result;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['myReports'] });
      setShowForm(false);
      setOrderId('');
      setTargetId('');
      setReason('');
      setDescription('');
      setFormError(null);
    },
    onError: (err: Error) => {
      setFormError(err.message || uiCopy('ui.c23a55c6ed9'));
    },
  });

  const handleSubmit = () => {
    if (kind === 'DISPUTE' && orderId.trim().length < 2) {
      setFormError(uiCopy('ui.c7edf8ecbe7'));
      return;
    }
    if (kind === 'REPORT' && targetId.trim().length < 2) {
      setFormError(uiCopy('ui.c5a78b7f2f6'));
      return;
    }
    if (reason.trim().length < 20) {
      setFormError(uiCopy('ui.cc9190d916f'));
      return;
    }
    setFormError(null);
    createMutation.mutate();
  };

  const disputesList = disputesQuery.data?.pages.flatMap(page => page.data ?? []) ?? [];

  return (
    <Screen refreshing={disputesQuery.isRefetching || reportsQuery.isRefetching} onRefresh={() => { void disputesQuery.refetch(); void reportsQuery.refetch(); }}>
      <View style={styles.header}>
        <Text style={styles.title}>{uiCopy('ui.c8b66b9f31b')}</Text>
        <Text style={styles.subtitle}>
          {uiCopy('ui.c94ecaa1b6d')}</Text>
      </View>

      <View style={styles.topActions}>
        {onOpenReputation ? (
          <Button
            title={uiCopy('ui.cab835db1af')}
            variant="secondary"
            onPress={onOpenReputation}
          />
        ) : null}
        <Button
          title={showForm ? uiCopy('ui.c05f2c5c467') : uiCopy('ui.cf8d3c41c03')}
          onPress={() => setShowForm((prev) => !prev)}
        />
      </View>

      {showForm ? (
        <Card style={styles.formCard}>
          <Text style={styles.formTitle}>
            {kind === 'DISPUTE' ? uiCopy('ui.c5dce0419dd') : uiCopy('ui.c2ac9037736')}
          </Text>

          <View style={styles.kindSelector}>
            <Chip
              label={uiCopy('ui.c4d6d1cbfa4')}
              selected={kind === 'DISPUTE'}
              onPress={() => setKind('DISPUTE')}
            />
            <Chip
              label={uiCopy('ui.c991c72214c')}
              selected={kind === 'REPORT'}
              onPress={() => setKind('REPORT')}
            />
          </View>

          {kind === 'DISPUTE' ? (
            <TextField
              label={uiCopy('ui.ca82bf35a41')}
              placeholder={uiCopy('ui.c20ebf597a4')}
              value={orderId}
              onChangeText={setOrderId}
            />
          ) : (
            <>
              <Text style={styles.label}>{uiCopy('ui.c298d69f616')}</Text>
              <View style={styles.kindSelector}>
                {(['USER', 'JOB', 'SERVICE', 'ORDER'] as const).map((t) => (
                  <Chip
                    key={t}
                    label={t}
                    selected={targetType === t}
                    onPress={() => setTargetType(t)}
                  />
                ))}
              </View>
              <TextField
                label={uiCopy('ui.cd667be97b4')}
                placeholder={uiCopy('ui.c77f90d42e3')}
                value={targetId}
                onChangeText={setTargetId}
              />
            </>
          )}

          <TextField
            label={uiCopy('ui.c0664452eb4')}
            placeholder={uiCopy('ui.c01c266f933')}
            value={reason}
            onChangeText={setReason}
          />

          <TextField
            label={uiCopy('ui.c4f0ba0d837')}
            placeholder={uiCopy('ui.c4ab39aa4ff')}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
          />

          <Text style={styles.muted}>
            {uiCopy('ui.c27e8effc59')}</Text>

          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

          <Button
            title={uiCopy('ui.c920e947682')}
            loading={createMutation.isPending}
            onPress={handleSubmit}
          />
        </Card>
      ) : null}

      <View style={styles.filtersRow}>
        {(['ALL', 'OPEN', 'UNDER_REVIEW', 'RESOLVED', 'CANCELLED'] as const).map((s) => (
          <Chip
            key={s}
            label={
              s === 'ALL'
                ? uiCopy('ui.c49c73a3150')
                : s === 'OPEN'
                ? uiCopy('ui.c98235c77e6')
                : s === 'UNDER_REVIEW'
                ? uiCopy('ui.c496f741082')
                : s === 'RESOLVED'
                ? uiCopy('ui.c6023373b15')
                : uiCopy('ui.c2f777a90af')
            }
            selected={filter === s}
            onPress={() => setFilter(s)}
          />
        ))}
      </View>

      <View style={styles.list}>
        {disputesQuery.isLoading ? (
          <SkeletonList count={3} height={96} />
        ) : disputesQuery.isError ? (
          <Button title={t('disputeCenter.reload_disputes')} onPress={() => void disputesQuery.refetch()} />
        ) : disputesList.length === 0 ? (
          <EmptyState title={uiCopy('ui.ce4779933bf')} />
        ) : (
          disputesList.map((d) => (
            <Card
              key={d.disputeId}
              onPress={() => onSelectDispute?.(d)}
              accessibilityLabel={uiCopy('ui.cecab2b64f7', { p0: (d.disputeId) })}>
              <View style={styles.cardHeader}>
                <Text style={styles.ticketId}>{d.disputeId}</Text>
                <Badge
                  label={
                    d.status === 'OPEN'
                      ? uiCopy('ui.c98235c77e6')
                      : d.status === 'UNDER_REVIEW'
                      ? uiCopy('ui.c79928bd7d1')
                      : d.status.startsWith('RESOLVED')
                      ? uiCopy('ui.c1c5b11f283')
                      : uiCopy('ui.c6b9194983f')
                  }
                  tone={
                    d.status === 'OPEN'
                      ? 'warning'
                      : d.status === 'UNDER_REVIEW'
                      ? 'info'
                      : d.status.startsWith('RESOLVED')
                      ? 'success'
                      : 'neutral'
                  }
                />
              </View>

              <Text style={styles.orderText}>{uiCopy('ui.cb9a3222770')}{" "}{d.orderId}</Text>
              <Text style={styles.reasonText} numberOfLines={2}>
                {d.reason}
              </Text>
              <Text style={styles.dateText}>{uiCopy('ui.c4572c8880b')}{" "}{d.createdAt?.slice(0, 10)}</Text>
            </Card>
          ))
        )}
      </View>
      {disputesQuery.hasNextPage ? <Button title={t('disputeCenter.more_disputes')} loading={disputesQuery.isFetchingNextPage}
        onPress={() => void disputesQuery.fetchNextPage()} /> : null}
      <Text style={styles.title}>{t('disputeCenter.my_reports')}</Text>
      {reportsQuery.isError ? <Button title={t('disputeCenter.reload_reports')} onPress={() => void reportsQuery.refetch()} /> : null}
      {(reportsQuery.data?.pages.flatMap((page) => page.data) ?? []).map((report) => <Card key={report.reportId}>
        <Text style={styles.ticketId}>{report.reportId}</Text>
        <Text style={styles.orderText}>{report.targetType} · {report.targetId} · {report.status}</Text>
        <Text style={styles.reasonText}>{report.reason}</Text>
        {report.createdAt ? <Text style={styles.dateText}>{report.createdAt.slice(0, 10)}</Text> : null}
      </Card>)}
      {reportsQuery.hasNextPage ? <Button title={t('disputeCenter.more_reports')} loading={reportsQuery.isFetchingNextPage} onPress={() => void reportsQuery.fetchNextPage()} /> : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  topActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  formCard: { gap: spacing.md, backgroundColor: colors.card },
  formTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  kindSelector: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text },
  filtersRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  list: { gap: spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  ticketId: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text, fontVariant: ['tabular-nums'], flexShrink: 1 },
  orderText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] },
  reasonText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  dateText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  errorText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
}));
