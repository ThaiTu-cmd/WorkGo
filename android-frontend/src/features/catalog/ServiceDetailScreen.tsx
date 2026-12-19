import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as React from 'react';
import { Dimensions, Linking, ScrollView, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { buildRedirect } from '@/auth/useRequireAuth';
import { formatVnd } from '@/lib/format';
import { Avatar, Badge, Button, Card, ErrorState, font, makeStyles, Screen, SkeletonList, spacing } from '@/ui';

import { useServiceDetail } from './hooks';
import { SaveServiceButton } from './CatalogExtras';
import { EXECUTION_LABEL } from './ServiceCardView';
import { ServiceReviewsSection } from '@/features/reviews/ServiceReviewsSection';
import { ReportTargetCard } from '@/features/trust/ReportTargetCard';
import { useT } from '@/i18n';

const WIDTH = Dimensions.get('window').width;

export function ServiceDetailScreen() {
  const t = useT();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { status } = useAuth();
  const detail = useServiceDetail(id);
  const service = detail.data;
  const offer = service?.packages[0];
  const selected = offer?.id ?? null;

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
    const target = { pathname: '/checkout' as const, params: { serviceId: service.serviceId, ...(selected ? { packageId: selected } : {}) } };
    if (status === 'signedIn') router.push(target);
    else
      router.push({
        pathname: '/auth/login',
        params: { redirect: buildRedirect('/checkout', { serviceId: service.serviceId, packageId: selected ?? undefined }) },
      });
  };

  return (
    <Screen edges={['bottom']} contentStyle={styles.content}>
      {service.mediaList.length ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {service.mediaList.map((m) => m.mediaType === 'VIDEO'
            ? <View key={m.id} style={styles.image}><Button title={t('serviceDetailScreen.play_video')} onPress={() => void Linking.openURL(m.url)} /></View>
            : <Image key={m.id} source={{ uri: m.url }} style={styles.image} contentFit="cover" accessibilityLabel={service.title} />)}
        </ScrollView>
      ) : null}

      <View style={styles.body}>
        <View style={styles.row}>
          <Badge label={EXECUTION_LABEL[service.executionType]} tone={service.executionType === 'ONSITE' ? 'info' : 'success'} />
          <Text style={styles.muted}>{service.categoryName}</Text>
        </View>
        <Text style={styles.title}>{service.title}</Text>
        <SaveServiceButton id={service.serviceId} />
        <Text style={styles.price}>{formatVnd(service.basePrice)}</Text>
        {service.avgRating !== null ? (
          <Text style={styles.muted}>{t('serviceDetailScreen.danh_gia_don', { p0: service.avgRating.toFixed(1), p1: service.reviewCount, p2: service.orderCount })}</Text>
        ) : null}

        <Card>
          <View style={styles.row}>
            <Avatar name={service.provider.name} />
            <View style={styles.flex}>
              <Text style={styles.providerName}>{service.provider.name}</Text>
              {service.provider.isVerified ? <Text style={styles.verified}>{t('serviceDetailScreen.da_xac_minh')}</Text> : null}
            </View>
            <Button
              title={t('chat.nhan_tin')}
              variant="secondary"
              style={styles.chatButton}
              disabled={status === 'signedIn' && !service.provider.userId}
              onPress={() =>
                status !== 'signedIn' ? router.push({ pathname: '/auth/login', params: { redirect: `/service/${service.serviceId}` } })
                  : router.push({
                    pathname: '/chat/[id]',
                    params: {
                      participantId: service.provider.userId!,
                      participantName: service.provider.name,
                      contextType: 'SERVICE',
                      contextId: service.serviceId,
                    },
                  })
              }
            />
          </View>
          {service.provider.bio ? <Text style={styles.text}>{service.provider.bio}</Text> : null}
          {service.provider.providerId ? <Button title={t('providerProfile.view_profile')} variant="secondary"
            onPress={() => router.push({ pathname: '/provider/[id]', params: { id: service.provider.providerId! } })} /> : null}
        </Card>

        {service.description ? (
          <>
            <Text style={styles.section}>{t('serviceDetailScreen.mo_ta')}</Text>
            <Text style={styles.text}>{service.description}</Text>
          </>
        ) : null}

        {offer ? (
          <Card>
            {offer.description ? <Text style={styles.text}>{offer.description}</Text> : null}
            {service.executionType === 'DIGITAL' && offer.deliveryDays ? <Text style={styles.text}>{t('packagePicker.giao_trong_ngay', { p0: offer.deliveryDays })}</Text> : null}
            {service.executionType === 'ONSITE' && offer.durationMinute ? <Text style={styles.text}>{t('packagePicker.phut', { p0: offer.durationMinute })}</Text> : null}
            <Text style={styles.text}>{offer.revisionLimit == null ? t('packagePicker.unlimited') : t('packagePicker.lan_chinh_sua', { p0: offer.revisionLimit })}</Text>
          </Card>
        ) : (
          <Text style={styles.muted}>{t('serviceDetailScreen.dich_vu_chua_co_goi')}</Text>
        )}

        {service.addons.length ? (
          <>
            <Text style={styles.section}>{t('serviceDetailScreen.tuy_chon_them')}</Text>
            {service.addons.map((a) => (
              <View key={a.id} style={styles.addon}>
                <Text style={styles.text}>{a.name}</Text>
                <Text style={styles.muted}>+{formatVnd(a.price)}</Text>
              </View>
            ))}
          </>
        ) : null}

        <ServiceReviewsSection serviceId={service.serviceId} />
        {service.faqs?.length ? <Card><Text style={styles.section}>{t('catalogExtras.faqs')}</Text>{service.faqs.map((row, i) => <View key={i}><Text style={styles.providerName}>{row.question}</Text><Text style={styles.text}>{row.answer}</Text></View>)}</Card> : null}
        <ReportTargetCard targetType="SERVICE" targetId={service.serviceId} />

        <Button title={t('serviceDetailScreen.dat_dich_vu')} onPress={order} disabled={!service.packages.length} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { padding: 0, gap: 0 },
  image: { width: WIDTH, height: WIDTH * 0.6, backgroundColor: colors.border },
  body: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  title: { fontSize: font.hero, fontWeight: '700', color: colors.text },
  price: { fontSize: font.title, fontWeight: '700', color: colors.primaryDark },
  muted: { fontSize: font.small + 1, color: colors.muted },
  section: { fontSize: font.title, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  text: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  providerName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  verified: { fontSize: font.small, color: colors.primaryDark },
  chatButton: { minHeight: 38, paddingHorizontal: spacing.md },
  addon: { flexDirection: 'row', justifyContent: 'space-between' },
}));
