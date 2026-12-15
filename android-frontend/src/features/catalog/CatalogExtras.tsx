import * as React from 'react';
import { Text, View } from 'react-native';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { catalogApi } from '@/api/catalogApi';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';
import { Button, Card, ErrorState, Screen, SkeletonList, TextField } from '@/ui';

export function SaveServiceButton({ id }: { id: string }) {
  const t = useT(); const router = useRouter(); const { status, claims } = useAuth(); const client = useQueryClient();
  const key = ['savedService', claims?.userId, id];
  const saved = useQuery({ queryKey: key, enabled: status === 'signedIn', queryFn: async () => (await catalogApi.isSaved(id)).result });
  const toggle = useMutation({ mutationFn: async () => {
    const target = !saved.data; const r = await catalogApi.saveService(id, target);
    if (r.result !== target) throw new Error(t('catalogExtras.saveFailed'));
    return r.result;
  }, onSuccess: result => { client.setQueryData(key, result); void client.invalidateQueries({ queryKey: ['savedServices'] }); } });
  return <View><Button title={t(saved.data ? 'catalogExtras.unsave' : 'catalogExtras.saveService')} disabled={status === 'signedIn' && (saved.isPending || saved.isError)} loading={toggle.isPending} variant="secondary" onPress={() => status !== 'signedIn' ? router.push({ pathname: '/auth/login', params: { redirect: `/service/${id}` } }) : toggle.mutate()} />
    {saved.isError || toggle.isError ? <ErrorState message={errorMessage(saved.error ?? toggle.error)} onRetry={() => void saved.refetch()} /> : null}</View>;
}

export function CatalogFaqEditor({ id }: { id: string }) {
  const t = useT(); const client = useQueryClient(); const { claims } = useAuth(); const key = ['serviceFaqs', claims?.userId, id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await catalogApi.getFaqs(id)).result });
  const [draft, setDraft] = React.useState<{ question: string; answer: string }[] | null>(null);
  const rows = draft ?? query.data;
  const save = useMutation({ mutationFn: async () => (await catalogApi.saveFaqs(id, rows!)).result,
    onSuccess: result => { client.setQueryData(key, result); setDraft(null); void client.invalidateQueries({ queryKey: ['service'] }); } });
  const edit = (i: number, field: 'question' | 'answer', value: string) => setDraft(rows!.map((r, n) => n === i ? { ...r, [field]: value } : r));
  return <Card><Text>{t('catalogExtras.faqs')}</Text>{query.isPending ? <SkeletonList count={1} /> : null}
    {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
    {rows?.map((row, i) => <View key={i}><TextField label={t('catalogExtras.question')} value={row.question} maxLength={255} editable={!save.isPending} onChangeText={value => edit(i, 'question', value)} />
      <TextField label={t('catalogExtras.answer')} value={row.answer} maxLength={5000} multiline editable={!save.isPending} onChangeText={value => edit(i, 'answer', value)} />
      <Button title={t('catalogExtras.remove')} variant="secondary" disabled={save.isPending} onPress={() => setDraft(rows.filter((_, n) => n !== i))} /></View>)}
    {save.isError ? <Text accessibilityRole="alert">{errorMessage(save.error)}</Text> : null}
    <Button title={t('catalogExtras.add')} variant="secondary" disabled={!rows || rows.length >= 20 || save.isPending} onPress={() => setDraft([...rows!, { question: '', answer: '' }])} />
    <Button title={t('catalogExtras.save')} loading={save.isPending} disabled={!rows || rows.some(row => !row.question.trim() || !row.answer.trim())} onPress={() => save.mutate()} />
  </Card>;
}

export function SavedServicesScreen() {
  const t = useT(); const { status, claims } = useAuth(); const router = useRouter();
  const list = useInfiniteQuery({ queryKey: ['savedServices', claims?.userId], enabled: status === 'signedIn', initialPageParam: 0,
    queryFn: async ({ pageParam }) => (await catalogApi.getSavedServices(pageParam)).result,
    getNextPageParam: (last, pages) => pages.length < (last.totalPages ?? 0) ? pages.length : undefined });
  if (status !== 'signedIn') return <LoginRequired />;
  return <Screen onRefresh={() => void list.refetch()} refreshing={list.isRefetching}><Text>{t('catalogExtras.wishlist')}</Text>
    {list.isPending ? <SkeletonList count={3} /> : null}
    {list.isError ? <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} /> : null}
    {list.data?.pages.every(p => !p.data.length) ? <Text>{t('catalogExtras.empty')}</Text> : null}
    {list.data?.pages.flatMap(p => p.data).map(row => <Card key={row.serviceId}><Button title={row.title} variant="secondary" onPress={() => router.push({ pathname: '/service/[id]', params: { id: row.serviceId } })} /><SaveServiceButton id={row.serviceId} /></Card>)}
    {list.hasNextPage ? <Button title={t('catalogExtras.next')} loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} /> : null}
  </Screen>;
}
