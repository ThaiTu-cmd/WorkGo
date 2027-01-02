import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { joinFullName } from '@/api/adapters';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { hasRole } from '@/auth/jwt';
import { useMe } from '@/features/account/hooks';
import { buildHomeRails } from '@/features/catalog/homeRails';
import { useCategories, useServices } from '@/features/catalog/hooks';
import { useActiveOrder } from '@/features/orders/hooks';
import { useT } from '@/i18n';
import { Button, ErrorState, font, fonts, makeStyles, radius, shadow, Skeleton, spacing, useColors } from '@/ui';

import { ActiveOrderCard } from './ActiveOrderCard';
import { CategoryGrid } from './CategoryGrid';
import { HERO_POSTER, homeTint, STEP_IMAGES } from './homeAssets';
import { HomeHeader } from './HomeHeader';
import { ProviderShortcuts } from './ProviderShortcuts';
import { ServiceRail } from './ServiceRail';

// Mirrors website-frontend HomePage.tsx rhythm:
// Header -> Hero poster panel -> Trust strip -> (Active Order / Provider shortcuts)
// -> Categories poster grid -> Popular Services rail -> How It Works -> Job Board -> CTA banner.
export function HomeScreen() {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const t = useT();
  const { status, claims } = useAuth();
  const signedIn = status === 'signedIn';
  const isProvider = hasRole(claims, 'PROVIDER');
  const services = useServices();
  const categories = useCategories();
  const me = useMe(signedIn);
  const activeOrder = useActiveOrder(signedIn);

  const rails = React.useMemo(() => buildHomeRails(services.data ?? []), [services.data]);
  const roots = categories.data?.roots ?? [];
  const name = signedIn ? joinFullName(me.data) || claims?.sub || null : null;

  const refresh = () => {
    void services.refetch();
    void categories.refetch();
    if (signedIn) void activeOrder.refetch();
  };

  const openSearch = () =>
    router.push({ pathname: '/explore', params: { focus: '1', t: String(Date.now()) } });

  const trustItems = [
    { icon: 'shield-checkmark-outline' as const, title: t('home.trustEscrowTitle'), text: t('home.trustEscrowText') },
    { icon: 'checkmark-circle-outline' as const, title: t('home.trustVerifiedTitle'), text: t('home.trustVerifiedText') },
    { icon: 'location-outline' as const, title: t('home.trustOnsiteTitle'), text: t('home.trustOnsiteText') },
  ];

  const steps = [
    { icon: 'search-outline' as const, title: t('home.step1Title'), text: t('home.step1Text') },
    { icon: 'chatbubble-ellipses-outline' as const, title: t('home.step2Title'), text: t('home.step2Text') },
    { icon: 'wallet-outline' as const, title: t('home.step3Title'), text: t('home.step3Text') },
    { icon: 'ribbon-outline' as const, title: t('home.step4Title'), text: t('home.step4Text') },
  ];

  return (
    <View style={styles.screen}>
      <HomeHeader name={name} />
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={services.isRefetching} onRefresh={refresh} tintColor={colors.primary} />
        }>
        {/* Hero poster panel */}
        <View style={styles.section}>
          <View style={styles.heroPanel}>
            <Image source={HERO_POSTER} style={styles.heroBg} contentFit="cover" accessibilityLabel="" />
            <View style={styles.heroShade} />
            <View style={styles.heroRingTop} />
            <View style={styles.heroRingBottom} />

            <View style={styles.heroContent}>
              <Text style={styles.heroTitle}>{t('home.heroTitle')}</Text>
              <Text style={styles.heroText}>{t('home.heroText')}</Text>

              <Pressable
                accessibilityRole="search"
                accessibilityLabel={t('home.searchPlaceholder')}
                onPress={openSearch}
                style={({ pressed }) => [styles.heroSearch, pressed && styles.pressed]}>
                <Text style={styles.heroSearchPlaceholder} numberOfLines={1}>
                  {t('home.searchPlaceholder')}
                </Text>
                <View style={styles.heroSearchBtn}>
                  <Ionicons name="search" size={18} color={colors.white} />
                </View>
              </Pressable>

              {roots.length > 0 ? (
                <View style={styles.heroChips}>
                  <Text style={styles.heroChipsLabel}>{t('home.popular')}</Text>
                  {roots.slice(0, 4).map((cat) => (
                    <Pressable
                      key={cat.categoryId}
                      accessibilityRole="button"
                      accessibilityLabel={cat.name}
                      onPress={() =>
                        router.push({ pathname: '/explore', params: { categoryId: cat.categoryId, t: String(Date.now()) } })
                      }
                      style={({ pressed }) => [styles.heroChip, pressed && styles.heroChipPressed]}>
                      <Text style={styles.heroChipText}>{cat.name}</Text>
                      <Ionicons name="arrow-forward" size={12} color={colors.white} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* Trust strip */}
        <View style={styles.trustSection}>
          {trustItems.map((item) => (
            <View key={item.title} style={styles.trustItem}>
              <View style={styles.trustIcon}>
                <Ionicons name={item.icon} size={20} color={colors.primaryDark} />
              </View>
              <View style={styles.trustCopy}>
                <Text style={styles.trustTitle}>{item.title}</Text>
                <Text style={styles.trustText}>{item.text}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Active order / Provider shortcuts for signed-in users */}
        {signedIn && activeOrder.data ? (
          <View style={styles.section}>
            <ActiveOrderCard order={activeOrder.data} />
          </View>
        ) : null}

        {isProvider ? (
          <View style={styles.section}>
            <ProviderShortcuts />
          </View>
        ) : null}

        {/* Categories poster grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.categoriesTitle')}</Text>
          {categories.isPending ? (
            <View style={styles.catSkeletonGrid}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={styles.catSkeletonItem}>
                  <Skeleton height={116} borderRadius={14} />
                </View>
              ))}
            </View>
          ) : (
            <CategoryGrid categories={roots} />
          )}
        </View>

        {/* Popular & category service rails */}
        {services.isPending ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('home.popularTitle')}</Text>
            <Skeleton height={240} borderRadius={16} />
          </View>
        ) : services.isError ? (
          <View style={styles.section}>
            <ErrorState message={errorMessage(services.error)} onRetry={refresh} />
          </View>
        ) : (
          rails.map((rail) => <ServiceRail key={rail.key} rail={rail} />)
        )}

        {/* How it works */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.howTitle')}</Text>
          <View style={styles.stepsList}>
            {steps.map((step, i) => (
              <View key={step.title} style={styles.stepCard}>
                <View style={[styles.stepPoster, { backgroundColor: homeTint(colors, i + 3) }]}>
                  <Image source={STEP_IMAGES[i % STEP_IMAGES.length]} style={styles.stepImg} contentFit="cover" accessibilityLabel="" />
                  <View style={styles.stepWash} />
                  <View style={styles.stepNumBox}>
                    <Text style={styles.stepNum}>{String(i + 1).padStart(2, '0')}</Text>
                  </View>
                  <View style={styles.stepIconBox}>
                    <Ionicons name={step.icon} size={20} color={colors.primaryDark} />
                  </View>
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepText}>{step.text}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Job board quick-access banner */}
        <View style={styles.section}>
          <View style={styles.jobsBanner}>
            <View style={styles.jobsCopy}>
              <Text style={styles.jobsTitle}>{t('home.jobsBannerTitle')}</Text>
              <Text style={styles.jobsText}>{t('home.jobsBannerText')}</Text>
            </View>
            <View style={styles.jobsActions}>
              <Button title={t('jobs.browse')} onPress={() => router.push('/jobs')} style={styles.jobsBtn} />
              <Button
                title={t('jobs.post')}
                variant="secondary"
                onPress={() => router.push('/jobs/new')}
                style={styles.jobsBtn}
              />
            </View>
          </View>
        </View>

        {/* CTA banner */}
        <View style={styles.section}>
          <View style={styles.cta}>
            <View style={styles.ctaRing} />
            <Text style={styles.ctaTitle}>{t('home.ctaTitle')}</Text>
            <Text style={styles.ctaText}>{t('home.ctaText')}</Text>
            <Button
              title={
                signedIn
                  ? t(isProvider ? 'home.ctaManage' : 'home.ctaBecome')
                  : t('home.ctaJoin')
              }
              variant="secondary"
              style={styles.ctaBtn}
              onPress={() => {
                if (!signedIn) router.push('/auth/register');
                else if (isProvider) router.push('/provider/services');
                else router.push('/provider/onboarding');
              }}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, backgroundColor: colors.bg },
  content: { paddingTop: spacing.lg, paddingBottom: spacing.xl + 16, gap: spacing.xl + 4 },
  section: { paddingHorizontal: spacing.lg, gap: spacing.md },
  pressed: { opacity: 0.92 },

  /* Hero panel */
  heroPanel: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: colors.brand900,
  },
  heroBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(20, 26, 22, 0.64)',
  },
  heroRingTop: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    right: -90,
    top: -110,
  },
  heroRingBottom: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    right: 60,
    bottom: -110,
  },
  heroContent: {
    paddingHorizontal: spacing.xl - 2,
    paddingVertical: spacing.xl + 4,
    gap: spacing.md,
  },
  heroTitle: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
    color: '#ffffff',
  },
  heroText: {
    fontFamily: fonts.regular,
    fontSize: font.body,
    lineHeight: 23,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  heroSearch: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 52,
    paddingLeft: spacing.lg,
    paddingRight: 5,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    ...shadow.md,
  },
  heroSearchPlaceholder: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: font.body,
    color: '#6a7178',
    marginRight: spacing.sm,
  },
  heroSearchBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroChips: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroChipsLabel: {
    fontFamily: fonts.regular,
    fontSize: font.small + 1,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroChipPressed: { backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  heroChipText: {
    fontFamily: fonts.medium,
    fontSize: font.small + 1,
    color: '#ffffff',
  },

  /* Trust strip */
  trustSection: {
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    gap: spacing.md + 2,
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  trustIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustCopy: { flex: 1, gap: 2 },
  trustTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.body,
    color: colors.text,
  },
  trustText: {
    fontFamily: fonts.regular,
    fontSize: font.small + 1,
    lineHeight: 20,
    color: colors.muted,
  },

  /* Headings & skeletons */
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.title + 3,
    letterSpacing: -0.3,
    color: colors.text,
  },
  catSkeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  catSkeletonItem: { width: '48.2%' },

  /* How it works */
  stepsList: { gap: spacing.md },
  stepCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
    ...shadow.sm,
  },
  stepPoster: {
    height: 92,
    overflow: 'hidden',
    position: 'relative',
  },
  stepImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  stepWash: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(247, 248, 249, 0.2)',
  },
  stepNumBox: {
    position: 'absolute',
    right: spacing.md,
    top: spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  stepNum: {
    fontFamily: fonts.bold,
    fontSize: font.hero - 2,
    color: '#16221b',
    fontVariant: ['tabular-nums'],
  },
  stepIconBox: {
    position: 'absolute',
    left: spacing.lg,
    bottom: spacing.md,
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: {
    padding: spacing.lg,
    gap: spacing.xs + 2,
  },
  stepTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.title - 1,
    color: colors.text,
  },
  stepText: {
    fontFamily: fonts.regular,
    fontSize: font.small + 2,
    lineHeight: 20,
    color: colors.muted,
  },

  /* Job board quick banner */
  jobsBanner: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.sm,
  },
  jobsCopy: { gap: spacing.xs },
  jobsTitle: {
    fontFamily: fonts.bold,
    fontSize: font.title,
    color: colors.text,
  },
  jobsText: {
    fontFamily: fonts.regular,
    fontSize: font.small + 2,
    lineHeight: 20,
    color: colors.muted,
  },
  jobsActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  jobsBtn: { flex: 1 },

  /* CTA banner */
  cta: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(19, 107, 66, 0.18)',
    padding: spacing.xl,
    gap: spacing.md,
  },
  ctaRing: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 2,
    borderColor: 'rgba(19, 107, 66, 0.14)',
    right: -70,
    top: -100,
  },
  ctaTitle: {
    fontFamily: fonts.semibold,
    fontSize: font.hero - 1,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.brand900,
  },
  ctaText: {
    fontFamily: fonts.regular,
    fontSize: font.body,
    lineHeight: 22,
    color: colors.brand800,
  },
  ctaBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderColor: colors.borderStrong,
  },
}));
