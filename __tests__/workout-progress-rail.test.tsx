import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { WorkoutProgressRail } from '@/components/workout-progress-rail';
import { skinById } from '@/skins/skins';

const skin = skinById('mono');

describe('workout progress rail', () => {
  it('draws one blip per work phase and inks the ones behind the user', async () => {
    const view = await render(<WorkoutProgressRail total={6} done={2} active inverted={false} />);

    expect(view.getByTestId('workout-progress').props.accessibilityValue).toEqual({
      min: 0,
      max: 6,
      now: 2,
    });
    for (let number = 1; number <= 6; number += 1) {
      expect(view.getByTestId(`progress-blip-${number}`)).toBeTruthy();
    }
    expect(view.queryByTestId('progress-blip-7')).toBeNull();

    const done = StyleSheet.flatten(view.getByTestId('progress-blip-1').props.style);
    const waiting = StyleSheet.flatten(view.getByTestId('progress-blip-5').props.style);
    expect(done.backgroundColor).toBe(skin.text);
    expect(waiting.backgroundColor).toBe(skin.border);
  });

  it('stands the set in hand taller than the rest', async () => {
    const view = await render(<WorkoutProgressRail total={4} done={1} active inverted={false} />);

    const active = StyleSheet.flatten(view.getByTestId('progress-blip-2').props.style);
    const quiet = StyleSheet.flatten(view.getByTestId('progress-blip-3').props.style);
    expect(active.height).toBe(5);
    expect(quiet.height).toBe(3);
    // Half ink: the set is in hand, not done, and the colour has to say so.
    expect(active.backgroundColor).toBe(skin.textTertiary);
  });

  it('keeps the rail the same height with and without a set in hand', async () => {
    const working = await render(
      <WorkoutProgressRail total={4} done={1} active inverted={false} />
    );
    const resting = await render(
      <WorkoutProgressRail total={4} done={1} active={false} inverted={false} />
    );
    const heightOf = (view: typeof working) =>
      StyleSheet.flatten(view.getByTestId('workout-progress').props.style).height;

    // The taller blip must not make the rail taller: it sits above the header,
    // so the whole page would shift every time a set became a rest.
    expect(heightOf(working)).toBe(5);
    expect(heightOf(resting)).toBe(5);
  });

  it('draws against the rest surface while inverted', async () => {
    const view = await render(<WorkoutProgressRail total={4} done={3} active={false} inverted />);

    const done = StyleSheet.flatten(view.getByTestId('progress-blip-1').props.style);
    const waiting = StyleSheet.flatten(view.getByTestId('progress-blip-4').props.style);
    expect(done.backgroundColor).toBe(skin.textOnInverted);
    expect(waiting.backgroundColor).toBe(skin.onInvertedSoft);
  });

  it('disappears when there is nothing to measure', async () => {
    const view = await render(
      <WorkoutProgressRail total={0} done={0} active={false} inverted={false} />
    );
    expect(view.queryByTestId('workout-progress')).toBeNull();
  });
});
