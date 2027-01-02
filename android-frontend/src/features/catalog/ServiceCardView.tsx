import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ServiceCard } from '@/api/adapters';
import { formatVnd } from '@/lib/format';
import { Avatar, font, fonts, makeStyles, radius, shadow, spacing, useColors } from '@/ui';
import { translate, useT } from '@/i18n';
import { categoryVisual } from './categoryVisuals';

export const EXECUTION_LABEL = {
  DIGITAL: 'Online',
  get ONSITE() {
    return translate('serviceCardView.tai_nha');
  },
} as const;

type Props = {
  service: ServiceCard;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
};

// Matches website-frontend ServiceCard: 3:2 cover photo, pill execution tag bottom-left,
// seller avatar + bold name + verified badge, 2-line title, rating row, "Từ ... ₫".
export function ServiceCardView({ service, onPress, style, compact = false }: Props) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const visual = categoryVisual(service.categorySlug);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={service.title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, compact && styles.cardCompact, pressed && styles.pressed, style]}>
      <View style={styles.media}>
        {service.coverImage ? (
          <Image
            source={{ uri: service.coverImage }}
            style={styles.image}
            contentFit="cover"
            transition={180}
            accessibilityLabel={service.title}
          />
        ) : (
          <View style={[styles.placeholder, { backgroundColor: visual.bg }]}>
            <Ionicons name={visual.icon} size={compact ? 30 : 38} color={visual.fg} />
          </View>
        )}
        <View style={styles.typeTag}>
          <Text style={styles.typeTagText}>{EXECUTION_LABEL[service.executionType]}</Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.seller}>
          <Avatar name={service.provider.name} uri={service.provider.avatar} size={22} />
          <Text style={styles.sellerName} numberOfLines={1}>
            {service.provider.name}
          </Text>
          {service.provider.isVerified ? (
            <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
          ) : null}
        </View>

        <Text style={[styles.title, compact && styles.titleCompact]} numberOfLines={2}>
          {service.title}
        </Text>

        <View style={styles.rating}>
          {service.reviewCount > 0 ? (
            <>
              <Ionicons name="star" size={13} color={colors.text} />
              <Text style={styles.ratingValue}>{service.avgRating.toFixed(1)}</Text>
              <Text style={styles.muted}>({service.reviewCount})</Text>
            </>
          ) : (
            <Text style={styles.muted}>{t('serviceCard.noReviews')}</Text>
          )}
        </View>

        <Text style={styles.priceRow}>
          <Text style={styles.muted}>{t('serviceCard.from')} </Text>
          <Text style={styles.priceValue}>{formatVnd(service.basePrice)}</Text>
        </Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.card,
    overflow: 'hidden',
    ...shadow.sm,
  },
  cardCompact: {
    width: 248,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
  media: {
    width: '100%',
    aspectRatio: 3 / 2,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTag: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  typeTagText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: '#1f2328',
  },
  body: {
    padding: spacing.md,
    gap: 6,
  },
  seller: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sellerName: {
    fontFamily: fonts.bold,
    fontSize: font.small + 1,
    color: colors.text,
    flexShrink: 1,
  },
  title: {
    fontFamily: fonts.regular,
    fontSize: font.body,
    lineHeight: 21,
    color: colors.text,
  },
  titleCompact: {
    fontSize: font.small + 2,
    lineHeight: 19,
    minHeight: 38,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 18,
  },
  ratingValue: {
    fontFamily: fonts.bold,
    fontSize: font.small + 1,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  muted: {
    fontFamily: fonts.regular,
    fontSize: font.small + 1,
    color: colors.muted,
  },
  priceRow: {
    marginTop: 2,
    fontSize: font.body,
  },
  priceValue: {
    fontFamily: fonts.bold,
    fontSize: font.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
}));
