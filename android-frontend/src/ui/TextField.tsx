import * as React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { font, fonts, radius, spacing, useColors } from './theme';
import { KeyboardScrollContext } from './useKeyboardInset';

type Props = TextInputProps & { label: string; error?: string };

export function TextField({ label, error, style, onFocus, onBlur, ...input }: Props) {
  const c = useColors();
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const keyboardScroll = React.useContext(KeyboardScrollContext);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        onFocus={(e) => {
          setFocused(true);
          keyboardScroll?.ensureVisible(inputRef.current);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            borderColor: error ? c.danger : focused ? c.primary : c.borderStrong,
            color: c.text,
            backgroundColor: c.card,
          },
          style,
        ]}
        {...input}
      />
      {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs + 2 },
  label: { fontFamily: fonts.semibold, fontSize: font.small + 1 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.regular,
    fontSize: font.body,
  },
  error: { fontFamily: fonts.medium, fontSize: font.small },
});
