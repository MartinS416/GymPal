import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BrandHeader } from '@/components/brand-header';
import { Button } from '@/components/button';
import { InjuryPicker } from '@/components/injury-picker';
import { ProgressSteps } from '@/components/progress-steps';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { Field } from '@/components/text-input';
import { Text } from '@/components/text';
import { spacing } from '@/constants/theme';
import { useKeyboardReveal } from '@/hooks/use-keyboard-reveal';
import {
  convertUnits,
  emptyProfileForm,
  hasErrors,
  toProfile,
  validateProfile,
  type ProfileFormErrors,
  type ProfileFormValues,
} from '@/lib/profile';
import type { MeasurementSystem } from '@/lib/units';
import { useProfile } from '@/state/profile-context';

const UNIT_OPTIONS: { value: MeasurementSystem; label: string }[] = [
  { value: 'metric', label: 'Metric' },
  { value: 'imperial', label: 'Imperial' },
];

const UNIT_HELP: Record<MeasurementSystem, string> = {
  metric: 'Height in centimetres, weight in kilograms.',
  imperial: 'Height in feet and inches, weight in pounds.',
};

const STEPS = [
  {
    title: 'What should we call you?',
    body: 'Your name greets you every time you open GymPal.',
  },
  {
    title: 'A few numbers about you',
    body: 'Height and weight let GymPal size your plans and track your progress.',
  },
  {
    title: 'Anything we should protect?',
    body: 'Select any areas you have injured. GymPal will flag exercises that may put extra strain on them.',
  },
] as const;

const STEP_NAME = 0;
const STEP_MEASUREMENTS = 1;
const STEP_INJURIES = 2;
const STEP_COUNT = STEPS.length;

/** Clearance below a focused field: the pinned footer plus the unit row. */
const MEASUREMENT_KEYBOARD_CLEARANCE = 240;

/**
 * Onboarding.
 *
 * A three step flow: the name, the measurements, then the common injury areas
 * GymPal should warn about. Each step only validates its own fields; the
 * profile is written to the encrypted database on the last step.
 */
export default function OnboardingScreen() {
  const router = useRouter();
  const { saveProfile, profile } = useProfile();
  const { scrollRef, revealField } = useKeyboardReveal(MEASUREMENT_KEYBOARD_CLEARANCE);

  const [step, setStep] = useState(STEP_NAME);
  const [values, setValues] = useState<ProfileFormValues>(emptyProfileForm);
  const [touched, setTouched] = useState<Partial<Record<keyof ProfileFormErrors, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const errors = useMemo(() => validateProfile(values), [values]);

  const errorFor = useCallback(
    (field: keyof ProfileFormErrors) => (touched[field] ? errors[field] : undefined),
    [errors, touched]
  );

  const update = useCallback((patch: Partial<ProfileFormValues>) => {
    setValues((previous) => ({ ...previous, ...patch }));
    setSubmitError(null);
  }, []);

  const markTouched = useCallback((field: keyof ProfileFormErrors) => {
    setTouched((previous) => (previous[field] ? previous : { ...previous, [field]: true }));
  }, []);

  const handleSystemChange = useCallback((system: MeasurementSystem) => {
    setValues((previous) => convertUnits(previous, system));
  }, []);

  const handleNext = useCallback(() => {
    markTouched('name');
    if (errors.name) {
      return;
    }
    setStep(STEP_MEASUREMENTS);
  }, [errors.name, markTouched]);

  const announceMeasurementErrors = useCallback((nextErrors: ProfileFormErrors) => {
    if (Platform.OS !== 'ios') {
      return;
    }
    const message = [nextErrors.height, nextErrors.weight].filter(Boolean).join('. ');
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const handleMeasurementsNext = useCallback(() => {
    setTouched((previous) => ({ ...previous, height: true, weight: true }));

    const nextErrors = validateProfile(values);
    if (hasErrors(nextErrors)) {
      announceMeasurementErrors(nextErrors);
      return;
    }

    // The next step has no fields, so dismiss the keypad rather than leaving
    // it over the injury list.
    Keyboard.dismiss();
    setStep(STEP_INJURIES);
  }, [announceMeasurementErrors, values]);

  const handleBack = useCallback(() => {
    setStep((current) =>
      current === STEP_INJURIES ? STEP_MEASUREMENTS : STEP_NAME
    );
  }, []);

  const handleSubmit = useCallback(async () => {
    setTouched({ name: true, height: true, weight: true });

    const nextErrors = validateProfile(values);
    if (hasErrors(nextErrors)) {
      // Send the user to the step that owns the first problem.
      announceMeasurementErrors(nextErrors);
      setStep(nextErrors.name ? STEP_NAME : STEP_MEASUREMENTS);
      return;
    }

    const profile = toProfile(values);
    if (!profile) {
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      // The profile is written to the encrypted database before the app
      // moves on, so a restart never loses it.
      await saveProfile(profile);
    } catch {
      setSubmitError('Could not save your profile. Please try again.');
      setSubmitting(false);
      return;
    }
  }, [announceMeasurementErrors, saveProfile, values]);

  // Navigation happens once the profile has been written to the database, so
  // the home screen never renders without a name.
  useEffect(() => {
    if (profile) {
      router.replace('/(tabs)/home');
    }
  }, [profile, router]);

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
        step === STEP_NAME ? (
          <Button label="Continue" onPress={handleNext} testID="onboarding-continue" />
        ) : step === STEP_MEASUREMENTS ? (
          <View style={styles.footerRow}>
            <Button
              label="Back"
              variant="secondary"
              onPress={handleBack}
              style={styles.footerBack}
              testID="onboarding-back"
            />
            <Button
              label="Continue"
              onPress={handleMeasurementsNext}
              style={styles.footerPrimary}
              testID="onboarding-next"
            />
          </View>
        ) : (
          <View style={styles.footerRow}>
            <Button
              label="Back"
              variant="secondary"
              onPress={handleBack}
              style={styles.footerBack}
              testID="onboarding-back"
            />
            <Button
              label="Get Started"
              onPress={handleSubmit}
              loading={submitting}
              style={styles.footerPrimary}
              testID="onboarding-submit"
            />
          </View>
        )
      }>
      <BrandHeader />

      <ProgressSteps current={step} total={STEP_COUNT} style={styles.progress} />

      <View style={styles.intro}>
        <Text variant="heading">{STEPS[step].title}</Text>
        <Text variant="body" tone="textSecondary">
          {STEPS[step].body}
        </Text>
      </View>

      <View style={styles.form}>
        {step === STEP_NAME ? (
          <Field
            label="Name"
            value={values.name}
            onChangeText={(name) => update({ name })}
            onBlur={() => markTouched('name')}
            placeholder="Alex Carter"
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="next"
            onSubmitEditing={handleNext}
            error={errorFor('name')}
            maxLength={40}
            testID="field-name"
          />
        ) : step === STEP_MEASUREMENTS ? (
          <>
            <View style={styles.measureBlock}>
              <View style={styles.measurements} testID="measurement-fields">
                {isMetric ? (
                  <Field
                    label="Height"
                    value={values.heightCm}
                    onChangeText={(heightCm) => update({ heightCm })}
                    onBlur={() => markTouched('height')}
                    placeholder="180"
                    suffix="cm"
                    {...measurementFieldProps}
                    keyboardType="number-pad"
                    invalid={Boolean(heightError)}
                    testID="field-height"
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
                      {...measurementFieldProps}
                      keyboardType="number-pad"
                      invalid={Boolean(heightError)}
                      testID="field-height-feet"
                    />
                    <Field
                      label="Inches"
                      value={values.heightInches}
                      onChangeText={(heightInches) => update({ heightInches })}
                      onBlur={() => markTouched('height')}
                      placeholder="11"
                      suffix="in"
                      {...measurementFieldProps}
                      keyboardType="number-pad"
                      invalid={Boolean(heightError)}
                      testID="field-height-inches"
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
                  {...measurementFieldProps}
                  keyboardType="decimal-pad"
                  invalid={Boolean(weightError)}
                  testID="field-weight"
                />
              </View>

              {heightError || weightError ? (
                <View
                  style={styles.errorSummary}
                  accessible
                  accessibilityLiveRegion="polite"
                  testID="measurement-errors">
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

            <View style={styles.units}>
              <Text variant="label" tone="textSecondary">
                Units
              </Text>
              <SegmentedControl
                options={UNIT_OPTIONS}
                value={values.system}
                onChange={handleSystemChange}
                label="Measurement units"
                testID="units"
              />
              <Text variant="caption">{UNIT_HELP[values.system]}</Text>
            </View>
          </>
        ) : (
          <InjuryPicker
            selected={values.injuries}
            onChange={(injuries) => update({ injuries })}
          />
        )}

        {submitError ? (
          <Text variant="caption" tone="danger" accessibilityRole="alert" testID="onboarding-submit-error">
            {submitError}
          </Text>
        ) : null}
      </View>

      {step === STEP_NAME ? (
        <View style={styles.footnote}>
          <Text variant="caption">
            No account needed. GymPal works offline and never sends your details anywhere.
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: {
    marginTop: spacing.xxl,
  },
  intro: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  form: {
    marginTop: spacing.xl,
    gap: spacing.xl,
  },
  units: {
    gap: spacing.sm,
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
  footnote: {
    marginTop: spacing.xxl,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  footerBack: {
    flexGrow: 0,
    flexBasis: 96,
  },
  footerPrimary: {
    flex: 1,
  },
});
