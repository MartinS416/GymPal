import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import type { KeyboardTypeOptions, StyleProp, TextInputProps, ViewStyle } from 'react-native';

import { Text } from '@/components/text';
import { colors, radius, spacing } from '@/constants/theme';
import { useSkin } from '@/skins/skin-context';

export type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  /** Unit suffix rendered inside the field, e.g. "cm" or "lb". */
  suffix?: string;
  /** Validation message. When present the field is marked invalid. */
  error?: string;
  /**
   * Marks the field as invalid without a message of its own.
   * Used by grouped fields where the message is shown under the last field.
   */
  invalid?: boolean;
  /** Non-validating helper text, hidden while an error is shown. */
  helper?: string;
  /** Light type and a tinted field for the inverted rest surface. */
  inverted?: boolean;
  /**
   * Tightens the horizontal padding for fields that share a row.
   * Keeps short values and their unit readable in narrow columns.
   */
  compact?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  autoCorrect?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  onFocus?: TextInputProps['onFocus'];
  onBlur?: () => void;
  maxLength?: number;
  /** Set false while a save is in flight so the value cannot change under it. */
  editable?: boolean;
  /** Optional wrapper style, used to lay fields out side by side. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Labelled text field.
 *
 * The label sits above the field, the unit (if any) sits inside the field on
 * the trailing edge, and validation messages appear underneath. Errors only
 * replace the helper line so the layout never shifts.
 */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  suffix,
  error,
  invalid = false,
  helper,
  inverted = false,
  compact = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete = 'off',
  autoCorrect = false,
  returnKeyType,
  onSubmitEditing,
  onFocus,
  onBlur,
  maxLength,
  editable = true,
  style,
  testID,
}: FieldProps) {
  const { skin } = useSkin();
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error) || invalid;

  const invertedPalette = {
    label: skin.onInvertedMuted,
    placeholder: skin.onInvertedFaint,
    text: skin.textOnInverted,
    border: skin.onInvertedFaint,
    fill: skin.onInvertedSoft,
    suffix: skin.onInvertedMuted,
    focus: skin.textOnInverted,
  };

  const palette = inverted
    ? invertedPalette
    : {
        label: hasError ? skin.danger : skin.textSecondary,
        placeholder: skin.textTertiary,
        text: skin.text,
        border: hasError ? skin.danger : skin.border,
        fill: hasError ? skin.dangerSurface : skin.field,
        suffix: skin.textTertiary,
        focus: skin.text,
      };

  return (
    <View style={style}>
      <Text variant="label" color={palette.label} style={styles.label}>
        {label}
      </Text>
      <View
        style={[
          styles.inputWrapper,
          compact ? styles.inputWrapperCompact : null,
          { borderColor: palette.border, backgroundColor: palette.fill },
          focused ? { borderColor: palette.focus } : null,
        ]}>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.placeholder}
          keyboardType={keyboardType}
          keyboardAppearance={skin.isDark ? 'dark' : 'light'}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          autoCorrect={autoCorrect}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          editable={editable}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          style={[styles.input, { color: palette.text }]}
        />
        {suffix ? (
          <Text variant="subheading" color={palette.suffix} style={styles.suffix}>
            {suffix}
          </Text>
        ) : null}
      </View>
      {hasError ? (
        <Text
          variant="caption"
          tone="danger"
          // Grouped fields mark themselves invalid without owning a message;
          // only a real message should become an alert.
          accessibilityRole={error ? 'alert' : undefined}
          style={styles.message}>
          {error}
        </Text>
      ) : helper ? (
        <Text variant="caption" color={inverted ? skin.onInvertedMuted : undefined} style={styles.message}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.sm,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.field,
    paddingHorizontal: spacing.base,
    minHeight: 52,
  },
  inputWrapperCompact: {
    paddingHorizontal: spacing.sm + spacing.xxs,
    gap: spacing.xs,
  },
  input: {
    flex: 1,
    // Without this the field keeps its intrinsic width and can push a row of
    // fields past the edge of the screen.
    minWidth: 0,
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
    paddingVertical: spacing.md,
    // Removes the default focus ring on web.
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  suffix: {},
  message: {
    marginTop: spacing.xs + spacing.xxs,
  },
});
