import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Dimensions, Linking, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { buildRedirect } from '@/auth/useRequireAuth';
import { ServiceReviewsSection } from '@/features/reviews/ServiceReviewsSection';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { useT } from '@/i18n';
import { formatVnd } from '@/lib/format';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  font,
  fonts,
  makeStyles,
  radius,
  Screen,
  shadow,
  SkeletonList,
  spacing,
  useColors,
} from '@/ui';

import { SaveServiceButton } from './CatalogExtras';
import { useServiceDetail } from './hooks';
import { EXECUTION_LABEL } from './ServiceCardView';

const WIDTH = Dimensions.get('window').width;

export function ServiceDetailScreen() {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { status } = useAuth();
  const detail = useServiceDetail(id);
  const service = detail.data;
  const offer = service?.packages[0];
  const selected = offer?.id ?? null;
  const [slideIndex, setSlideIndex] = React.useState(0);

  if (detail.isPending) {
    return (
      <Screen edges={['bottom']}>
        <SkeletonList count={3} height={140} />
      </Screen>
    );
  }
  if (detail.isError || !service) {
    return (
      <Screen edges={['bottom']}>
        <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
      </Screen>
    );
  }

  const order = () => {
    const target = {
      pathname: '/checkout' as const,
      params: { serviceId: service.serviceId, ...(selected ? { packageId: selected } : {}) },
    };
    if (status === 'signedIn') router.push(target);
    else {
      router.push({
        pathname: '/auth/login',
        params: { redirect: buildRedirect('/checkout', { serviceId: service.serviceId, packageId: selected ?? undefined }) },
      });
    }
  };

  const openChat = () => {
    if (status !== 'signedIn') {
      router.push({ pathname: '/auth/login', params: { redirect: `/service/${service.serviceId}` } });
    } else if (service.provider.userId) {
      router.push({
        pathname: '/chat/[id]',
        params: {
          participantId: service.provider.userId,
          participantName: service.provider.name,
          contextType: 'SERVICE',
          contextId: service.serviceId,
        },
      });
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {/* 3:2 media gallery */}
        {service.mediaList.length ? (
          <View style={styles.galleryWrap}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={32}
              onScroll={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / WIDTH);
                if (idx !== slideIndex) setSlideIndex(idx);
              }}>
              {service.mediaList.map((m) =>
                m.mediaType === 'VIDEO' ? (
                  <View key={m.id} style={styles.videoSlide}>
                    <Ionicons name="videocam-outline" size={36} color={colors.muted} />
                    <Button
                      title={t('serviceDetailScreen.play_video')}
                      variant="secondary"
                      onPress={() => void Linking.openURL(m.url)}
                    />
                  </View>
                ) : (
                  <Image
                    key={m.id}
                    source={{ uri: m.url }}
                    style={styles.image}
                    contentFit="cover"
                    accessibilityLabel={service.title}
                  />
                )
              )}
            </ScrollView>
            {service.mediaList.length > 1 ? (
              <View style={styles.dots}>
                {service.mediaList.map((m, idx) => (
                  <View key={m.id} style={[styles.dot, idx === slideIndex && styles.dotActive]} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.body}>
          {/* Top badge + category + save */}
          <View style={styles.headTop}>
            <View style={styles.row}>
              <Badge
                label={EXECUTION_LABEL[service.executionType]}
                tone={service.executionType === 'ONSITE' ? 'onsite' : 'digital'}
              />
              {service.categoryName ? <Text style={styles.muted}>{service.categoryName}</Text> : null}
            </View>
            <SaveServiceButton id={service.serviceId} compact />
          </View>

          <Text style={styles.title}>{service.title}</Text>

          {/* Inline seller & rating line matching website */}
          <View style={styles.sellerLine}>
            <Avatar name={service.provider.name} uri={service.provider.avatar} size={30} />
            <Text style={styles.providerName}>{service.provider.name}</Text>
            {service.provider.isVerified ? (
              <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
            ) : null}
            {service.avgRating !== null ? (
              <View style={styles.ratingInline}>
                <Ionicons name="star" size={14} color={colors.text} />
                <Text style={styles.ratingStrong}>{service.avgRating.toFixed(1)}</Text>
                <Text style={styles.muted}>({service.reviewCount})</Text>
              </View>
            ) : null}
            {service.orderCount > 0 ? (
              <Text style={styles.muted}>· {t('serviceDetail.ordersCount', { p0: String(service.orderCount) })}</Text>
            ) : null}
          </View>

          {/* Package card */}
          {offer ? (
            <Card style={styles.offerCard}>
              <View style={styles.priceRow}>
                <Text style={styles.offerName}>{offer.name}</Text>
                <Text style={styles.offerPrice}>{formatVnd(service.basePrice)}</Text>
              </View>
              {offer.description ? <Text style={styles.textMuted}>{offer.description}</Text> : null}
              <View style={styles.metaList}>
                {service.executionType === 'DIGITAL' && offer.deliveryDays ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="time-outline" size={16} color={colors.text} />
                    <Text style={styles.metaText}>{t('packagePicker.giao_trong_ngay', { p0: offer.deliveryDays })}</Text>
                  </View>
                ) : null}
                {service.executionType === 'ONSITE' && offer.durationMinute ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="hourglass-outline" size={16} color={colors.text} />
                    <Text style={styles.metaText}>{t('packagePicker.phut', { p0: offer.durationMinute })}</Text>
                  </View>
                ) : null}
                <View style={styles.metaItem}>
                  <Ionicons name="refresh-outline" size={16} color={colors.text} />
                  <Text style={styles.metaText}>
                    {offer.revisionLimit == null
                      ? t('packagePicker.unlimited')
                      : t('packagePicker.lan_chinh_sua', { p0: offer.revisionLimit })}
                  </Text>
                </View>
              </View>
              <View style={styles.escrowBox}>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                <Text style={styles.escrowText}>{t('serviceDetail.escrowNote')}</Text>
              </View>
            </Card>
          ) : (
            <Text style={styles.muted}>{t('serviceDetailScreen.dich_vu_chua_co_goi')}</Text>
          )}

          {/* Description */}
          {service.description ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.section}>{t('serviceDetailScreen.mo_ta')}</Text>
              <Text style={styles.text}>{service.description}</Text>
            </View>
          ) : null}

          {/* Addons */}
          {service.addons.length ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.section}>{t('serviceDetailScreen.tuy_chon_them')}</Text>
              {service.addons.map((a) => (
                <View key={a.id} style={styles.addon}>
                  <View style={styles.flex}>
                    <Text style={styles.addonName}>{a.name}</Text>
                    {a.description ? <Text style={styles.muted}>{a.description}</Text> : null}
                  </View>
                  <Text style={styles.addonPrice}>+{formatVnd(a.price)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Seller card */}
          <View style={styles.sectionBlock}>
            <Card>
              <View style={styles.row}>
                <Avatar name={service.provider.name} uri={service.provider.avatar} size={48} />
                <View style={styles.flex}>
                  <View style={styles.rowTight}>
                    <Text style={styles.sellerCardName}>{service.provider.name}</Text>
                    {service.provider.isVerified ? (
                      <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                    ) : null}
                  </View>
                  {service.provider.isVerified ? (
                    <Text style={styles.verified}>{t('serviceDetailScreen.da_xac_minh')}</Text>
                  ) : null}
                </View>
              </View>
              {service.provider.bio ? <Text style={styles.textMuted}>{service.provider.bio}</Text> : null}
              <View style={styles.sellerActions}>
                <Button
                  title={t('chat.nhan_tin')}
                  variant="secondary"
                  leftIcon={<Ionicons name="chatbubble-outline" size={16} color={colors.text} />}
                  style={styles.flex}
                  disabled={status === 'signedIn' && !service.provider.userId}
                  onPress={openChat}
                />
                {service.provider.providerId ? (
                  <Button
                    title={t('providerProfile.view_profile')}
                    variant="secondary"
                    style={styles.flex}
                    onPress={() => router.push({ pathname: '/provider/[id]', params: { id: service.provider.providerId! } })}
                  />
                ) : null}
              </View>
            </Card>
          </View>

          <ServiceReviewsSection serviceId={service.serviceId} />

          {service.faqs?.length ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.section}>{t('catalogExtras.faqs')}</Text>
              <Card>
                {service.faqs.map((row, i) => (
                  <View key={i} style={i > 0 ? styles.faqDivider : undefined}>
                    <Text style={styles.faqQ}>{row.question}</Text>
                    <Text style={styles.textMuted}>{row.answer}</Text>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          <ReportTargetCard targetType="SERVICE" targetId={service.serviceId} />
        </View>
      </ScrollView>

      {/* Sticky bottom order bar matching website mobile ServiceDetailPage */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <View>
          <Text style={styles.bottomLabel}>{t('serviceDetail.total')}</Text>
          <Text style={styles.bottomTotal}>{formatVnd(service.basePrice)}</Text>
        </View>
        <Button
          title={t('serviceDetailScreen.dat_dich_vu')}
          size="lg"
          style={styles.bottomBtn}
          onPress={order}
          disabled={!service.packages.length}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  galleryWrap: { position: 'relative', backgroundColor: colors.surfaceSubtle },
  image: { width: WIDTH, height: Math.round(WIDTH * (2 / 3)), backgroundColor: colors.surfaceSubtle },
  videoSlide: {
    width: WIDTH,
    height: Math.round(WIDTH * (2 / 3)),
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  dots: {
    position: 'absolute',
    bottom: spacing.md,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotActive: { width: 18, backgroundColor: '#ffffff' },
  body: { padding: spacing.lg, gap: spacing.lg },
  headTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  rowTight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flex: { flex: 1 },
  title: {
    fontFamily: fonts.bold,
    fontSize: font.hero - 1,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.text,
  },
  sellerLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  providerName: { fontFamily: fonts.semibold, fontSize: font.small + 2, color: colors.text },
  ratingInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingStrong: { fontFamily: fonts.bold, fontSize: font.small + 2, color: colors.text, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: font.small + 1, color: colors.muted },
  offerCard: { gap: spacing.md },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm },
  offerName: { fontFamily: fonts.bold, fontSize: font.body + 1, color: colors.text, flex: 1 },
  offerPrice: { fontFamily: fonts.bold, fontSize: font.title + 3, color: colors.text, fontVariant: ['tabular-nums'] },
  metaList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: fonts.semibold, fontSize: font.small + 1, color: colors.text },
  escrowBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  escrowText: { flex: 1, fontFamily: fonts.regular, fontSize: font.small + 1, lineHeight: 18, color: colors.brand800 },
  sectionBlock: { gap: spacing.sm + 2, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  section: { fontFamily: fonts.bold, fontSize: font.title + 1, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: font.body, color: colors.text, lineHeight: 23 },
  textMuted: { fontFamily: fonts.regular, fontSize: font.small + 2, color: colors.textSecondary, lineHeight: 21 },
  addon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  addonName: { fontFamily: fonts.semibold, fontSize: font.body, color: colors.text },
  addonPrice: { fontFamily: fonts.bold, fontSize: font.body, color: colors.text, fontVariant: ['tabular-nums'] },
  sellerCardName: { fontFamily: fonts.bold, fontSize: font.body + 1, color: colors.text },
  verified: { fontFamily: fonts.medium, fontSize: font.small, color: colors.primaryDark },
  sellerActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  faqDivider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: spacing.md, marginTop: spacing.xs },
  faqQ: { fontFamily: fonts.semibold, fontSize: font.body, color: colors.text, marginBottom: 4 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadow.md,
  },
  bottomLabel: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
  bottomTotal: { fontFamily: fonts.bold, fontSize: font.title + 1, color: colors.text, fontVariant: ['tabular-nums'] },
  bottomBtn: { minWidth: 168 },
}));
