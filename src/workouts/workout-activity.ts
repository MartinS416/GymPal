/**
 * The content of the workout Live Activity.
 *
 * A Live Activity is a snapshot plus a clock: iOS renders the card from these
 * props and ticks the timer itself, so nothing here is sent again every second.
 * The props change only when the phase does — a new set, a rest, a correction.
 *
 * This module is pure: it turns a phase into the props the widget renders, and
 * `src/lib/live-activity.ts` hands them to ActivityKit.
 */

import type { Skin } from '@/skins/skins';

/**
 * How far the exercise clock can run before the native timer stops.
 *
 * The in-app clock counts up for as long as a set takes; the widget needs an
 * upper bound to draw a count-up timer, and a workout is never twelve hours
 * long.
 */
export const WORK_ACTIVITY_TIMER_CEILING_MS = 12 * 60 * 60 * 1000;

/**
 * The colours the native Lock Screen and Dynamic Island draw with.
 *
 * ActivityKit renders outside React, so the active skin is resolved into plain
 * hex strings and carried in the activity's content state. The widget reads
 * these instead of the mono black-and-white it used to hardcode.
 */
export type WorkoutActivityAppearance = {
  bannerBackground: string;
  bannerInk: string;
  bannerQuiet: string;
  progress: string;
  /** The phase pill on the rest banner and in the expanded island. */
  pillBackground: string;
  pillInk: string;
  /** Apple's island is always black, so its type stays light. */
  islandInk: string;
  islandQuiet: string;
  islandAccent: string;
};

/** The default (Mono) activity, and the fallback for an activity from an older build. */
export const DEFAULT_WORKOUT_ACTIVITY_APPEARANCE: WorkoutActivityAppearance = {
  bannerBackground: '#FFFFFF',
  bannerInk: '#000000',
  bannerQuiet: 'rgba(0, 0, 0, 0.48)',
  progress: '#000000',
  pillBackground: '#000000',
  pillInk: '#FFFFFF',
  islandInk: '#FFFFFF',
  islandQuiet: 'rgba(255, 255, 255, 0.62)',
  islandAccent: '#D9FF57',
};

/**
 * Resolves the active skin for the activity.
 *
 * Work uses the card surface and the skin's data ink. Rest uses the inverted
 * session surface, so the Lock Screen changes with the same two surfaces as the
 * session itself. The phase pill and island accent keep the skin's identity on
 * Apple's black island.
 */
export function buildWorkoutActivityAppearance(
  skin: Skin,
  phase: 'work' | 'rest'
): WorkoutActivityAppearance {
  const islandAccent = skin.id === 'mono' ? '#D9FF57' : skin.accent;

  if (phase === 'rest') {
    // The rest banner is already dark in every skin, so the pill uses its light
    // ink. A black or forest accent on a near-black banner would otherwise
    // disappear; this keeps the pill readable while the island keeps the skin
    // accent in its icon and progress bar.
    return {
      bannerBackground: skin.inverted,
      bannerInk: skin.textOnInverted,
      bannerQuiet: skin.onInvertedMuted,
      progress: skin.textOnInverted,
      pillBackground: skin.textOnInverted,
      pillInk: skin.inverted,
      islandInk: '#FFFFFF',
      islandQuiet: 'rgba(255, 255, 255, 0.62)',
      islandAccent,
    };
  }

  return {
    bannerBackground: skin.surface,
    bannerInk: skin.text,
    bannerQuiet: skin.textSecondary,
    progress: skin.chart,
    // The active pill is only drawn on the black island, where Mono's own
    // black accent would vanish; its established lime stands in.
    pillBackground: skin.id === 'mono' ? '#D9FF57' : skin.accent,
    pillInk: skin.id === 'mono' ? '#000000' : skin.onAccent,
    islandInk: '#FFFFFF',
    islandQuiet: 'rgba(255, 255, 255, 0.62)',
    islandAccent,
  };
}

/** Everything the widget needs to draw itself. Kept JSON-safe for ActivityKit. */
export type WorkoutActivityProps = {
  /** 'work' while a set is being done, 'rest' while the countdown runs. */
  phase: 'work' | 'rest';
  /** The workout name, e.g. "Push Day". */
  workout: string;
  /** The exercise in focus, e.g. "Bench Press". */
  exercise: string;
  /** "Set 2 of 4", or "Set 2" when the plan has no target. */
  setLabel: string;
  /** The exercise prescription in the familiar "4 × 8–12" format. */
  setsRepsLabel: string;
  /** Start of the timer, in epoch milliseconds. */
  timerLower: number;
  /** End of the timer, in epoch milliseconds. */
  timerUpper: number;
  /** True for the rest countdown, false for the exercise clock. */
  countsDown: boolean;
  /** Start of the whole-workout elapsed timer, in epoch milliseconds. */
  workoutTimerLower: number;
  /** End of the whole-workout elapsed timer, in epoch milliseconds. */
  workoutTimerUpper: number;
  /** How far through the planned sets of the exercise, 0 to 1. */
  progress: number;
  /** The active skin, resolved for the native views. */
  appearance: WorkoutActivityAppearance;
};

export type WorkoutActivityInput = {
  /** The name of the workout, e.g. "Push Day". */
  workoutTitle: string | null;
  phase: 'work' | 'rest';
  exerciseName: string;
  /** The set being worked, or the set just finished while resting. */
  setNumber: number;
  targetSets: number;
  /** Planned rep range for the exercise. */
  targetRepMin: number;
  targetRepMax: number;
  /** Sets already logged for the exercise in focus. */
  setsLogged: number;
  /** When the exercise clock was last started, in epoch milliseconds. */
  exerciseStartedAt: number | null;
  /** Seconds banked on the exercise clock before the current stretch. */
  exerciseElapsedSeconds: number;
  /** When the rest ends, in epoch milliseconds; null while working. */
  restEndsAt: number | null;
  /** When the workout began, used by the Dynamic Island total-time clock. */
  sessionStartedAt: number;
  /** The active skin's native colours; defaults to Mono when omitted. */
  appearance?: WorkoutActivityAppearance;
};

/** The slice of ActivityKit the app talks to. */
export type WorkoutActivityInstance = {
  update: (props: WorkoutActivityProps) => Promise<void>;
  end: (dismissalPolicy?: unknown) => Promise<void>;
};

/** Starts, reads and ends the Live Activities of a kind. */
export type WorkoutActivityFactory = {
  start: (props: WorkoutActivityProps, url?: string) => WorkoutActivityInstance;
  getInstances: () => WorkoutActivityInstance[];
};

function workoutLabel(workoutTitle: string | null): string {
  const title = workoutTitle?.trim();
  return title ? title : 'Workout';
}

function setLabel(setNumber: number, targetSets: number): string {
  return targetSets > 0 ? `Set ${setNumber} of ${targetSets}` : `Set ${setNumber}`;
}

function setsRepsLabel(targetSets: number, repMin: number, repMax: number): string {
  const sets = targetSets > 0 ? String(targetSets) : '—';
  const minimum = Math.max(0, repMin);
  const maximum = Math.max(0, repMax);

  if (minimum > 0 && maximum > minimum) {
    return `${sets} × ${minimum}–${maximum}`;
  }
  if (maximum > 0) {
    return `${sets} × ${maximum}`;
  }
  if (minimum > 0) {
    return `${sets} × ${minimum}+`;
  }
  return `${sets} × reps`;
}

/**
 * Builds the props for a phase.
 *
 * Working shows the exercise clock — the same clock as the ring on screen — and
 * resting shows the countdown. Both carry the exercise, the set and the workout
 * so a glance at the Lock Screen says exactly where the session is.
 */
export function buildWorkoutActivityProps(
  input: WorkoutActivityInput,
  now: number
): WorkoutActivityProps {
  const progress =
    input.targetSets > 0
      ? Math.min(1, Math.max(0, input.setsLogged / input.targetSets))
      : 0;

  const common = {
    workout: workoutLabel(input.workoutTitle),
    exercise: input.exerciseName,
    setLabel: setLabel(input.setNumber, input.targetSets),
    setsRepsLabel: setsRepsLabel(
      input.targetSets,
      input.targetRepMin,
      input.targetRepMax
    ),
    workoutTimerLower: input.sessionStartedAt,
    workoutTimerUpper: input.sessionStartedAt + WORK_ACTIVITY_TIMER_CEILING_MS,
    progress,
    appearance: input.appearance ?? DEFAULT_WORKOUT_ACTIVITY_APPEARANCE,
  };

  if (input.phase === 'work') {
    const bankedMilliseconds = Math.max(0, input.exerciseElapsedSeconds) * 1000;
    const startedAt = input.exerciseStartedAt
      ? input.exerciseStartedAt - bankedMilliseconds
      : now - bankedMilliseconds;

    return {
      ...common,
      phase: 'work',
      timerLower: startedAt,
      timerUpper: startedAt + WORK_ACTIVITY_TIMER_CEILING_MS,
      countsDown: false,
    };
  }

  const endsAt = input.restEndsAt ?? now;
  // A rest that has already run out has nothing left to count; pin the range so
  // the native timer rests on zero instead of handing it a window that has
  // already passed.
  const counting = endsAt > now;
  const lower = counting ? now : now - 1000;
  const upper = counting ? endsAt : now;

  return {
    ...common,
    phase: 'rest',
    timerLower: lower,
    timerUpper: upper,
    countsDown: true,
  };
}
