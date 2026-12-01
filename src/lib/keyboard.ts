import type { KeyDownEvent } from 'react-native';

/**
 * Activates a pressable control from the Space bar.
 *
 * React Native Web only treats Space as a press for button and menuitem roles,
 * so a checkbox or a switch would otherwise respond to Enter but not Space on
 * the web. Native hardware keyboards get the same behaviour.
 */
export function activateOnSpace(
  event: KeyDownEvent,
  activate: () => void
): void {
  const { key } = event.nativeEvent;
  if (key !== ' ' && key !== 'Spacebar') {
    return;
  }
  event.preventDefault();
  activate();
}
