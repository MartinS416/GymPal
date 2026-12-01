import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Text } from '@/components/text';
import { radius, spacing } from '@/constants/theme';
import { useSkin } from '@/skins/skin-context';
import {
  normalizeInjuries,
  strainWarningText,
  type InjuryArea,
} from '@/lib/injuries';

export type StrainWarningProps = {
  areas: readonly InjuryArea[];
  /** When set, the warning describes a workout rather than one exercise. */
  exerciseCount?: number;
  /** Explanations for the individual exercise warnings, read out by screen readers. */
  reasons?: readonly string[];
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * A small, quiet injury warning.
 *
 * The outlined mark carries the warning without relying on colour alone, and
 * the text states which selected area may be strained. It is a hint, not a
 * diagnosis, so it stays inline instead of blocking an action.
 */
export function StrainWarning({
  areas,
  exerciseCount,
  reasons,
  compact = false,
  style,
}: StrainWarningProps) {
  const { skin } = useSkin();
  const selected = normalizeInjuries(areas);
  if (selected.length === 0) {
    return null;
  }

  const text = strainWarningText(selected, exerciseCount);
  const detail = reasons?.filter(Boolean).join(' ');

  return (
    <View
      accessible
      accessibilityLabel={`Warning: ${text}.${detail ? ` ${detail}` : ''}`}
      style={[
        styles.badge,
        compact ? styles.compact : null,
        { backgroundColor: skin.dangerSurface },
        style,
      ]}>
      <View style={[styles.mark, { borderColor: skin.danger }]}>
        <Text style={[styles.markText, { color: skin.danger }]}>!</Text>
      </View>
      <Text
        variant="caption"
        tone="danger"
        numberOfLines={2}
        style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderRadius: radius.sm,
    paddingVertical: spacing.xs + 1,
    paddingHorizontal: spacing.sm,
  },
  compact: {
    paddingVertical: spacing.xxs + 1,
    paddingHorizontal: spacing.xs + 2,
  },
  mark: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  text: {
    flexShrink: 1,
  },
});
