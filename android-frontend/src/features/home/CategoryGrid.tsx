import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import type { CategoryDto } from '@/api/types';
import { font, fonts, makeStyles, radius, shadow, spacing, useColors } from '@/ui';
import { homeCategoryIcon, homeCategoryImage, homeTint } from './homeAssets';

// 2-column photo poster grid matching website-frontend Categories tiles on mobile width.
export function CategoryGrid({ categories }: { categories: CategoryDto[] }) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();

  return (
    <View style={styles.grid}>
      {categories.slice(0, 8).map((c, i) => {
        const icon = homeCategoryIcon(c);
        const image = homeCategoryImage(c);
        const tint = homeTint(colors, i);
        return (
          <Pressable
            key={c.categoryId}
            accessibilityRole="button"
            accessibilityLabel={c.name}
            onPress={() => router.push({ pathname: '/explore', params: { categoryId: c.categoryId, t: String(Date.now()) } })}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <View style={[styles.poster, { backgroundColor: tint }]}>
              {image ? (
                <Image source={image} style={styles.posterImg} contentFit="cover" accessibilityLabel="" />
              ) : null}
              <View style={styles.posterWash} />
              <View style={styles.posterRing} />
              <View style={styles.posterDot} />
              <View style={styles.iconBox}>
                <Ionicons name={icon} size={22} color={colors.primaryDark} />
              </View>
            </View>
            <Text style={styles.label} numberOfLines={2}>
              {c.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  tile: {
    width: '48.2%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
    ...shadow.sm,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  poster: {
    height: 78,
    overflow: 'hidden',
    position: 'relative',
  },
  posterImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  posterWash: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(247, 248, 249, 0.16)',
  },
  posterRing: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: 'rgba(22, 34, 27, 0.12)',
    right: -28,
    top: -32,
  },
  posterDot: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: 'rgba(22, 34, 27, 0.2)',
    left: 20,
    top: 12,
  },
  iconBox: {
    position: 'absolute',
    left: 12,
    bottom: 10,
    width: 40,
    height: 40,
    borderRadius: radius.md + 2,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 2,
    lineHeight: 19,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
}));
