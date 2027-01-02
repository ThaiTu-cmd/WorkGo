import * as React from 'react';
import { RefreshControl, ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing, useColors } from './theme';
import { KeyboardScrollContext, useKeyboardInset } from './useKeyboardInset';

type Props = {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: Edge[];
  contentStyle?: ViewStyle;
};

type Measurable = {
  measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

const KEYBOARD_BOTTOM_MARGIN = 28;

export function Screen({ children, scroll = true, refreshing = false, onRefresh, edges = ['top'], contentStyle }: Props) {
  const c = useColors();
  const containerRef = React.useRef<View | null>(null);
  const viewportRef = React.useRef<View | null>(null);
  const scrollRef = React.useRef<ScrollView | null>(null);
  const scrollYRef = React.useRef(0);
  const keyboardInset = useKeyboardInset(containerRef);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const ensureVisible = React.useCallback((target: Measurable | null) => {
    const input = target ?? (TextInput.State.currentlyFocusedInput() as Measurable | null);
    const viewport = viewportRef.current;
    const scroller = scrollRef.current;
    if (!input || !viewport || !scroller || typeof input.measureInWindow !== 'function' || typeof viewport.measureInWindow !== 'function') {
      return;
    }
    viewport.measureInWindow((_sx, sy, _sw, sh) => {
      if (sh <= 0) return;
      input.measureInWindow?.((_fx, fy, _fw, fh) => {
        const visibleBottom = sy + sh - KEYBOARD_BOTTOM_MARGIN;
        const inputBottom = fy + fh;
        if (inputBottom > visibleBottom) {
          scroller.scrollTo({
            y: Math.max(0, scrollYRef.current + (inputBottom - visibleBottom)),
            animated: true,
          });
        } else if (fy < sy + spacing.md) {
          scroller.scrollTo({
            y: Math.max(0, scrollYRef.current - (sy + spacing.md - fy)),
            animated: true,
          });
        }
      });
    });
  }, []);

  const scheduleEnsureVisible = React.useCallback(
    (target: Measurable | null = null) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        ensureVisible(target);
      }, 60);
    },
    [ensureVisible]
  );

  React.useEffect(() => {
    if (scroll && keyboardInset > 0) scheduleEnsureVisible();
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [keyboardInset, scheduleEnsureVisible, scroll]);

  const contextValue = React.useMemo(
    () => ({
      ensureVisible: (input: Measurable | null) => {
        if (scroll) scheduleEnsureVisible(input);
      },
    }),
    [scheduleEnsureVisible, scroll]
  );

  const activeEdges = keyboardInset > 0 ? edges.filter((edge) => edge !== 'bottom') : edges;

  return (
    <View ref={containerRef} collapsable={false} style={[styles.safe, { backgroundColor: c.bg }]}>
      <SafeAreaView edges={activeEdges} style={[styles.safe, keyboardInset > 0 && { paddingBottom: keyboardInset }]}>
        <KeyboardScrollContext.Provider value={contextValue}>
          {scroll ? (
            <View ref={viewportRef} collapsable={false} style={styles.fill}>
              <ScrollView
                ref={scrollRef}
                contentContainerStyle={[
                  styles.content,
                  contentStyle,
                  keyboardInset > 0 && styles.contentKeyboardOpen,
                ]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                scrollEventThrottle={16}
                onScroll={(event) => {
                  scrollYRef.current = event.nativeEvent.contentOffset.y;
                }}
                onLayout={() => {
                  if (keyboardInset > 0) scheduleEnsureVisible();
                }}
                refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
                {children}
              </ScrollView>
            </View>
          ) : (
            <View style={[styles.fill, contentStyle]}>{children}</View>
          )}
        </KeyboardScrollContext.Provider>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  contentKeyboardOpen: { paddingBottom: spacing.xl + KEYBOARD_BOTTOM_MARGIN },
  fill: { flex: 1 },
});
