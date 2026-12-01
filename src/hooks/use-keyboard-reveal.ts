import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { ScrollViewInstance, TextInputFocusEvent } from 'react-native';

import { useKeyboardVisible } from '@/hooks/use-keyboard-visible';

/**
 * Keeps a focused field clear of the software keyboard and a pinned footer,
 * then returns the scroll view to the top when the keyboard closes.
 *
 * The reveal waits for the keyboard-show event rather than guessing at an
 * animation duration: the scroll view needs the keyboard's final frame before
 * it can measure where the field sits.
 */
export function useKeyboardReveal(clearance: number) {
  const keyboardVisible = useKeyboardVisible();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const pendingTarget = useRef<TextInputFocusEvent['target'] | null>(null);
  const frame = useRef<number | null>(null);
  const wasKeyboardVisible = useRef(false);

  const revealNow = useCallback(() => {
    const target = pendingTarget.current;
    if (target == null) {
      return;
    }
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(target, clearance, true);
      pendingTarget.current = null;
    });
  }, [clearance]);

  const revealField = useCallback(
    (event: TextInputFocusEvent) => {
      if (Platform.OS === 'web' || event.target == null) {
        return;
      }
      pendingTarget.current = event.target;
      if (keyboardVisible) {
        if (frame.current != null) {
          cancelAnimationFrame(frame.current);
        }
        revealNow();
      }
    },
    [keyboardVisible, revealNow]
  );

  useEffect(() => {
    if (keyboardVisible) {
      wasKeyboardVisible.current = true;
      revealNow();
      return () => {
        if (frame.current != null) {
          cancelAnimationFrame(frame.current);
          frame.current = null;
        }
      };
    }

    if (wasKeyboardVisible.current) {
      wasKeyboardVisible.current = false;
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [keyboardVisible, revealNow]);

  useEffect(() => {
    return () => {
      if (frame.current != null) {
        cancelAnimationFrame(frame.current);
      }
    };
  }, []);

  return { scrollRef, revealField };
}
