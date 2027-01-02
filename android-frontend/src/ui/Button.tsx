import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { font, fonts, makeStyles, spacing, useColors } from './theme';

type Props = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  loading = false,
  disabled = false,
  style,
}: Props) {
  const styles = useStyles();
  const c = useColors();
  const inactive = disabled || loading;

  const variantStyle =
    variant === 'primary'
      ? { backgroundColor: c.primary }
      : variant === 'dark'
      ? { backgroundColor: c.ink }
      : variant === 'secondary'
      ? { backgroundColor: c.card, borderWidth: 1, borderColor: c.borderStrong }
      : variant === 'ghost'
      ? { backgroundColor: 'transparent' }
      : { backgroundColor: c.danger };

  const textColor =
    variant === 'secondary' || variant === 'ghost'
      ? c.text
      : variant === 'dark'
      ? c.onInk
      : c.primaryInk;

  const sizeStyle =
    size === 'sm' ? styles.sm : size === 'lg' ? styles.lg : styles.md;
  const labelSize = size === 'sm' ? font.small + 1 : size === 'lg' ? font.body + 1 : font.body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        sizeStyle,
        variantStyle,
        inactive && styles.inactive,
        pressed && !inactive && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {leftIcon}
          <Text style={[styles.label, { color: textColor, fontSize: labelSize }]} numberOfLines={1}>
            {title}
          </Text>
          {rightIcon}
        </>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: 8,
  },
  sm: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  md: {
    minHeight: 46,
    paddingHorizontal: spacing.lg,
  },
  lg: {
    minHeight: 50,
    paddingHorizontal: spacing.xl,
  },
  inactive: { opacity: 0.5 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.975 }] },
  label: { fontFamily: fonts.semibold},
}));
