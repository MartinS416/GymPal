import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { radius } from '@/constants/theme';
import { useSkin } from '@/skins/skin-context';

export type WorkoutProgressRailProps = {
  /** Work phases in the whole workout: every set, warm-up and drop. */
  total: number;
  /** Work phases already behind the phase in focus. */
  done: number;
  /** True while the page in focus is a set, so one blip is emphasised. */
  active: boolean;
  /** Drawn on the inverted rest surface. */
  inverted: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * A thin rail of one blip per work phase in the workout.
 *
 * The set bar under the exercise name shows the current exercise's plan; this
 * shows the whole workout, so the top of the screen answers "how much is left"
 * without another number to read. Finished work is inked, the set in hand is
 * half inked and stands a little taller — it is not done yet — and the rest
 * wait in the hairline colour.
 */
export function WorkoutProgressRail({
  total,
  done,
  active,
  inverted,
  style,
}: WorkoutProgressRailProps) {
  const { skin } = useSkin();

  if (total <= 0) {
    return null;
  }

  const filled = inverted ? skin.textOnInverted : skin.text;
  // The set in hand has been started but not logged, so it reads as a partial
  // fill rather than another completed blip.
  const partial = inverted ? skin.onInvertedMuted : skin.textTertiary;
  const waiting = inverted ? skin.onInvertedSoft : skin.border;
  // A dense workout gets tighter blips, so even forty sets stay one rail.
  const gap = total > 28 ? 2 : 3;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Workout progress"
      accessibilityValue={{ min: 0, max: total, now: Math.min(done, total) }}
      style={[styles.rail, { gap }, style]}
      testID="workout-progress">
      {Array.from({ length: total }, (_, index) => {
        const isDone = index < done;
        const isActive = active && index === done;
        return (
          <View
            key={index}
            testID={`progress-blip-${index + 1}`}
            style={[
              styles.blip,
              isActive ? styles.blipActive : null,
              { backgroundColor: isDone ? filled : isActive ? partial : waiting },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
    // The taller blip must not make the rail itself taller: it sits above the
    // header, and a rail that grew on the set in hand would shift the whole
    // page by a couple of points every time a rest began.
    height: 5,
  },
  blip: {
    flex: 1,
    height: 3,
    borderRadius: radius.pill,
  },
  blipActive: {
    height: 5,
  },
});
