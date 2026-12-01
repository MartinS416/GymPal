import { act, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { View } from 'react-native';
import type { ScrollViewInstance, TextInputFocusEvent } from 'react-native';

import { useKeyboardReveal } from '@/hooks/use-keyboard-reveal';

jest.mock('@/hooks/use-keyboard-visible', () => {
  const state = { visible: false };
  return {
    useKeyboardVisible: () => state.visible,
    __setKeyboardVisible: (visible: boolean) => {
      state.visible = visible;
    },
  };
});

const keyboardMock = jest.requireMock('@/hooks/use-keyboard-visible') as {
  __setKeyboardVisible: (visible: boolean) => void;
};

let latest: ReturnType<typeof useKeyboardReveal> | null = null;

function Harness({ tick }: { tick: number }) {
  latest = useKeyboardReveal(240);
  return <View testID={`keyboard-reveal-${tick}`} />;
}

function focusEvent(target: number): TextInputFocusEvent {
  return { target } as unknown as TextInputFocusEvent;
}

describe('useKeyboardReveal', () => {
  beforeEach(() => {
    keyboardMock.__setKeyboardVisible(false);
    jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });

  afterEach(() => {
    latest = null;
    jest.restoreAllMocks();
  });

  it('reveals the focused field on keyboard show and resets on hide', async () => {
    const scrollTo = jest.fn();
    const scrollNativeHandleToKeyboard = jest.fn();
    const view = await render(<Harness tick={0} />);

    await act(async () => {
      latest!.scrollRef.current = {
        scrollTo,
        scrollResponderScrollNativeHandleToKeyboard: scrollNativeHandleToKeyboard,
      } as unknown as ScrollViewInstance;
      latest!.revealField(focusEvent(42));
    });

    // No keyboard yet: the field is remembered but not measured.
    expect(scrollNativeHandleToKeyboard).not.toHaveBeenCalled();

    keyboardMock.__setKeyboardVisible(true);
    await act(async () => {
      await view.rerender(<Harness tick={1} />);
    });

    expect(scrollNativeHandleToKeyboard).toHaveBeenCalledWith(42, 240, true);

    keyboardMock.__setKeyboardVisible(false);
    await act(async () => {
      await view.rerender(<Harness tick={2} />);
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });

    // Tapping another field while the keypad is up reveals it immediately.
    keyboardMock.__setKeyboardVisible(true);
    await act(async () => {
      await view.rerender(<Harness tick={3} />);
    });
    await act(async () => {
      latest!.revealField(focusEvent(7));
    });

    expect(scrollNativeHandleToKeyboard).toHaveBeenLastCalledWith(7, 240, true);
  });
});
