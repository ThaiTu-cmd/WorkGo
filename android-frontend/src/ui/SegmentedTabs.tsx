import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { font, fonts, makeStyles, radius, shadow, spacing, useColors } from './theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type SegmentedItem<T extends string> = {
  key: T;
  label: string;
  icon?: IconName;
};

type Props<T extends string> = {
  items: SegmentedItem<T>[];
  value: T;
  onChange: (key: T) => void;
  tone?: 'brand' | 'surface';
};

// Pill segmented switcher matching website CatalogKindTabs ("brand") and Orders roleSwitch ("surface").
export function SegmentedTabs<T extends string>({ items, value, onChange, tone = 'brand' }: Props<T>) {
  const styles = useStyles();
  const colors = useColors();
  const isBrand = tone === 'brand';

  return (
    <View style={[styles.track, isBrand ? styles.trackBrand : styles.trackSurface]} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === value;
        const activeBg = isBrand ? colors.primary : colors.card;
        const activeFg = isBrand ? colors.primaryInk : colors.text;
        const idleFg = colors.textSecondary;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={({ pressed }) => [
              styles.tab,
              active && { backgroundColor: activeBg, ...(isBrand ? {} : shadow.sm) },
              pressed && styles.pressed,
            ]}>
            {item.icon ? <Ionicons name={item.icon} size={16} color={active ? activeFg : idleFg} /> : null}
            <Text style={[styles.label, { color: active ? activeFg : idleFg }, active && styles.labelActive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 4,
    borderRadius: radius.pill,
    gap: 2,
  },
  trackBrand: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  trackSurface: {
    backgroundColor: colors.surfaceSubtle,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  pressed: { opacity: 0.85 },
  label: {
    fontFamily: fonts.semibold,
    fontSize: font.small + 2,
  },
  labelActive: {
    fontFamily: fonts.bold,
  },
}));
