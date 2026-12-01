import { Pressable, StyleSheet } from 'react-native';

import { Chevron } from '@/components/chevron';
import { Text } from '@/components/text';
import { spacing } from '@/constants/theme';

export type BackLinkProps = {
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
};

/** The back control used by the screens that sit outside the tabs. */
export function BackLink({ onPress, disabled = false, testID }: BackLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.back,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
      testID={testID}>
      <Chevron direction="left" size={8} color="text" />
      <Text variant="subheading">Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
    paddingRight: spacing.sm,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
});
