import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Redirect, useRouter } from 'expo-router';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { LoadingScreen } from '@/components/loading-screen';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { Field } from '@/components/text-input';
import { spacing } from '@/constants/theme';
import { useKeyboardReveal } from '@/hooks/use-keyboard-reveal';
import {
  profileToForm,
  validateProfile,
  type Profile,
  type ProfileFormErrors,
  type ProfileFormValues,
} from '@/lib/profile';
import { feetInchesToCm, lbToKg, parseNumeric } from '@/lib/units';
import { useProfile } from '@/state/profile-context';

/** Clearance below a focused field: the pinned footer plus the field's label. */
const KEYBOARD_CLEARANCE = 220;

/**
 * Edit the name, height and weight entered during onboarding.
 *
 * The form starts from the stored profile and saves on demand; leaving without
 * saving keeps the old details. Only measurements the user actually changed
 * are written, so editing the name cannot round a subtly stored height or
 * weight through the displayed units.
 */
export default function ProfileDetailsScreen() {
  const { status, profile } = useProfile();

  if (status === 'loading') {
    return <LoadingScreen label="Loading your profile" />;
  }

  if (!profile) {
    return <Redirect href="/onboarding" />;
  }

  return <ProfileDetailsEditor profile={profile} />;
}

function ProfileDetailsEditor({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { updateProfile } = useProfile();
  const { scrollRef, revealField } = useKeyboardReveal(KEYBOARD_CLEARANCE);
  // Freeze what the form opened with. A profile write elsewhere (such as the
  // unit preference finishing while this screen opens) must not change what
  // counts as an untouched measurement.
  const [initial] = useState<ProfileFormValues>(() => profileToForm(profile));
  const initialName = useRef(profile.name).current;
  const [values, setValues] = useState<ProfileFormValues>(initial);
  const [touched, setTouched] = useState<
    Partial<Record<keyof ProfileFormErrors, boolean>>
  >({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const errors = useMemo(() => validateProfile(values), [values]);

  const errorFor = useCallback(
    (field: keyof ProfileFormErrors) =>
      touched[field] ? errors[field] : undefined,
    [errors, touched]
  );

  const update = useCallback((patch: Partial<ProfileFormValues>) => {
    // Editing after a failed save replaces the stale error with the new state.
    setError(null);
    setValues((previous) => ({ ...previous, ...patch }));
  }, []);

  const markTouched = useCallback((field: keyof ProfileFormErrors) => {
    setTouched((previous) =>
      previous[field] ? previous : { ...previous, [field]: true }
    );
  }, []);

  const close = useCallback(() => {
    // A deep link into this screen has nothing to go back to.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }, [router]);

  const save = useCallback(async () => {
    if (saving) {
      return;
    }

    setError(null);

    // Compare the entered text with what the form opened with, so an
    // untouched height or weight is never rewritten.
    const heightChanged =
      values.system === 'metric'
        ? values.heightCm.trim() !== initial.heightCm.trim()
        : values.heightFeet.trim() !== initial.heightFeet.trim() ||
          values.heightInches.trim() !== initial.heightInches.trim();
    const weightChanged = values.weight.trim() !== initial.weight.trim();
    const nameChanged = values.name.trim() !== initialName;

    if (!nameChanged && !heightChanged && !weightChanged) {
      close();
      return;
    }

    // Only a field the user is actually writing has to be valid. A stored
    // measurement can convert to a display value outside the accepted range
    // (100 cm reads as 3 ft 3 in), and that must not block a name change.
    const nextErrors = validateProfile(values);
    const blockingErrors = [
      nameChanged ? nextErrors.name : undefined,
      heightChanged ? nextErrors.height : undefined,
      weightChanged ? nextErrors.weight : undefined,
    ].filter((message): message is string => Boolean(message));

    if (blockingErrors.length > 0) {
      setTouched({
        name: nameChanged,
        height: heightChanged,
        weight: weightChanged,
      });
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(blockingErrors.join('. '));
      }
      return;
    }

    // Only the changed fields are written, in canonical units.
    const patch: Partial<Profile> = {};
    if (nameChanged) {
      patch.name = values.name.trim();
    }
    if (heightChanged) {
      if (values.system === 'metric') {
        const heightCm = parseNumeric(values.heightCm);
        if (heightCm === null) {
          return;
        }
        patch.heightCm = heightCm;
      } else {
        const feet = parseNumeric(values.heightFeet);
        if (feet === null) {
          return;
        }
        const inches = parseNumeric(values.heightInches) ?? 0;
        patch.heightCm = feetInchesToCm(feet, inches);
      }
    }
    if (weightChanged) {
      const weight = parseNumeric(values.weight);
      if (weight === null) {
        return;
      }
      patch.weightKg = values.system === 'metric' ? weight : lbToKg(weight);
    }

    setSaving(true);
    try {
      await updateProfile(patch);
      // The user may have left the screen while the write was finishing.
      if (mounted.current) {
        close();
      }
    } catch {
      if (!mounted.current) {
        return;
      }
      setError('Could not save your details. Please try again.');
      setSaving(false);
    }
  }, [close, initial, initialName, saving, updateProfile, values]);

  const isMetric = values.system === 'metric';
  const heightError = errorFor('height');
  const weightError = errorFor('weight');

  const measurementFieldProps = {
    compact: true,
    onFocus: revealField,
    style: styles.measurementField,
  };

  return (
    <Screen
      scrollRef={scrollRef}
      footer={
        <View style={styles.footer} testID="profile-footer">
          {error ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label="Save"
            onPress={() => void save()}
            loading={saving}
            testID="profile-save"
          />
        </View>
      }>
      <BackLink onPress={close} disabled={saving} testID="profile-back" />

      <View style={styles.content}>
        <Text variant="eyebrow">PROFILE</Text>
        <Text variant="title" style={styles.title}>
          Your details
        </Text>
        <Text variant="body" tone="textSecondary" style={styles.lead}>
          Your name greets you every day. Height and weight size your plans and
          track your progress.
        </Text>
      </View>

      <View style={styles.form}>
        <Field
          label="Name"
          value={values.name}
          onChangeText={(name) => update({ name })}
          onBlur={() => markTouched('name')}
          onFocus={revealField}
          placeholder="Alex Carter"
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="next"
          maxLength={40}
          editable={!saving}
          error={errorFor('name')}
          testID="profile-name"
        />

        <View style={styles.measureBlock}>
          <View style={styles.measurements} testID="profile-measurements">
            {isMetric ? (
              <Field
                label="Height"
                value={values.heightCm}
                onChangeText={(heightCm) => update({ heightCm })}
                onBlur={() => markTouched('height')}
                placeholder="180"
                suffix="cm"
                keyboardType="number-pad"
                editable={!saving}
                invalid={Boolean(heightError)}
                testID="profile-height"
                {...measurementFieldProps}
              />
            ) : (
              <>
                <Field
                  label="Feet"
                  value={values.heightFeet}
                  onChangeText={(heightFeet) => update({ heightFeet })}
                  onBlur={() => markTouched('height')}
                  placeholder="5"
                  suffix="ft"
                  keyboardType="number-pad"
                  editable={!saving}
                  invalid={Boolean(heightError)}
                  testID="profile-height-feet"
                  {...measurementFieldProps}
                />
                <Field
                  label="Inches"
                  value={values.heightInches}
                  onChangeText={(heightInches) => update({ heightInches })}
                  onBlur={() => markTouched('height')}
                  placeholder="11"
                  suffix="in"
                  keyboardType="number-pad"
                  editable={!saving}
                  invalid={Boolean(heightError)}
                  testID="profile-height-inches"
                  {...measurementFieldProps}
                />
              </>
            )}

            <Field
              label="Weight"
              value={values.weight}
              onChangeText={(weight) => update({ weight })}
              onBlur={() => markTouched('weight')}
              placeholder={isMetric ? '80' : '176'}
              suffix={isMetric ? 'kg' : 'lb'}
              keyboardType="decimal-pad"
              editable={!saving}
              invalid={Boolean(weightError)}
              testID="profile-weight"
              {...measurementFieldProps}
            />
          </View>

          {heightError || weightError ? (
            <View
              style={styles.errorSummary}
              accessible
              accessibilityLiveRegion="polite"
              testID="profile-errors">
              {heightError ? (
                <Text variant="caption" tone="danger">
                  {heightError}
                </Text>
              ) : null}
              {weightError ? (
                <Text variant="caption" tone="danger">
                  {weightError}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <Text variant="caption" tone="textTertiary">
          Height and weight use the units chosen under Measurement units in
          Settings.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    marginTop: spacing.xxxl,
    gap: spacing.sm,
  },
  title: {
    marginTop: spacing.xxs,
  },
  lead: {
    marginTop: spacing.xs,
  },
  form: {
    marginTop: spacing.xxl,
    gap: spacing.xl,
  },
  measurements: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  measureBlock: {
    gap: spacing.sm,
  },
  measurementField: {
    flex: 1,
    minWidth: 0,
  },
  errorSummary: {
    gap: spacing.xs,
  },
  footer: {
    gap: spacing.sm,
  },
});
