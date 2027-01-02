import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, shadow, spacing, useColors } from './theme';

type Props = { children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string };

export function Card({ children, onPress, style, accessibilityLabel }: Props) {
  const c = useColors();
  if (!onPress) {
    return (
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, style]}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        styles.interactive,
        { backgroundColor: c.card, borderColor: c.border },
        pressed && styles.pressed,
        style,
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  interactive: {
    ...shadow.sm,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
});
