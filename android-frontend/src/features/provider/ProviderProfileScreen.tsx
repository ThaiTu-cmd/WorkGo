import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Text, View } from 'react-native';

import { pageItems, toServiceCard } from '@/api/adapters';
import { authApi } from '@/api/authApi';
import { catalogApi } from '@/api/catalogApi';
import { errorMessage } from '@/api/errors';
import { providerApi, type PortfolioItemDto } from '@/api/providerApi';
import { reviewApi } from '@/api/reviewApi';
import { trustApi } from '@/api/trustApi';
import type { ServiceDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { ServiceCardView } from '@/features/catalog/ServiceCardView';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { useT } from '@/i18n';
import { resolveMediaUrl } from '@/lib/env';
import { Avatar, Badge, Button, Card, ErrorState, font, fonts, makeStyles, radius, Screen, SkeletonList, spacing, useColors } from '@/ui';

function cap(score: number, isNew: boolean): number {
  if (isNew && score >= 80) return 1;
  return score >= 80 ? 5 : score >= 60 ? 3 : score >= 40 ? 2 : score >= 20 ? 1 : 0;
}

function images(item: PortfolioItemDto): string[] {
  const urls = item.coverUrl ? [item.coverUrl] : [];
  try {
    const parsed: unknown = JSON.parse(item.mediaUrlsJson ?? '[]');
    if (Array.isArray(parsed)) urls.push(...parsed.filter((url): url is string => typeof url === 'string'));
  } catch { /* Ignore an invalid historical media list. */ }
  return [...new Set(urls)];
}

function ReviewerName({ id }: { id: string }) {
  const t = useT();
  const styles = useStyles();
  const reviewer = useQuery({ queryKey: ['publicUser', id], enabled: !!id,
    queryFn: async () => (await authApi.getPublicUserProfile(id)).result });
  return <Text style={styles.reviewerName}>{[reviewer.data?.firstName, reviewer.data?.lastName].filter(Boolean).join(' ') || reviewer.data?.userName || t('providerProfile.reviewer')}</Text>;
}

export function ProviderProfileScreen({ providerId }: { providerId: string }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const { status } = useAuth();
  const [page, setPage] = React.useState(0);
  const profile = useQuery({ queryKey: ['providerProfile', providerId], enabled: !!providerId,
    queryFn: async () => (await providerApi.getProvider(providerId)).result });
  const services = useQuery({ queryKey: ['providerServices', providerId], enabled: !!providerId,
    queryFn: async () => pageItems<ServiceDto>(await catalogApi.listServices({ providerId, size: 50 })) });
  const reviews = useQuery({ queryKey: ['providerReviews', providerId, page], enabled: !!providerId,
    queryFn: async () => (await reviewApi.getProviderReviews(providerId, page, 10)).result });
  const reputation = useQuery({ queryKey: ['providerReputation', providerId], enabled: !!providerId,
    queryFn: async () => (await trustApi.getProviderReputation(providerId)).result });
  const skills = useQuery({ queryKey: ['providerSkills', providerId], enabled: !!providerId,
    queryFn: async () => (await providerApi.getProviderSkills(providerId)).result });
  const portfolio = useQuery({ queryKey: ['providerPortfolio', providerId], enabled: !!providerId,
    queryFn: async () => (await providerApi.getPortfolio(providerId)).result });
  if (profile.isPending) return <Screen><SkeletonList count={2} height={90} /></Screen>;
  if (profile.isError || !profile.data) return <Screen><ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} /></Screen>;
  const provider = profile.data;
  let certifications: string[] = [];
  try {
    const value: unknown = JSON.parse(provider.certificationsJson ?? '[]');
    if (Array.isArray(value)) certifications = value.filter((item): item is string => typeof item === 'string');
  } catch { /* Ignore an invalid historical value. */ }
  const reviewRows = reviews.data?.reviews?.data ?? [];
  const score = reputation.data?.score;
  const isNew = (provider.completedOrderCount ?? 0) < 3;

  return <Screen onRefresh={() => { void profile.refetch(); void services.refetch(); void reviews.refetch();
    void reputation.refetch(); void skills.refetch(); void portfolio.refetch(); }}
    refreshing={profile.isRefetching || services.isRefetching || reviews.isRefetching}>
    <Card>
      {provider.coverUrl ? <Image source={{ uri: resolveMediaUrl(provider.coverUrl) }} style={styles.cover} /> : null}
      <View style={styles.hero}><Avatar name={provider.businessName ?? '?'} uri={provider.avatarUrl} size={72} />
        <View style={styles.heroText}><Text style={styles.title}>{provider.businessName}</Text>
          {provider.headline ? <Text style={styles.muted}>{provider.headline}</Text> : null}</View></View>
      <View style={styles.row}>
        {provider.verificationStatus === 'VERIFIED' ? <Badge label={t('providerProfile.verified')} tone="success" /> : null}
        <Badge label={(provider.acceptingOrders ?? provider.isAcceptingOrders) ? t('providerProfile.accepting') : t('providerProfile.paused')}
          tone={(provider.acceptingOrders ?? provider.isAcceptingOrders) ? 'success' : 'neutral'} />
        {isNew ? <Badge label={t('providerProfile.new')} tone="info" /> : null}
      </View>
      <Text style={styles.meta}>{t('providerProfile.rating', { p0: String(reviews.data?.ratingAvg ?? provider.ratingAvg ?? 0), p1: String(reviews.data?.ratingCount ?? provider.ratingCount ?? 0) })}</Text>
      <Text style={styles.meta}>{t('providerProfile.completed', { p0: String(provider.completedOrderCount ?? 0) })}</Text>
      {score !== undefined ? <Text style={styles.meta}>{t('providerProfile.score', { p0: String(score), p1: String(cap(score, isNew)) })}</Text> : null}
      {score !== undefined && isNew ? <Text style={styles.muted}>{t('providerProfile.new_caveat')}</Text> : null}
      {provider.yearsOfExperience != null ? <Text style={styles.body}>{t('providerProfile.experience', { p0: String(provider.yearsOfExperience) })}</Text> : null}
      {provider.serviceArea ? <Text style={styles.body}>{t('providerProfile.area', { p0: provider.serviceArea })}</Text> : null}
      {provider.bio ? <Text style={styles.body}>{provider.bio}</Text> : null}
      {provider.languages ? <Text style={styles.body}>{t('providerProfile.languages', { p0: provider.languages })}</Text> : null}
      {provider.workingHours ? <Text style={styles.body}>{t('providerProfile.hours', { p0: provider.workingHours })}</Text> : null}
      {provider.userId ? <Button title={t('chat.nhan_tin')} onPress={() => status === 'signedIn' ? router.push({ pathname: '/chat/[id]',
        params: { participantId: provider.userId!, participantName: provider.businessName ?? '', contextType: 'GENERAL' } }) : router.push('/auth/login')} /> : null}
    </Card>
    {provider.userId ? <ReportTargetCard targetType="USER" targetId={provider.userId} /> : null}
    {skills.isError ? <ErrorState message={errorMessage(skills.error)} onRetry={() => void skills.refetch()} /> : null}
    {(skills.data?.length ?? 0) > 0 ? <Card><Text style={styles.section}>{t('providerProfile.skills')}</Text>
      <Text style={styles.body}>{skills.data?.map((skill) => `${skill.name} (${skill.level})`).join(' · ')}</Text></Card> : null}
    {certifications.length ? <Card><Text style={styles.section}>{t('providerProfile.certifications')}</Text>
      {certifications.map((name, index) => <Text key={`${name}-${index}`} style={styles.body}>{name}</Text>)}</Card> : null}
    <Text style={styles.section}>{t('providerProfile.portfolio')}</Text>
    {portfolio.isError ? <ErrorState message={errorMessage(portfolio.error)} onRetry={() => void portfolio.refetch()} /> : null}
    {(portfolio.data ?? []).filter((item) => item.status === 'PUBLISHED').map((item) => <Card key={item.portfolioItemId}>
      <Text style={styles.section}>{item.title}</Text>{item.description ? <Text style={styles.body}>{item.description}</Text> : null}
      <View style={styles.row}>{images(item).map((url) => <Image key={url} source={{ uri: resolveMediaUrl(url) }} style={styles.portfolioImage} contentFit="cover" />)}</View>
    </Card>)}
    <Text style={styles.section}>{t('providerProfile.services')}</Text>
    {services.isError ? <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} /> : null}
    {(services.data ?? []).map((item) => <ServiceCardView key={item.serviceId} service={toServiceCard(item, { provider })}
      onPress={() => router.push({ pathname: '/service/[id]', params: { id: item.serviceId } })} />)}
    {!services.isPending && !services.isError && !services.data?.length ? <Text style={styles.muted}>{t('providerProfile.no_services')}</Text> : null}
    <Text style={styles.section}>{t('providerProfile.reviews')}</Text>
    {reviews.isError ? <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} /> : null}
    {reviewRows.map((row) => <Card key={row.reviewId}>
      <View style={styles.stars}>{[1, 2, 3, 4, 5].map((s) => <Ionicons key={s} name={s <= row.rating ? 'star' : 'star-outline'} size={15} color={colors.star} />)}</View>
      <ReviewerName id={row.reviewerId} />{row.comment ? <Text style={styles.body}>{row.comment}</Text> : null}</Card>)}
    {!reviews.isPending && !reviews.isError && !reviewRows.length ? <Text style={styles.muted}>{t('providerProfile.no_reviews')}</Text> : null}
    <View style={styles.row}>
      {page > 0 ? <Button title={t('providerProfile.previous')} variant="secondary" onPress={() => setPage(page - 1)} /> : null}
      {page + 1 < (reviews.data?.reviews?.totalPages ?? 0) ? <Button title={t('providerProfile.next')} variant="secondary" onPress={() => setPage(page + 1)} /> : null}
    </View>
  </Screen>;
}

const useStyles = makeStyles((colors) => ({
  cover: { height: 150, width: '100%' as const, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  portfolioImage: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroText: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stars: { flexDirection: 'row', gap: 2 },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 20, lineHeight: 28 },
  section: { color: colors.text, fontFamily: fonts.bold, fontSize: font.body + 1, lineHeight: 24 },
  reviewerName: { color: colors.text, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  meta: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, lineHeight: 21, fontVariant: ['tabular-nums'] },
  body: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  muted: { color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 20 },
}));
