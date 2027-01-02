import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import { catalogApi } from '@/api/catalogApi';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { formatVnd } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, font, fonts, makeStyles, Screen, SkeletonList, spacing, TextField, useColors } from '@/ui';

export function SaveServiceButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const t = useT();
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { status, claims } = useAuth();
  const client = useQueryClient();
  const key = ['savedService', claims?.userId, id];
  const saved = useQuery({
    queryKey: key,
    enabled: status === 'signedIn',
    queryFn: async () => (await catalogApi.isSaved(id)).result,
  });
  const toggle = useMutation({
    mutationFn: async () => {
      const target = !saved.data;
      const r = await catalogApi.saveService(id, target);
      if (r.result !== target) throw new Error(t('catalogExtras.saveFailed'));
      return r.result;
    },
    onSuccess: (result) => {
      client.setQueryData(key, result);
      void client.invalidateQueries({ queryKey: ['savedServices'] });
    },
  });

  const handlePress = () => {
    if (status !== 'signedIn') {
      router.push({ pathname: '/auth/login', params: { redirect: `/service/${id}` } });
    } else {
      toggle.mutate();
    }
  };

  if (compact) {
    const isSaved = Boolean(saved.data);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(isSaved ? 'catalogExtras.unsave' : 'catalogExtras.saveService')}
        disabled={(status === 'signedIn' && (saved.isPending || saved.isError)) || toggle.isPending}
        onPress={handlePress}
        style={[styles.heartBtn, isSaved && styles.heartBtnActive]}>
        <Ionicons name={isSaved ? 'heart' : 'heart-outline'} size={20} color={isSaved ? colors.danger : colors.text} />
      </Pressable>
    );
  }

  return (
    <View style={styles.saveWrap}>
      <Button
        title={t(saved.data ? 'catalogExtras.unsave' : 'catalogExtras.saveService')}
        disabled={status === 'signedIn' && (saved.isPending || saved.isError)}
        loading={toggle.isPending}
        variant="secondary"
        leftIcon={<Ionicons name={saved.data ? 'heart' : 'heart-outline'} size={16} color={saved.data ? colors.danger : colors.text} />}
        onPress={handlePress}
      />
      {saved.isError || toggle.isError ? (
        <ErrorState message={errorMessage(saved.error ?? toggle.error)} onRetry={() => void saved.refetch()} />
      ) : null}
    </View>
  );
}

export function CatalogFaqEditor({ id }: { id: string }) {
  const t = useT();
  const styles = useStyles();
  const client = useQueryClient();
  const { claims } = useAuth();
  const key = ['serviceFaqs', claims?.userId, id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await catalogApi.getFaqs(id)).result });
  const [draft, setDraft] = React.useState<{ question: string; answer: string }[] | null>(null);
  const rows = draft ?? query.data;
  const save = useMutation({
    mutationFn: async () => (await catalogApi.saveFaqs(id, rows!)).result,
    onSuccess: (result) => {
      client.setQueryData(key, result);
      setDraft(null);
      void client.invalidateQueries({ queryKey: ['service'] });
    },
  });
  const edit = (i: number, field: 'question' | 'answer', value: string) =>
    setDraft(rows!.map((r, n) => (n === i ? { ...r, [field]: value } : r)));

  return (
    <Card>
      <Text style={styles.sectionTitle}>{t('catalogExtras.faqs')}</Text>
      {query.isPending ? <SkeletonList count={1} /> : null}
      {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
      {rows?.map((row, i) => (
        <View key={i} style={styles.faqItem}>
          <TextField label={t('catalogExtras.question')} value={row.question} maxLength={255} editable={!save.isPending} onChangeText={(value) => edit(i, 'question', value)} />
          <TextField label={t('catalogExtras.answer')} value={row.answer} maxLength={5000} multiline editable={!save.isPending} onChangeText={(value) => edit(i, 'answer', value)} />
          <Button title={t('catalogExtras.remove')} variant="secondary" disabled={save.isPending} onPress={() => setDraft(rows.filter((_, n) => n !== i))} />
        </View>
      ))}
      {save.isError ? <Text accessibilityRole="alert" style={styles.errText}>{errorMessage(save.error)}</Text> : null}
      <Button title={t('catalogExtras.add')} variant="secondary" disabled={!rows || rows.length >= 20 || save.isPending} onPress={() => setDraft([...rows!, { question: '', answer: '' }])} />
      <Button title={t('catalogExtras.save')} loading={save.isPending} disabled={!rows || rows.some((row) => !row.question.trim() || !row.answer.trim())} onPress={() => save.mutate()} />
    </Card>
  );
}

export function SavedServicesScreen() {
  const t = useT();
  const styles = useStyles();
  const { status, claims } = useAuth();
  const router = useRouter();
  const list = useInfiniteQuery({
    queryKey: ['savedServices', claims?.userId],
    enabled: status === 'signedIn',
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => (await catalogApi.getSavedServices(pageParam)).result,
    getNextPageParam: (last, pages) => (pages.length < (last.totalPages ?? 0) ? pages.length : undefined),
  });
  if (status !== 'signedIn') return <LoginRequired />;
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <Screen onRefresh={() => void list.refetch()} refreshing={list.isRefetching}>
      <Text style={styles.pageTitle}>{t('catalogExtras.wishlist')}</Text>
      {list.isPending ? <SkeletonList count={3} height={96} /> : null}
      {list.isError ? <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} /> : null}
      {!list.isPending && !list.isError && items.length === 0 ? (
        <EmptyState icon="heart-outline" title={t('catalogExtras.empty')} />
      ) : null}
      {items.map((row) => (
        <Card
          key={row.serviceId}
          onPress={() => router.push({ pathname: '/service/[id]', params: { id: row.serviceId } })}>
          <View style={styles.savedRow}>
            <View style={styles.savedBody}>
              <Badge
                label={row.executionType === 'ONSITE' ? t('serviceCardView.tai_nha') : 'Online'}
                tone={row.executionType === 'ONSITE' ? 'onsite' : 'digital'}
              />
              <Text style={styles.savedTitle} numberOfLines={2}>{row.title}</Text>
              <Text style={styles.savedPrice}>{formatVnd(Number(row.basePrice ?? 0))}</Text>
            </View>
            <SaveServiceButton id={row.serviceId} compact />
          </View>
        </Card>
      ))}
      {list.hasNextPage ? (
        <Button title={t('catalogExtras.next')} variant="secondary" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  saveWrap: { gap: spacing.xs },
  heartBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtnActive: {
    borderColor: colors.dangerBg,
    backgroundColor: colors.dangerBg,
  },
  pageTitle: { fontFamily: fonts.bold, fontSize: font.hero, color: colors.text },
  sectionTitle: { fontFamily: fonts.bold, fontSize: font.title, color: colors.text },
  faqItem: { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  errText: { fontFamily: fonts.medium, fontSize: font.small + 1, color: colors.danger },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  savedBody: { flex: 1, gap: 6 },
  savedTitle: { fontFamily: fonts.semibold, fontSize: font.body, color: colors.text },
  savedPrice: { fontFamily: fonts.bold, fontSize: font.body, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
}));
