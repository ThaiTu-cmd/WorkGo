import { Pressable, StyleSheet, Text } from 'react-native';

import { font, fonts, radius, spacing, useColors } from './theme';

export function Chip({ label, selected = false, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: selected ? c.primary : c.borderStrong,
          backgroundColor: selected ? c.primaryLight : c.card,
        },
        pressed && styles.pressed,
      ]}>
      <Text
        style={[
          styles.text,
          { color: selected ? c.primaryDark : c.text },
          selected && styles.textSelected,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 40,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  text: { fontFamily: fonts.medium, fontSize: font.small + 1},
  textSelected: { fontFamily: fonts.semibold},
});
