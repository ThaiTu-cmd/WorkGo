import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { ServiceCardView } from '@/features/catalog/ServiceCardView';
import type { HomeRail } from '@/features/catalog/homeRails';
import { useT } from '@/i18n';
import { font, fonts, makeStyles, radius, spacing, useColors } from '@/ui';

// Horizontal service rail matching website PopularServices: ServiceCard + progress bar.
export function ServiceRail({ rail }: { rail: HomeRail }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const [progress, setProgress] = React.useState(0.32);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>{rail.title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('serviceRail.xem_tat_ca', { p0: rail.title })}
          hitSlop={8}
          style={styles.moreBtn}
          onPress={() => router.push({ pathname: '/explore', params: { ...rail.explore, t: String(Date.now()) } })}>
          <Text style={styles.more}>{t('home.seeAll')}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.primaryDark} />
        </Pressable>
      </View>

      <FlatList
        horizontal
        data={rail.items}
        keyExtractor={(s) => s.serviceId}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        snapToInterval={260}
        decelerationRate="fast"
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          if (contentSize.width > 0) {
            const pct = Math.max(0.2, Math.min(1, (contentOffset.x + layoutMeasurement.width) / contentSize.width));
            setProgress(pct);
          }
        }}
        scrollEventThrottle={32}
        renderItem={({ item }) => (
          <ServiceCardView
            service={item}
            compact
            onPress={() => router.push(`/service/${item.serviceId}`)}
          />
        )}
      />

      <View style={styles.progressTrackWrap}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: spacing.md },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: font.title + 3,
    letterSpacing: -0.3,
    color: colors.text,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  more: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 2,
    color: colors.primaryDark,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 2,
    gap: spacing.md,
  },
  progressTrackWrap: {
    paddingHorizontal: spacing.lg,
  },
  progressTrack: {
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.brand700,
  },
}));
