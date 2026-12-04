import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';

import { Button } from '@/components/button';
import { StrainWarning } from '@/components/strain-warning';
import { Field } from '@/components/text-input';
import { Text } from '@/components/text';
import { TimerRing } from '@/components/timer-ring';
import { WorkoutProgressRail } from '@/components/workout-progress-rail';
import { radius, spacing } from '@/constants/theme';
import { useKeyboardReveal } from '@/hooks/use-keyboard-reveal';
import { useProfile } from '@/state/profile-context';
import { useSkin } from '@/skins/skin-context';
import { enabledInjuries, strainRisksForExercise } from '@/lib/injuries';
import type { SessionPhaseView, SessionSetChip } from '@/workouts/session-view';

export type SessionPhasePageProps = {
  view: SessionPhaseView;
  /** Fades the overdue rest countdown, on the live page and its preview alike. */
  blink: Animated.Value;
  /** Distance to the top of the safe area, for the scroll padding. */
  topInset: number;
  menuOpen: boolean;
  dotsRotate: ReturnType<Animated.Value['interpolate']>;
  onToggleMenu: () => void;
  onOpenPicker: () => void;
  onWeightChange: (value: string) => void;
  onRepsChange: (value: string) => void;
  /** Keyboard and screen-reader alternative to the horizontal swipe. */
  onPrevious: () => void;
  onNext: () => void;
  canPrevious: boolean;
  canNext: boolean;
  onAddSet: () => void;
  onSkipSupersetMember: () => void;
  onSkipWarmup: () => void;
  onSkipRemainingDrops: () => void;
  inputError: string | null;
  saving: boolean;
  confirmingFinish: boolean;
  onCancelFinish: () => void;
  onShowFinish: () => void;
  onFinish: () => void;
};

/**
 * How far above the keyboard a focused field is scrolled.
 *
 * Covers the action bar that now rides above the numpad, plus a little air, so
 * the field being typed into and the button that follows it stay in view.
 */
const KEYBOARD_CLEARANCE = 104;

/**
 * Rounds a typed value to a step.
 *
 * The field stays the source of truth, so a value the user typed by hand steps
 * from exactly what is on screen. An empty field steps up from zero.
 */
function stepValue(raw: string, direction: -1 | 1, step: number, decimals: number): string {
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  const base = Number.isFinite(parsed) ? parsed : 0;
  const next = Math.max(0, base + direction * step);
  return decimals > 0 ? String(Number(next.toFixed(decimals))) : String(Math.round(next));
}

/**
 * The number a stepper works from.
 *
 * An empty field steps from its grey hint, so a suggested 100 kg becomes
 * 102.5 kg instead of 2.5 kg. Pressing the button is the input: nothing is
 * saved until it, or typing, puts a real value in the field.
 */
function stepBase(value: string, placeholder: string | null): string {
  return value.trim() === '' && placeholder ? placeholder : value;
}

/**
 * One phase of the workout, drawn full screen.
 *
 * The screen renders this twice while a swipe is in flight — once for the phase
 * being left and once for the phase arriving — so the incoming phase is already
 * drawn as it slides in, instead of an empty gap that fills in after loading.
 *
 * The clock owns the middle of the screen and nothing repeats its number: the
 * whole-workout time sits quietly in the header, and the only other timer is
 * the set or rest clock in the ring. Set management lives in the set bar under
 * the exercise name, and finishing lives in the header, so the bottom of the
 * screen is left to the two actions of the moment.
 */
export function SessionPhasePage({
  view,
  blink,
  topInset,
  menuOpen,
  dotsRotate,
  onToggleMenu,
  onOpenPicker,
  onWeightChange,
  onRepsChange,
  onPrevious,
  onNext,
  canPrevious,
  canNext,
  onAddSet,
  onSkipSupersetMember,
  onSkipWarmup,
  onSkipRemainingDrops,
  inputError,
  saving,
  confirmingFinish,
  onCancelFinish,
  onShowFinish,
  onFinish,
}: SessionPhasePageProps) {
  const { skin } = useSkin();
  const { profile } = useProfile();
  const { scrollRef, revealField } = useKeyboardReveal(KEYBOARD_CLEARANCE);
  const isRest = view.isRest;
  const bodyInk = isRest ? skin.textOnInverted : skin.text;
  const mutedInk = isRest ? skin.onInvertedMuted : skin.textSecondary;
  const faintInk = isRest ? skin.onInvertedFaint : skin.textTertiary;
  const risks = !isRest && view.exercise
    ? strainRisksForExercise(view.exercise, enabledInjuries(profile))
    : [];

  // A plate pair is the useful step for a barbell, and a rep for reps.
  const weightStep = view.weightUnit === 'lb' ? 5 : 2.5;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isRest ? skin.inverted : skin.background },
      ]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.scroll, { paddingTop: topInset + spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never">
          {/*
            How far through the whole workout this page sits. One thin blip per
            work phase, inked behind the user and waiting ahead, so progress is
            readable at the top of the screen without another number. It stays
            on the recap too, where it is finally full.
          */}
          {view.progress.total > 0 ? (
            <WorkoutProgressRail
              total={view.progress.total}
              done={view.progress.done}
              active={view.progress.active}
              inverted={isRest}
              style={styles.progressRail}
            />
          ) : null}

          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Swap exercise"
              onPress={onOpenPicker}
              style={styles.namePress}>
              <Text
                variant="title"
                color={bodyInk}
                numberOfLines={2}
                style={styles.exerciseName}>
                {view.title}
              </Text>
            </Pressable>
            <View style={styles.headerMeta}>
              {/*
                The workout's own clock, named so it cannot be mistaken for
                the set or rest timer. It is hidden on the recap, where the
                summary already shows the same total time.
              */}
              {view.phase ? (
                <Text
                  variant="caption"
                  color={faintInk}
                  style={styles.totalClock}
                  accessibilityLabel={`Total workout time ${view.totalClock}`}
                  testID="workout-total-clock">
                  Total {view.totalClock}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Finish workout"
                onPress={onShowFinish}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.finish,
                  pressed ? styles.pressed : null,
                ]}
                testID="finish-workout">
                <Text variant="label" color={bodyInk}>
                  Finish
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={menuOpen ? 'Close options' : 'More options'}
                accessibilityState={{ expanded: menuOpen }}
                onPress={onToggleMenu}
                hitSlop={12}
                style={({ pressed }) => [
                  styles.dotsTrigger,
                  pressed ? styles.dotsTriggerPressed : null,
                ]}
                testID="edit-workout">
                <Animated.View style={[styles.dots, { transform: [{ rotate: dotsRotate }] }]}>
                  <View style={[styles.dot, { backgroundColor: bodyInk }]} />
                  <View style={[styles.dot, { backgroundColor: bodyInk }]} />
                  <View style={[styles.dot, { backgroundColor: bodyInk }]} />
                </Animated.View>
              </Pressable>
            </View>
          </View>

          {/*
            The plan for the exercise in focus. The completed sets are filled,
            the set in hand is outlined and the rest wait their turn; the + adds
            a set without giving the destructive − the same weight as the clock.
          */}
          {view.phase && view.setChips.length > 0 ? (
            <SetBar
              chips={view.setChips}
              canAddSet={view.canAddSet}
              onAddSet={onAddSet}
              isRest={isRest}
            />
          ) : null}

          <Text
            variant="caption"
            color={mutedInk}
            style={styles.underName}>
            {view.subtitle}
          </Text>
          {risks.length > 0 ? (
            <StrainWarning
              areas={risks.map((risk) => risk.area)}
              reasons={risks.map((risk) => risk.reason)}
              style={styles.strainWarning}
            />
          ) : null}
          {view.nextHint ? (
            <Text
              variant="caption"
              color={faintInk}
              style={styles.nextExercise}>
              {view.nextHint}
            </Text>
          ) : null}
          {view.instruction ? (
            <Text
              variant="caption"
              color={faintInk}
              style={styles.phaseInstruction}>
              {view.instruction}
            </Text>
          ) : null}

          {view.phase ? (
            <View style={styles.ring}>
              <TimerRing
                value={view.ringValue}
                label={view.ringLabel}
                progress={isRest ? view.ringProgress : undefined}
                // A set is open ended, so it breathes; only the rest has a
                // finite amount to deplete.
                pulse={!isRest}
                inverted={isRest}
                valueColor={view.restOverdue ? skin.dangerBright : undefined}
                valueOpacity={view.restOverdue ? blink : undefined}
              />
            </View>
          ) : view.summary ? (
            <View style={styles.summary} testID="session-summary">
              <View style={styles.summaryRow}>
                <SummaryStat
                  label="Total weight moved"
                  value={view.summary.volume}
                  inverted={isRest}
                  testID="summary-volume"
                />
                <SummaryStat
                  label="Active time"
                  value={view.summary.activeTime}
                  inverted={isRest}
                  testID="summary-active"
                />
              </View>
              <View style={styles.summaryRow}>
                <SummaryStat
                  label="Rest time"
                  value={view.summary.restTime}
                  inverted={isRest}
                  testID="summary-rest"
                />
                <SummaryStat
                  label="Total time"
                  value={view.summary.totalTime}
                  inverted={isRest}
                  testID="summary-total"
                />
              </View>
            </View>
          ) : null}

          {/*
            The fields stay live through the rest, so the set that was just
            logged can still be corrected. The label above them names the set
            they belong to, and the previous session's numbers sit alongside so
            progressive overload needs no memory.
          */}
          {view.phase ? (
            <>
              <View style={styles.inputMeta}>
                <Text variant="label" color={mutedInk}>
                  {view.editingHint}
                </Text>
                {view.previousHint ? (
                  <Text variant="caption" color={faintInk} testID="previous-hint">
                    {view.previousHint}
                  </Text>
                ) : null}
              </View>
              <View style={styles.inputs}>
                <Field
                  label={`Weight (${view.weightUnit})`}
                  value={view.weightValue}
                  onChangeText={onWeightChange}
                  onStep={(direction) =>
                    onWeightChange(
                      stepValue(stepBase(view.weightValue, view.weightPlaceholder), direction, weightStep, 1)
                    )
                  }
                  decrementLabel="Decrease weight"
                  incrementLabel="Increase weight"
                  onFocus={revealField}
                  keyboardType="decimal-pad"
                  placeholder={view.weightPlaceholder ?? undefined}
                  inverted={isRest}
                  editable={!saving}
                  style={styles.input}
                  testID="set-weight"
                />
                <Field
                  label={view.isAmrap ? 'Actual reps' : 'Reps'}
                  value={view.repsValue}
                  onChangeText={onRepsChange}
                  onStep={(direction) =>
                    onRepsChange(stepValue(stepBase(view.repsValue, view.repsPlaceholder), direction, 1, 0))
                  }
                  decrementLabel="Decrease reps"
                  incrementLabel="Increase reps"
                  onFocus={revealField}
                  keyboardType="number-pad"
                  placeholder={view.repsPlaceholder ?? undefined}
                  inverted={isRest}
                  editable={!saving}
                  style={styles.input}
                  testID="set-reps"
                />
              </View>
              {view.nextSetHint ? (
                <Text variant="caption" color={faintInk} style={styles.nextSet} testID="next-set-hint">
                  {view.nextSetHint}
                </Text>
              ) : null}
            </>
          ) : null}

          {view.isAmrap && view.minReps !== null ? (
            <Text variant="caption" color={mutedInk}>
              Minimum guidance: {view.minReps} reps
            </Text>
          ) : null}
          {inputError ? (
            <Text variant="caption" color={isRest ? skin.dangerBright : skin.danger}>
              {inputError}
            </Text>
          ) : null}
          {view.showSkipSuperset ? (
            <Button
              label="Skip Exercise"
              variant="secondary"
              size="md"
              onPress={onSkipSupersetMember}
              testID="skip-superset-member"
            />
          ) : null}
          {view.showSkipWarmup ? (
            <Button
              label="Skip Warm-Up"
              variant="secondary"
              size="md"
              onPress={onSkipWarmup}
              testID="skip-warmup"
            />
          ) : null}
          {view.hasRemainingDropSteps ? (
            <Button
              label="Skip Remaining Drops"
              variant="secondary"
              size="md"
              disabled={saving}
              onPress={onSkipRemainingDrops}
              testID="skip-remaining-drops"
            />
          ) : null}
        </ScrollView>

        {/*
          The action bar sits inside the keyboard-avoiding view, so the numpad
          lifts Back and Log Set above itself instead of covering them.
        */}
        <View style={styles.footer}>
          {view.phase && !confirmingFinish ? (
            <View style={styles.navRow}>
              <Button
                label="Back"
                variant="secondary"
                size="md"
                inverted={isRest}
                disabled={!canPrevious || saving}
                onPress={onPrevious}
                style={styles.navButton}
                testID="session-previous"
              />
              <Button
                label={isRest ? 'Finish Rest' : 'Log Set'}
                size="md"
                inverted={isRest}
                disabled={!canNext}
                loading={saving}
                onPress={onNext}
                style={styles.navButton}
                testID="session-next"
              />
            </View>
          ) : null}
          {/*
            Once the timeline is done, finishing is the only action left, so it
            returns to the bottom of the screen where the thumb already is.
          */}
          {!view.phase && view.summary && !confirmingFinish ? (
            <Button
              label="Finish Workout"
              size="md"
              disabled={saving}
              onPress={onShowFinish}
              testID="finish-workout-complete"
            />
          ) : null}
          {confirmingFinish ? (
            <View style={styles.confirm}>
              <Text variant="subheading" color={bodyInk}>
                Finish workout?
              </Text>
              <View style={styles.confirmActions}>
                <Button
                  label="Keep Training"
                  variant="secondary"
                  size="md"
                  inverted={isRest}
                  onPress={onCancelFinish}
                  style={styles.confirmButton}
                  testID="cancel-finish"
                />
                <Button
                  label="Finish"
                  size="md"
                  inverted={isRest}
                  onPress={onFinish}
                  loading={saving}
                  style={styles.confirmButton}
                  testID="confirm-finish"
                />
              </View>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * The plan for the exercise in focus: one chip per planned set, plus the + that
 * adds another. Completed sets are filled, the set in hand is outlined, and the
 * rest sit quiet — read at a glance, without competing with the clock.
 */
function SetBar({
  chips,
  canAddSet,
  onAddSet,
  isRest,
}: {
  chips: SessionSetChip[];
  canAddSet: boolean;
  onAddSet: () => void;
  isRest: boolean;
}) {
  const { skin } = useSkin();

  // Every chip is drawn against the page it sits on, never against an assumed
  // white or black surface: the ink, the hairline and the fill all come from
  // the same palette the page uses, so no set number can disappear into the
  // background on either the light work screen or the dark rest screen.
  const pageInk = isRest ? skin.textOnInverted : skin.text;
  // The impending set is de-emphasised by its fill and hairline, not by an ink
  // so faint it fails contrast on a coloured rest surface.
  const quietInk = isRest ? skin.textOnInverted : skin.textSecondary;
  const hairline = isRest ? skin.onInvertedFaint : skin.borderStrong;
  const pageSurface = isRest ? skin.inverted : skin.background;

  const appearance = (chip: SessionSetChip): { container: ViewStyle; ink: string } => {
    if (chip.state === 'done') {
      return {
        container: { backgroundColor: pageInk, borderColor: pageInk },
        ink: pageSurface,
      };
    }
    if (chip.state === 'current') {
      return {
        container: { backgroundColor: 'transparent', borderColor: pageInk, borderWidth: 2 },
        ink: pageInk,
      };
    }
    return {
      container: {
        // A quiet fill as well as a hairline, so an upcoming set is a chip on
        // any background instead of an outline that can vanish into it.
        backgroundColor: isRest ? skin.onInvertedSoft : skin.surfaceMuted,
        borderColor: hairline,
      },
      ink: quietInk,
    };
  };

  return (
    <View style={styles.setBar} testID="set-bar">
      {chips.map((chip) => {
        const look = appearance(chip);
        return (
          <View
            key={chip.setNumber}
            accessible
            accessibilityLabel={`Set ${chip.setNumber} ${
              chip.state === 'done' ? 'complete' : chip.state === 'current' ? 'current' : 'upcoming'
            }`}
            style={[styles.setChip, look.container]}
            testID={`set-chip-${chip.setNumber}`}>
            <Text variant="caption" color={look.ink}>
              {chip.setNumber}
            </Text>
          </View>
        );
      })}
      {canAddSet ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add set"
          onPress={onAddSet}
          hitSlop={8}
          style={({ pressed }) => [
            styles.setChip,
            styles.setChipAction,
            {
              borderColor: hairline,
              backgroundColor: pressed
                ? (isRest ? skin.onInvertedSoft : skin.surfaceMuted)
                : 'transparent',
            },
          ]}
          testID="add-set">
          <Text variant="caption" color={pageInk}>
            +
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function SummaryStat({
  label,
  value,
  inverted,
  testID,
}: {
  label: string;
  value: string;
  inverted: boolean;
  testID: string;
}) {
  const { skin } = useSkin();
  return (
    <View style={styles.summaryStat} testID={testID}>
      <Text variant="eyebrow" color={inverted ? skin.onInvertedMuted : skin.textSecondary}>
        {label}
      </Text>
      <Text variant="metric" color={inverted ? skin.textOnInverted : skin.text} style={styles.summaryValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // The screen is driven by swipes, so a drag must not select text.
    userSelect: 'none',
  },
  flex: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.base,
  },
  namePress: {
    flex: 1,
  },
  headerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  totalClock: {
    fontVariant: ['tabular-nums'],
  },
  finish: {
    // A 44pt target, even though the label is only 18pt tall.
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxs,
  },
  pressed: {
    opacity: 0.5,
  },
  dotsTrigger: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.xs,
  },
  dotsTriggerPressed: {
    opacity: 0.5,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3.5,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  exerciseName: {
    letterSpacing: -0.4,
  },
  progressRail: {
    marginBottom: spacing.sm,
  },
  setBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + spacing.xxs,
    marginTop: spacing.md,
  },
  setChip: {
    minWidth: 30,
    height: 28,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setChipAction: {
    minWidth: 34,
  },
  underName: {
    marginTop: spacing.sm,
  },
  strainWarning: {
    marginTop: spacing.sm,
  },
  nextExercise: {
    marginTop: spacing.xs,
  },
  phaseInstruction: {
    marginTop: spacing.xs,
  },
  ring: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  summary: {
    marginTop: spacing.xxl,
    gap: spacing.xl,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  summaryStat: {
    flex: 1,
    gap: spacing.xxs,
  },
  summaryValue: {
    fontVariant: ['tabular-nums'],
  },
  inputMeta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  inputs: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  input: {
    flex: 1,
  },
  nextSet: {
    marginTop: spacing.sm,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  navRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  navButton: {
    flex: 1,
  },
  confirm: {
    gap: spacing.md,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  confirmButton: {
    flex: 1,
  },
});
