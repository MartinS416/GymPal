import { Pressable, StyleSheet, View } from 'react-native';

import { Chevron } from '@/components/chevron';
import { StrainWarning } from '@/components/strain-warning';
import { Text } from '@/components/text';
import { colors, radius, spacing } from '@/constants/theme';
import { useSkin } from '@/skins/skin-context';
import type { WorkoutSummary } from '@/db/repositories/workouts';
import {
  strainSummaryForExercises,
  strainWarningText,
  type InjuryArea,
} from '@/lib/injuries';

export type WorkoutListItemProps = {
  workout: WorkoutSummary;
  onPress: () => void;
  /** Adds the plan the workout belongs to, for the list of everything. */
  showPlan?: boolean;
  /** The profile's injury selections, used for the strain warning. */
  injuries: InjuryArea[];
};

/** One workout in a list: its name and what it will take. */
export function WorkoutListItem({
  workout,
  onPress,
  showPlan = false,
  injuries,
}: WorkoutListItemProps) {
  const { skin } = useSkin();
  const exercises = `${workout.exerciseCount} exercise${workout.exerciseCount === 1 ? '' : 's'}`;
  const sets = `${workout.setCount} set${workout.setCount === 1 ? '' : 's'}`;
  const strain = strainSummaryForExercises(workout.exercises ?? [], injuries);
  const warning = strain.areas.length > 0
    ? strainWarningText(strain.areas, strain.exerciseCount)
    : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${workout.name}, ${exercises}, ${sets}${
        warning ? `. Warning: ${warning}` : ''
      }`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: skin.surface, borderColor: skin.border },
        pressed ? { backgroundColor: skin.surfaceMuted } : null,
      ]}
      testID={`workout-${workout.id}`}>
      <View style={styles.text}>
        <Text variant="bodyStrong">{workout.name}</Text>
        <Text variant="caption">
          {exercises} · {sets}
          {showPlan ? ` · ${workout.planName}` : ''}
        </Text>
        {strain.areas.length > 0 ? (
          <StrainWarning
            areas={strain.areas}
            exerciseCount={strain.exerciseCount}
            compact
          />
        ) : null}
      </View>
      <Chevron direction="right" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
