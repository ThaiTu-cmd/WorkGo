import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Alert, Text, View } from 'react-native';

import { authApi } from '@/api/authApi';
import { errorMessage } from '@/api/errors';
import { providerApi, type PortfolioBody, type PortfolioItemDto } from '@/api/providerApi';
import type { ProviderProfileDto } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { useT , useT as useUiCopy } from '@/i18n';
import { pickImage } from '@/lib/image';
import { resolveMediaUrl } from '@/lib/env';
import { Button, Card, ErrorState, font, fonts, makeStyles, radius, Screen, SkeletonList, spacing, TextField } from '@/ui';

type Draft = {
  businessName: string; bio: string; headline: string; serviceArea: string;
  yearsOfExperience: string; languages: string; workingHours: string; certifications: string;
  accepting: boolean; coverUrl: string;
};

function initialDraft(profile: ProviderProfileDto): Draft {
  let certifications = '';
  try { const parsed: unknown = JSON.parse(profile.certificationsJson ?? '[]');
    if (Array.isArray(parsed)) certifications = parsed.filter((v): v is string => typeof v === 'string').join('\n');
  } catch { /* Historical invalid JSON is treated as empty. */ }
  return { businessName: profile.businessName ?? '', bio: profile.bio ?? '', headline: profile.headline ?? '',
    serviceArea: profile.serviceArea ?? '', yearsOfExperience: String(profile.yearsOfExperience ?? ''),
    languages: profile.languages ?? '', workingHours: profile.workingHours ?? '', certifications,
    accepting: Boolean(profile.acceptingOrders ?? profile.isAcceptingOrders), coverUrl: profile.coverUrl ?? '' };
}

export function ProviderEditProfileScreen() {
  const signedIn = useRequireAuth();
  const profile = useQuery({ queryKey: ['providerProfileEdit'], enabled: signedIn,
    queryFn: async () => (await providerApi.getMyProfile()).result });
  if (!signedIn) return <LoginRequired />;
  if (profile.isPending) return <Screen><SkeletonList count={4} /></Screen>;
  if (profile.isError || !profile.data) return <Screen><ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} /></Screen>;
  return <Editor key={profile.data.providerProfileId} profile={profile.data} />;
}

function Editor({ profile }: { profile: ProviderProfileDto }) {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [draft, setDraft] = React.useState(() => initialDraft(profile));
  const [coverUri, setCoverUri] = React.useState<string | null>(null);
  const [selectedSkillIds, setSelectedSkillIds] = React.useState<string[] | null>(null);
  const [portfolioTitle, setPortfolioTitle] = React.useState('');
  const [portfolioDescription, setPortfolioDescription] = React.useState('');
  const [portfolioImage, setPortfolioImage] = React.useState<string | null>(null);
  const [portfolioMediaUris, setPortfolioMediaUris] = React.useState<string[]>([]);
  const [portfolioMediaUrls, setPortfolioMediaUrls] = React.useState<string[]>([]);
  const [projectUrl, setProjectUrl] = React.useState('');
  const [completedDate, setCompletedDate] = React.useState('');
  const [portfolioStatus, setPortfolioStatus] = React.useState<'DRAFT' | 'PUBLISHED'>('PUBLISHED');
  const [editingItem, setEditingItem] = React.useState<PortfolioItemDto | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const skills = useQuery({ queryKey: ['skills'], queryFn: async () => (await providerApi.getSkills()).result });
  const mySkills = useQuery({ queryKey: ['providerSkills', profile.providerProfileId],
    queryFn: async () => (await providerApi.getProviderSkills(profile.providerProfileId)).result });
  const portfolio = useQuery({ queryKey: ['myPortfolio'], queryFn: async () => (await providerApi.getMyPortfolio()).result });
  const selectedSkills = selectedSkillIds ?? mySkills.data?.map((row) => row.skillId) ?? [];
  const set = (key: keyof Draft, value: string | boolean) => setDraft((old) => ({ ...old, [key]: value }));
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(t('providerEdit.saved')); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };
  const upload = async (uri: string, context: 'PROVIDER_COVER' | 'PORTFOLIO_MEDIA') => {
    const response = await authApi.uploadProfileMedia(uri, context);
    const url = response.result?.url;
    if (response.code !== 1000 || !url || !/^\/api\/v1\/identity\/profile-media\/[0-9a-f-]+\/content$/i.test(url))
      throw new Error(t('profileScreen.tai_anh_that_bai'));
    return url;
  };
  const choose = async (kind: 'cover' | 'portfolio' | 'portfolioMedia') => {
    try { const picked = await pickImage('library'); if (picked) {
      if (kind === 'cover') setCoverUri(picked.uri);
      else if (kind === 'portfolio') setPortfolioImage(picked.uri);
      else if (portfolioMediaUrls.length + portfolioMediaUris.length < 8) setPortfolioMediaUris((old) => [...old, picked.uri]);
    } }
    catch (err) { setError(errorMessage(err)); }
  };
  const saveProfile = () => void run(async () => {
    const years = draft.yearsOfExperience.trim() ? Number(draft.yearsOfExperience) : undefined;
    if (years !== undefined && (!Number.isInteger(years) || years < 0 || years > 80)) throw new Error(t('providerEdit.invalidYears'));
    const coverUrl = coverUri ? await upload(coverUri, 'PROVIDER_COVER') : draft.coverUrl || undefined;
    await providerApi.updateMyProfile({ businessName: draft.businessName.trim(), bio: draft.bio.trim(),
      headline: draft.headline.trim(), coverUrl, serviceArea: draft.serviceArea.trim(),
      yearsOfExperience: years, languages: draft.languages.trim(), workingHours: draft.workingHours.trim(),
      certificationsJson: JSON.stringify(draft.certifications.split('\n').map((s) => s.trim()).filter(Boolean)),
      isAcceptingOrders: draft.accepting });
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['providerProfile', profile.providerProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['providerProfileEdit'] })]);
  });
  const saveSkills = () => void run(async () => {
    await providerApi.saveMySkills(selectedSkills.map((skillId) => ({ skillId, level: 'INTERMEDIATE' })));
    await queryClient.invalidateQueries({ queryKey: ['providerSkills', profile.providerProfileId] });
  });
  const savePortfolio = () => void run(async () => {
    if (!portfolioTitle.trim()) throw new Error(t('providerEdit.titleRequired'));
    if (projectUrl.trim() && !/^https?:\/\/\S+$/i.test(projectUrl.trim())) throw new Error(t('providerEdit.invalidUrl'));
    if (completedDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(completedDate.trim())) throw new Error(t('providerEdit.invalidDate'));
    const coverUrl = portfolioImage ? await upload(portfolioImage, 'PORTFOLIO_MEDIA') : editingItem?.coverUrl ?? undefined;
    const newMediaUrls = await Promise.all(portfolioMediaUris.map((uri) => upload(uri, 'PORTFOLIO_MEDIA')));
    const body: PortfolioBody = { title: portfolioTitle.trim(), description: portfolioDescription.trim(),
      coverUrl, mediaUrls: [...portfolioMediaUrls, ...newMediaUrls], status: portfolioStatus,
      projectUrl: projectUrl.trim() || null, completedDate: completedDate.trim() || null };
    if (editingItem) await providerApi.updatePortfolio(editingItem.portfolioItemId, body);
    else await providerApi.createPortfolio(body);
    setEditingItem(null); setPortfolioTitle(''); setPortfolioDescription(''); setPortfolioImage(null);
    setPortfolioMediaUris([]); setPortfolioMediaUrls([]); setProjectUrl(''); setCompletedDate(''); setPortfolioStatus('PUBLISHED');
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['myPortfolio'] }),
      queryClient.invalidateQueries({ queryKey: ['providerPortfolio', profile.providerProfileId] })]);
  });
  const deletePortfolio = (item: PortfolioItemDto) => Alert.alert(t('providerEdit.delete'), item.title, [
    { text: t('providerEdit.cancel'), style: 'cancel' },
    { text: t('providerEdit.delete'), style: 'destructive', onPress: () => void run(async () => {
      await providerApi.deletePortfolio(item.portfolioItemId);
      await queryClient.invalidateQueries({ queryKey: ['myPortfolio'] });
    }) },
  ]);
  return <Screen>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    <Card>
      <TextField label={t('providerEdit.name')} value={draft.businessName} onChangeText={(v) => set('businessName', v)} />
      <TextField label={t('providerEdit.headline')} value={draft.headline} onChangeText={(v) => set('headline', v)} />
      <TextField label={t('providerEdit.bio')} value={draft.bio} onChangeText={(v) => set('bio', v)} multiline />
      <TextField label={t('providerEdit.area')} value={draft.serviceArea} onChangeText={(v) => set('serviceArea', v)} />
      <TextField label={t('providerEdit.years')} value={draft.yearsOfExperience} keyboardType="number-pad" onChangeText={(v) => set('yearsOfExperience', v)} />
      <TextField label={t('providerEdit.languages')} value={draft.languages} onChangeText={(v) => set('languages', v)} />
      <TextField label={t('providerEdit.hours')} value={draft.workingHours} onChangeText={(v) => set('workingHours', v)} />
      <TextField label={t('providerEdit.certifications')} value={draft.certifications} onChangeText={(v) => set('certifications', v)} multiline />
      <Button title={t('providerEdit.cover')} variant="secondary" disabled={busy} onPress={() => void choose('cover')} />
      {coverUri || draft.coverUrl ? <Image source={{ uri: resolveMediaUrl(coverUri ?? draft.coverUrl) }} style={styles.coverPreview} contentFit="cover" /> : null}
      <Button title={draft.accepting ? t('providerEdit.accepting') : t('providerEdit.paused')}
        variant="secondary" disabled={busy} onPress={() => set('accepting', !draft.accepting)} />
      <Button title={t('providerEdit.saveProfile')} loading={busy} onPress={saveProfile} />
    </Card>
    <Card><Text style={styles.sectionTitle}>{t('providerEdit.skills')}</Text>
      {skills.isError || mySkills.isError ? <ErrorState message={errorMessage(skills.error ?? mySkills.error)} onRetry={() => { void skills.refetch(); void mySkills.refetch(); }} /> : null}
      {(skills.data ?? []).map((skill) => <Button key={skill.skillId} title={`${selectedSkills.includes(skill.skillId) ? '✓ ' : ''}${skill.name}`}
        variant="secondary" size="sm" disabled={busy} onPress={() => setSelectedSkillIds((old) => (old ?? selectedSkills).includes(skill.skillId)
          ? (old ?? selectedSkills).filter((id) => id !== skill.skillId) : (old ?? selectedSkills).length < 15 ? [...(old ?? selectedSkills), skill.skillId] : (old ?? selectedSkills))} />)}
      <Button title={t('providerEdit.saveSkills')} loading={busy} onPress={saveSkills} />
    </Card>
    <Card><Text style={styles.sectionTitle}>{t('providerEdit.portfolio')}</Text>
      {portfolio.isError ? <ErrorState message={errorMessage(portfolio.error)} onRetry={() => void portfolio.refetch()} /> : null}
      {(portfolio.data ?? []).map((item) => <View key={item.portfolioItemId} style={styles.portfolioRow}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        <Button title={t('providerEdit.edit')} variant="secondary" size="sm" onPress={() => {
          setEditingItem(item); setPortfolioTitle(item.title); setPortfolioDescription(item.description ?? ''); setPortfolioImage(null);
          setProjectUrl(item.projectUrl ?? ''); setCompletedDate(item.completedDate ?? ''); setPortfolioStatus(item.status);
          setPortfolioMediaUris([]);
          try { const parsed: unknown = JSON.parse(item.mediaUrlsJson ?? '[]');
            setPortfolioMediaUrls(Array.isArray(parsed) ? parsed.filter((url): url is string => typeof url === 'string') : []);
          } catch { setPortfolioMediaUrls([]); }
        }} />
        <Button title={t('providerEdit.delete')} variant="danger" size="sm" onPress={() => deletePortfolio(item)} />
      </View>)}
      <TextField label={t('providerEdit.portfolioTitle')} value={portfolioTitle} onChangeText={setPortfolioTitle} />
      <TextField label={t('providerEdit.portfolioDescription')} value={portfolioDescription} onChangeText={setPortfolioDescription} multiline />
      <TextField label={t('providerEdit.projectUrl')} value={projectUrl} autoCapitalize="none" onChangeText={setProjectUrl} />
      <TextField label={t('providerEdit.completedDate')} value={completedDate} placeholder={uiCopy('ui.c6c48580bf8')} onChangeText={setCompletedDate} />
      <Button title={portfolioStatus === 'PUBLISHED' ? t('providerEdit.published') : t('providerEdit.draft')}
        variant="secondary" onPress={() => setPortfolioStatus((old) => old === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')} />
      <Button title={t('providerEdit.portfolioImage')} variant="secondary" disabled={busy} onPress={() => void choose('portfolio')} />
      {portfolioImage || editingItem?.coverUrl ? <Image source={{ uri: resolveMediaUrl(portfolioImage ?? editingItem?.coverUrl) }} style={styles.thumbLg} contentFit="cover" /> : null}
      <Button title={t('providerEdit.addMedia')} variant="secondary" disabled={busy || portfolioMediaUrls.length + portfolioMediaUris.length >= 8}
        onPress={() => void choose('portfolioMedia')} />
      <Text style={styles.muted}>{t('providerEdit.mediaCount', { p0: String(portfolioMediaUrls.length + portfolioMediaUris.length) })}</Text>
      {portfolioMediaUrls.map((url) => <View key={url} style={styles.mediaRow}><Image source={{ uri: resolveMediaUrl(url) }} style={styles.thumbSm} contentFit="cover" />
        <Button title={t('providerEdit.removeMedia')} variant="secondary" size="sm"
          onPress={() => setPortfolioMediaUrls((old) => old.filter((item) => item !== url))} /></View>)}
      {portfolioMediaUris.map((uri) => <View key={uri} style={styles.mediaRow}><Image source={{ uri }} style={styles.thumbSm} contentFit="cover" />
        <Button title={t('providerEdit.removeSelected')} variant="secondary" size="sm"
          onPress={() => setPortfolioMediaUris((old) => old.filter((item) => item !== uri))} /></View>)}
      <Button title={editingItem ? t('providerEdit.saveItem') : t('providerEdit.addItem')} loading={busy}
        disabled={!editingItem && (portfolio.data?.length ?? 0) >= 12} onPress={savePortfolio} />
    </Card>
    <Button title={t('providerEdit.viewPublic')} variant="secondary" onPress={() => router.push({ pathname: '/provider/[id]', params: { id: profile.providerProfileId } })} />
  </Screen>;
}

const useStyles = makeStyles((colors) => ({
  sectionTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  notice: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.success },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  coverPreview: { width: '100%', height: 140, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  portfolioRow: { gap: spacing.xs, paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  mediaRow: { gap: spacing.xs, alignItems: 'flex-start' },
  thumbLg: { width: 110, height: 110, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  thumbSm: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
}));
