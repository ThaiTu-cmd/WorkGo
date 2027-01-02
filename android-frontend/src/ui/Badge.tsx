import { StyleSheet, Text, View } from 'react-native';

import { font, fonts, radius, spacing, useColors } from './theme';

export type Tone = 'neutral' | 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'dark' | 'digital' | 'onsite';

export function Badge({ label, tone = 'neutral', dot = false }: { label: string; tone?: Tone; dot?: boolean }) {
  const c = useColors();
  const TONES: Record<Tone, { bg: string; fg: string }> = {
    neutral: { bg: c.surfaceSubtle, fg: c.textSecondary },
    brand: { bg: c.primaryLight, fg: c.brand800 },
    info: { bg: c.infoBg, fg: c.info },
    success: { bg: c.successBg, fg: c.success },
    warning: { bg: c.warningBg, fg: c.warning },
    danger: { bg: c.dangerBg, fg: c.dangerHover },
    dark: { bg: c.ink, fg: c.onInk },
    digital: { bg: c.execDigitalBg, fg: c.execDigitalFg },
    onsite: { bg: c.execOnsiteBg, fg: c.execOnsiteFg },
  };
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: t.fg }]} /> : null}
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontFamily: fonts.semibold, fontSize: font.small, lineHeight: 15 },
});
