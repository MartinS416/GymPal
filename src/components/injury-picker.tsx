import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { colors, radius, spacing } from '@/constants/theme';
import { activateOnSpace } from '@/lib/keyboard';
import { useSkin } from '@/skins/skin-context';
import {
  INJURY_DEFINITIONS,
  normalizeInjuries,
  type InjuryArea,
} from '@/lib/injuries';

export type InjuryPickerProps = {
  selected: readonly InjuryArea[];
  onChange: (next: InjuryArea[]) => void;
};

/**
 * The common injury areas, as a multi-select list.
 *
 * "None of these" is a real option: the profile always stores a list, and an
 * empty list means the user asked for no warnings. Tapping a selected area
 * removes it, so the choice is reversible before the step is finished.
 */
export function InjuryPicker({ selected, onChange }: InjuryPickerProps) {
  const { skin } = useSkin();
  const chosen = new Set(normalizeInjuries(selected));

  const toggle = (area: InjuryArea) => {
    const next = chosen.has(area)
      ? [...chosen].filter((item) => item !== area)
      : [...chosen, area];
    onChange(normalizeInjuries(next));
  };

  return (
    <View style={styles.container}>
      <Text variant="label" tone="textSecondary">
        Select all that apply
      </Text>

      <View style={styles.options}>
        <InjuryOption
          label="None of these"
          hint="No injury warnings for now"
          checked={chosen.size === 0}
          onPress={() => onChange([])}
          testID="injury-none"
        />
        {INJURY_DEFINITIONS.map((injury) => (
          <InjuryOption
            key={injury.id}
            label={injury.label}
            hint={injury.hint}
            checked={chosen.has(injury.id)}
            onPress={() => toggle(injury.id)}
            testID={`injury-${injury.id}`}
          />
        ))}
      </View>

      <View style={[styles.note, { borderColor: skin.border }]}>
        <Text variant="caption" tone="textSecondary">
          Warnings are general guidance, not medical advice. Check with a
          clinician if you are unsure whether a movement is safe for you.
        </Text>
      </View>
    </View>
  );
}

function InjuryOption({
  label,
  hint,
  checked,
  onPress,
  testID,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { skin } = useSkin();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      // React Native Web does not derive aria-checked from accessibilityState,
      // so the web checkbox would report unchecked without this.
      aria-checked={checked}
      accessibilityLabel={`${label}. ${hint}`}
      onKeyDown={(event) => activateOnSpace(event, onPress)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: checked ? skin.accentSoft : skin.surface,
          borderColor: checked ? skin.accent : skin.border,
        },
        pressed ? styles.optionPressed : null,
      ]}
      testID={testID}>
      <View style={styles.optionText}>
        <Text variant="bodyStrong" color={checked ? skin.onAccentSoft : skin.text}>
          {label}
        </Text>
        <Text variant="caption" color={checked ? skin.onAccentSoft : skin.textSecondary}>
          {hint}
        </Text>
      </View>
      <View
        aria-hidden={true}
        style={[
          styles.check,
          {
            borderColor: checked ? skin.accent : skin.borderStrong,
            backgroundColor: checked ? skin.accent : 'transparent',
          },
        ]}>
        {checked ? (
          <Text style={[styles.checkMark, { color: skin.onAccent }]}>✓</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  options: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  option: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.base,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  optionPressed: {
    opacity: 0.65,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
  },
  note: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
