import * as React from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type View } from 'react-native';

/**
 * Measures how many dp the soft keyboard currently overlaps the bottom edge of
 * `containerRef`. Returns 0 when the keyboard is hidden or when the OS already
 * resized the window (avoiding double padding on non-edge-to-edge Android).
 */
export function useKeyboardInset(containerRef: React.RefObject<View | null>): number {
  const [inset, setInset] = React.useState(0);
  const lastEvent = React.useRef<KeyboardEvent | null>(null);

  const recalculate = React.useCallback(() => {
    const event = lastEvent.current;
    if (!event) {
      setInset(0);
      return;
    }
    const { screenY, height } = event.endCoordinates;
    const screenHeight = Dimensions.get('screen').height;
    const keyboardTop = screenY > 0 && screenY < screenHeight ? screenY : Math.max(0, screenHeight - height);

    const node = containerRef.current;
    if (!node || typeof node.measureInWindow !== 'function') {
      setInset(Math.max(0, Math.round(height)));
      return;
    }
    node.measureInWindow((_x, y, _w, h) => {
      if (!lastEvent.current) {
        setInset(0);
        return;
      }
      if (h <= 0) {
        setInset(Math.max(0, Math.round(height)));
        return;
      }
      const containerBottom = y + h;
      const overlap = Math.max(0, Math.round(containerBottom - keyboardTop));
      setInset(overlap);
    });
  }, [containerRef]);

  React.useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const frameEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : null;

    const onShow = (event: KeyboardEvent) => {
      lastEvent.current = event;
      recalculate();
      // Re-check once layout settles on Android devices that animate or resize asynchronously.
      if (Platform.OS === 'android') {
        requestAnimationFrame(() => {
          if (lastEvent.current) recalculate();
        });
      }
    };
    const onHide = () => {
      lastEvent.current = null;
      setInset(0);
    };

    const subs = [Keyboard.addListener(showEvent, onShow), Keyboard.addListener(hideEvent, onHide)];
    if (frameEvent) subs.push(Keyboard.addListener(frameEvent, onShow));

    return () => {
      subs.forEach((sub) => sub.remove());
    };
  }, [recalculate]);

  return inset;
}

export type KeyboardScrollContextValue = {
  ensureVisible: (input: { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null) => void;
};

export const KeyboardScrollContext = React.createContext<KeyboardScrollContextValue | null>(null);
