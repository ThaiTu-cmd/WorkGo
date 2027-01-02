import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { jobApi, type ApplicationDto, type JobExecutionType, type JobSummaryDto } from '@/api/jobApi';
import { qk } from '@/api/queryKeys';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { useT, useT as useUiCopy } from '@/i18n';
import { formatVnd } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  font,
  fonts,
  makeStyles,
  SegmentedTabs,
  SkeletonList,
  spacing,
  TextField,
  useColors,
} from '@/ui';

export function JobListScreen({
  onSelectJob,
  onCreateJob,
}: {
  onSelectJob?: (jobId: string) => void;
  onCreateJob?: () => void;
} = {}) {
  const uiCopy = useUiCopy();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { claims } = useAuth();
  const t = useT();
  const [mode, setMode] = React.useState<'all' | 'mine' | 'applied'>('all');
  const [page, setPage] = React.useState(0);

  const [keyword, setKeyword] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<JobExecutionType | 'ALL'>('ALL');

  const jobsQuery = useQuery({
    queryKey: [
      ...qk.jobs({ keyword: keyword.trim() || undefined, executionType: typeFilter !== 'ALL' ? typeFilter : undefined }),
      mode,
      page,
      claims?.userId,
    ],
    queryFn: async (): Promise<{ jobs: JobSummaryDto[]; applications: ApplicationDto[]; totalPages: number }> => {
      if (mode === 'applied') {
        const res = await jobApi.getMyApplications({ page, size: 20 });
        return { jobs: [], applications: res.result?.data ?? [], totalPages: res.result?.totalPages ?? 1 };
      }
      const res =
        mode === 'mine'
          ? await jobApi.getMyJobs({ page, size: 20 })
          : await jobApi.searchJobs({
              keyword: keyword.trim() || undefined,
              executionType: typeFilter !== 'ALL' ? typeFilter : undefined,
              page,
              size: 20,
            });
      return { jobs: res.result?.data ?? [], applications: [], totalPages: res.result?.totalPages ?? 1 };
    },
  });

  const jobs = jobsQuery.data?.jobs ?? [];
  const applications = jobsQuery.data?.applications ?? [];
  const totalPages = jobsQuery.data?.totalPages ?? 1;

  const handleOpenDetail = (jobId: string) => {
    if (onSelectJob) onSelectJob(jobId);
    else router.push(`/jobs/${jobId}` as any);
  };

  const handleCreateJob = () => {
    if (onCreateJob) onCreateJob();
    else router.push('/jobs/new' as any);
  };

  const pager = (
    <View style={styles.pager}>
      <Button
        title={t('jobLifecycle.previous')}
        variant="secondary"
        size="sm"
        disabled={page === 0}
        onPress={() => setPage((v) => v - 1)}
      />
      <Text style={styles.pageText}>{`${page + 1} / ${Math.max(1, totalPages)}`}</Text>
      <Button
        title={t('jobLifecycle.next')}
        variant="secondary"
        size="sm"
        disabled={page + 1 >= totalPages}
        onPress={() => setPage((v) => v + 1)}
      />
    </View>
  );

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <View style={styles.header}>
        <SegmentedTabs
          value="jobs"
          onChange={(next) => {
            if (next === 'services') router.push('/explore');
          }}
          items={[
            { key: 'services', label: t('catalog.tabServices'), icon: 'grid-outline' },
            { key: 'jobs', label: t('catalog.tabJobs'), icon: 'briefcase-outline' },
          ]}
        />

        <View style={styles.titleRow}>
          <Text style={styles.title}>{uiCopy('ui.c414a327a66')}</Text>
          <Button
            title={uiCopy('ui.c166379a7d9')}
            size="sm"
            leftIcon={<Ionicons name="add" size={16} color={colors.white} />}
            onPress={handleCreateJob}
          />
        </View>

        <TextField
          label={uiCopy('ui.c87ae432c9f')}
          placeholder={uiCopy('ui.c1f73e09d83')}
          value={keyword}
          onChangeText={setKeyword}
          returnKeyType="search"
        />

        {hasRole(claims, 'CLIENT') || hasRole(claims, 'PROVIDER') ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Chip
              label={t('jobLifecycle.all')}
              selected={mode === 'all'}
              onPress={() => {
                setMode('all');
                setPage(0);
              }}
            />
            {hasRole(claims, 'CLIENT') ? (
              <Chip
                label={t('jobLifecycle.mine')}
                selected={mode === 'mine'}
                onPress={() => {
                  setMode('mine');
                  setPage(0);
                }}
              />
            ) : null}
            {hasRole(claims, 'PROVIDER') ? (
              <Chip
                label={t('jobLifecycle.applied')}
                selected={mode === 'applied'}
                onPress={() => {
                  setMode('applied');
                  setPage(0);
                }}
              />
            ) : null}
          </ScrollView>
        ) : null}

        {mode === 'all' ? (
          <View style={styles.chipRow}>
            <Chip label={uiCopy('ui.c49c73a3150')} selected={typeFilter === 'ALL'} onPress={() => setTypeFilter('ALL')} />
            <Chip label={uiCopy('ui.c2bc355c8ad')} selected={typeFilter === 'DIGITAL'} onPress={() => setTypeFilter('DIGITAL')} />
            <Chip label={uiCopy('ui.c68afbf567e')} selected={typeFilter === 'ONSITE'} onPress={() => setTypeFilter('ONSITE')} />
          </View>
        ) : null}
      </View>

      {jobsQuery.isPending ? (
        <View style={styles.content}>
          <SkeletonList count={4} height={112} />
        </View>
      ) : jobsQuery.isError ? (
        <ErrorState message={uiCopy('ui.c17714b02ac')} onRetry={() => void jobsQuery.refetch()} />
      ) : mode === 'applied' ? (
        <ScrollView contentContainerStyle={styles.list}>
          {applications.length ? (
            applications.map((application) => (
              <Card key={application.applicationId} onPress={() => handleOpenDetail(application.jobId)}>
                <View style={styles.cardHeader}>
                  <Text style={styles.jobTitle} numberOfLines={1}>
                    {application.jobId}
                  </Text>
                  <Badge label={application.status} tone="brand" dot />
                </View>
              </Card>
            ))
          ) : (
            <EmptyState icon="briefcase-outline" title={t('jobLifecycle.empty')} />
          )}
          {applications.length ? pager : null}
        </ScrollView>
      ) : jobs.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title={uiCopy('ui.cf6d3726397')}
          hint={uiCopy('ui.c9ce2563abc')}
          action={<Button title={uiCopy('ui.c46140fa817')} variant="secondary" onPress={() => void jobsQuery.refetch()} />}
        />
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={(item) => item.jobId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={jobsQuery.isRefetching}
              onRefresh={() => void jobsQuery.refetch()}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => handleOpenDetail(item.jobId)}>
              <Card style={styles.jobCard}>
                <View style={styles.cardHeader}>
                  <Badge
                    label={item.executionType === 'DIGITAL' ? uiCopy('ui.c2bc355c8ad') : uiCopy('ui.c68afbf567e')}
                    tone={item.executionType === 'DIGITAL' ? 'digital' : 'onsite'}
                  />
                  <Badge
                    label={item.status === 'OPEN' ? uiCopy('ui.c042008c929') : (item.status ?? '')}
                    tone={item.status === 'OPEN' ? 'success' : 'neutral'}
                    dot
                  />
                </View>

                <Text style={styles.jobTitle} numberOfLines={2}>
                  {item.title}
                </Text>

                {item.description ? (
                  <Text style={styles.jobDesc} numberOfLines={2}>
                    {item.description}
                  </Text>
                ) : null}

                <View style={styles.cardFooter}>
                  <Text style={styles.budget}>
                    {item.budgetMin ? formatVnd(item.budgetMin) : uiCopy('ui.cb0db186616')}
                    {item.budgetMax && item.budgetMax !== item.budgetMin ? ` - ${formatVnd(item.budgetMax)}` : ''}
                  </Text>
                  <Text style={styles.appCount}>
                    {item.applicationCount ?? 0} {uiCopy('ui.c555e43e064')}
                  </Text>
                </View>
              </Card>
            </Pressable>
          )}
          ListFooterComponent={totalPages > 1 ? pager : null}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.card,
    padding: spacing.lg,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: font.hero - 2, letterSpacing: -0.3, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  content: { padding: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.md },
  jobCard: { gap: spacing.xs + 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  jobTitle: { fontFamily: fonts.bold, fontSize: font.body + 1, color: colors.text, flexShrink: 1 },
  jobDesc: { fontFamily: fonts.regular, fontSize: font.small + 1, color: colors.textSecondary, lineHeight: 19 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  budget: { fontFamily: fonts.bold, fontSize: font.body, color: colors.text, fontVariant: ['tabular-nums'] },
  appCount: { fontFamily: fonts.medium, fontSize: font.small, color: colors.muted },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.md },
  pageText: { fontFamily: fonts.semibold, fontSize: font.small + 1, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
}));
