import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { jobApi, type ApplicationDto, type JobExecutionType, type JobSummaryDto } from '@/api/jobApi';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { useT , useT as useUiCopy } from '@/i18n';
import { qk } from '@/api/queryKeys';
import { formatVnd } from '@/lib/format';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, font, makeStyles, radius, SkeletonList, spacing, TextField } from '@/ui';

export function JobListScreen({
  onSelectJob,
  onCreateJob,
}: {
  onSelectJob?: (jobId: string) => void;
  onCreateJob?: () => void;
} = {}) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const router = useRouter();
  const { claims } = useAuth();
  const t = useT();
  const [mode, setMode] = React.useState<'all' | 'mine' | 'applied'>('all');
  const [page, setPage] = React.useState(0);

  const [keyword, setKeyword] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<JobExecutionType | 'ALL'>('ALL');

  const jobsQuery = useQuery({
    queryKey: [...qk.jobs({ keyword: keyword.trim() || undefined, executionType: typeFilter !== 'ALL' ? typeFilter : undefined }), mode, page, claims?.userId],
    queryFn: async (): Promise<{ jobs: JobSummaryDto[]; applications: ApplicationDto[]; totalPages: number }> => {
      if (mode === 'applied') {
        const res = await jobApi.getMyApplications({ page, size: 20 });
        return { jobs: [], applications: res.result?.data ?? [], totalPages: res.result?.totalPages ?? 1 };
      }
      const res = mode === 'mine' ? await jobApi.getMyJobs({ page, size: 20 }) : await jobApi.searchJobs({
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
    if (onSelectJob) {
      onSelectJob(jobId);
    } else {
      router.push(`/jobs/${jobId}` as any);
    }
  };

  const handleCreateJob = () => {
    if (onCreateJob) {
      onCreateJob();
    } else {
      router.push('/jobs/new' as any);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{uiCopy('ui.c414a327a66')}</Text>
          <Button
            title={uiCopy('ui.c166379a7d9')}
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

        <View style={styles.chipRow}>
          <Chip label={t('jobLifecycle.all')} selected={mode === 'all'} onPress={() => {setMode('all');setPage(0);}} />
          {hasRole(claims, 'CLIENT') ? <Chip label={t('jobLifecycle.mine')} selected={mode === 'mine'} onPress={() => {setMode('mine');setPage(0);}} /> : null}
          {hasRole(claims, 'PROVIDER') ? <Chip label={t('jobLifecycle.applied')} selected={mode === 'applied'} onPress={() => {setMode('applied');setPage(0);}} /> : null}
        </View>
        {mode === 'all' ? <View style={styles.chipRow}>
          <Chip label={uiCopy('ui.c49c73a3150')} selected={typeFilter === 'ALL'} onPress={() => setTypeFilter('ALL')} />
          <Chip label={uiCopy('ui.c2bc355c8ad')} selected={typeFilter === 'DIGITAL'} onPress={() => setTypeFilter('DIGITAL')} />
          <Chip label={uiCopy('ui.c68afbf567e')} selected={typeFilter === 'ONSITE'} onPress={() => setTypeFilter('ONSITE')} />
        </View> : null}
      </View>

      {jobsQuery.isPending ? (
        <View style={styles.content}>
          <SkeletonList count={4} />
        </View>
      ) : jobsQuery.isError ? (
        <ErrorState
          message={uiCopy('ui.c17714b02ac')}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : mode === 'applied' ? <View style={styles.content}>
        {applications.length ? applications.map(application => <Button key={application.applicationId}
          title={`${application.jobId} · ${application.status}`} onPress={() => handleOpenDetail(application.jobId)} />)
          : <EmptyState title={t('jobLifecycle.empty')} />}
        <View style={styles.chipRow}><Button title={t('jobLifecycle.previous')} disabled={page === 0} onPress={() => setPage(v => v - 1)} />
          <Text>{page + 1}/{totalPages}</Text><Button title={t('jobLifecycle.next')} disabled={page + 1 >= totalPages} onPress={() => setPage(v => v + 1)} /></View>
      </View> : jobs.length === 0 ? (
        <EmptyState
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
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => handleOpenDetail(item.jobId)}
            >
              <Card style={styles.jobCard}>
                <View style={styles.cardHeader}>
                  <Badge
                    label={item.executionType === 'DIGITAL' ? uiCopy('ui.c2bc355c8ad') : uiCopy('ui.c68afbf567e')}
                    tone={item.executionType === 'DIGITAL' ? 'info' : 'warning'}
                  />
                  <Text style={styles.statusLabel}>
                    {item.status === 'OPEN' ? uiCopy('ui.c042008c929') : item.status}
                  </Text>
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
                    {item.applicationCount ?? 0} {" "}{uiCopy('ui.c555e43e064')}</Text>
                </View>
              </Card>
            </Pressable>
          )}
          ListFooterComponent={<View style={styles.chipRow}><Button title={t('jobLifecycle.previous')} disabled={page === 0} onPress={() => setPage(v => v - 1)} />
            <Text>{page + 1}/{totalPages}</Text><Button title={t('jobLifecycle.next')} disabled={page + 1 >= totalPages} onPress={() => setPage(v => v + 1)} /></View>}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { padding: spacing.md, gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: font.title, fontWeight: '700', color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  content: { padding: spacing.md },
  list: { padding: spacing.md, gap: spacing.sm },
  jobCard: { gap: spacing.xs, borderRadius: radius.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusLabel: { fontSize: font.small - 1, color: colors.muted, fontWeight: '600' },
  jobTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  jobDesc: { fontSize: font.small, color: colors.muted, lineHeight: 18 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xs },
  budget: { fontSize: font.body, fontWeight: '700', color: colors.primary },
  appCount: { fontSize: font.small, color: colors.muted },
}));
