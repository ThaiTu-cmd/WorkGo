import { StyleSheet, Text, View } from 'react-native';

import { fonts, useColors } from './theme';

type Props = {
  size?: number;
  inverted?: boolean;
};

// Matches website-frontend SiteHeader wordmark: bold "WorkGo" + green period dot.
export function BrandLogo({ size = 24, inverted = false }: Props) {
  const colors = useColors();
  const dotSize = Math.max(5, Math.round(size * 0.27));
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="WorkGo">
      <Text
        style={[
          styles.word,
          {
            fontSize: size,
            lineHeight: Math.round(size * 1.15),
            color: inverted ? colors.white : colors.ink,
          },
        ]}>
        WorkGo
      </Text>
      <View
        style={{
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          marginLeft: 2,
          marginBottom: Math.round(size * 0.14),
          backgroundColor: inverted ? colors.brand400 : colors.primary,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  word: { fontFamily: fonts.extrabold, letterSpacing: -0.9 },
});
