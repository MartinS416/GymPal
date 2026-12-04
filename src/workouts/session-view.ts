import type { PreviousPerformance, SessionExercise } from '@/db/repositories/sessions';
import type { LoggedSet } from '@/db/repositories/sets';
import { formatWeightInput, kgToLb } from '@/lib/units';
import {
  correctableSetForRest,
  loggedSetForPhase,
  sessionClocks,
  type WorkoutPhase,
  type WorkoutWorkPhase,
} from '@/workouts/session-runner';
import { normalizeSetConfiguration } from '@/workouts/set-types';
import { formatDuration, formatRestCountdown } from '@/workouts/timer';

/** The session fields the clocks are derived from. */
export type SessionClockSource = {
  startedAt: number;
  exerciseElapsedSeconds: number;
  exerciseStartedAt: number | null;
  restTotalSeconds: number;
  workTotalSeconds: number;
  restStartedAt: number | null;
  restEndsAt: number | null;
};

/** One chip of the set bar: a planned set and where it stands. */
export type SessionSetChip = {
  setNumber: number;
  state: 'done' | 'current' | 'upcoming';
};

/**
 * The workout-wide progress rail: one blip per work phase in the whole session.
 *
 * The set bar only knows the exercise in focus. This counts every trip to a
 * bar — warm-ups and drop steps included — from the first movement to the last,
 * so the top of the screen still shows how much of the workout is left once the
 * current exercise's chips are full.
 */
export type SessionProgress = {
  /** Work phases in the whole workout: every set, warm-up and drop. */
  total: number;
  /** Work phases behind the phase in focus. */
  done: number;
  /** True while the page in focus is a set, so one blip is emphasised. */
  active: boolean;
};

/** The recap shown once every set is done. */
export type SessionPhaseSummary = {
  volume: string;
  activeTime: string;
  restTime: string;
  totalTime: string;
};

export type SessionPhaseView = {
  phase: WorkoutPhase | null;
  exercise: SessionExercise | null;
  isRest: boolean;
  /** The exercise name, or the title of the empty state. */
  title: string;
  /** "Resting", the set label, or the empty state. */
  subtitle: string;
  instruction: string | null;
  nextHint: string | null;
  subjectSetKind: WorkoutWorkPhase['setKind'] | null;
  /** Identifies the set the fields belong to, so typed values can carry over. */
  inputKey: string;
  /** The running length of the whole workout, for the header. */
  totalClock: string;
  /** The planned sets of the exercise in focus, for the set bar. */
  setChips: SessionSetChip[];
  /** How far through the whole workout the timeline has got. */
  progress: SessionProgress;
  /** "Last: 100 kg × 6", from the previous session of this exercise. */
  previousHint: string | null;
  /** What the weight and reps fields edit, spelled out. */
  editingHint: string | null;
  /** While resting, the set that comes next. */
  nextSetHint: string | null;
  ringValue: string;
  ringLabel: string;
  ringProgress: number;
  restOverdue: boolean;
  weightUnit: string;
  /** What the user entered for this set; empty until they do. */
  weightValue: string;
  repsValue: string;
  /** Grey hints shown while the fields are empty; never saved as values. */
  weightPlaceholder: string | null;
  repsPlaceholder: string | null;
  /** True when these fields edit a set that has already been logged. */
  canCorrectSet: boolean;
  isAmrap: boolean;
  minReps: number | null;
  showSkipSuperset: boolean;
  showSkipWarmup: boolean;
  hasRemainingDropSteps: boolean;
  canAddSet: boolean;
  canRemoveSet: boolean;
  /** The end-of-workout recap; null until every phase is done. */
  summary: SessionPhaseSummary | null;
};

export type SessionPhaseViewArgs = {
  phases: WorkoutPhase[];
  phaseIndex: number;
  exercises: SessionExercise[];
  sets: LoggedSet[];
  session: SessionClockSource | null;
  now: number;
  system: 'metric' | 'imperial';
  previous: PreviousPerformance | null;
  input: { key: string; weight: string; reps: string } | null;
  /**
   * True for a page that is only being previewed during a swipe: its clocks
   * have not started yet, so they show the start of the phase.
   */
  preview?: boolean;
};

/**
 * Everything the phase page shows, for one point on the timeline.
 *
 * The screen renders two of these while a swipe is in flight — the phase being
 * left and the phase arriving — so the neighbouring phase can be built without
 * touching the database.
 */
export function buildSessionPhaseView({
  phases,
  phaseIndex,
  exercises,
  sets,
  session,
  now,
  system,
  previous,
  input,
  preview = false,
}: SessionPhaseViewArgs): SessionPhaseView {
  const phase: WorkoutPhase | null = phases[phaseIndex] ?? null;
  const isRest = phase?.kind === 'rest';
  const exercise = phase?.exercise ?? null;
  const weightUnit = system === 'imperial' ? 'lb' : 'kg';

  const setsForCurrent = exercise
    ? sets.filter((set) => set.exerciseId === exercise.exerciseId && set.isCompleted)
    : [];

  /**
   * The set the fields belong to.
   *
   * While working it is the set being done; while resting it is the set that
   * was just finished, so the user can still correct it.
   */
  let subject: WorkoutWorkPhase | null = null;
  if (phase?.kind === 'work') {
    subject = phase;
  } else if (phase) {
    const correctable = correctableSetForRest(phase, sets);
    subject = correctable
      ? phases
          .slice(0, phaseIndex)
          .find(
            (candidate): candidate is WorkoutWorkPhase =>
              candidate.kind === 'work' && candidate.setNumber === correctable.setNumber
          ) ?? phase.afterPhase
      : phase.afterPhase;
  }

  const clocks = sessionClocks(session, now);

  // The whole-workout clock lives in the header, so it never competes with the
  // set or rest timer in the middle of the screen.
  const totalClock = formatDuration(
    session ? Math.max(0, Math.floor((now - session.startedAt) / 1000)) : 0
  );

  const completedWorkSets = new Set<number>();
  for (const set of setsForCurrent) {
    if (set.plannedSetNumber !== null && set.plannedSetNumber !== undefined) {
      completedWorkSets.add(set.plannedSetNumber);
    }
  }
  const activeSetNumber = phase?.kind === 'work'
    ? phase.plannedSetNumber
    : phase?.kind === 'rest'
      ? phase.afterPhase.plannedSetNumber
      : null;
  const targetSetCount = exercise?.targetSets ?? 0;
  const setChips: SessionSetChip[] = Array.from({ length: targetSetCount }, (_, index) => {
    const setNumber = index + 1;
    // While resting, the set that was just logged reads as done — the subtitle
    // already says "Set 2 complete" — instead of claiming to be in progress.
    return {
      setNumber,
      state: setNumber === activeSetNumber && !isRest
        ? 'current'
        : completedWorkSets.has(setNumber)
          ? 'done'
          : 'upcoming',
    };
  });

  // The rail counts work phases — every trip to the bar, warm-ups and drop
  // steps included — and never rest phases, so it moves once per set done
  // rather than twice. It is positional: a deliberate swipe back shows where
  // the user is looking, which is what the swipe moved.
  const workPhaseIndices = phases.flatMap((candidate, index) =>
    candidate.kind === 'work' ? [index] : []
  );
  const progress: SessionProgress = {
    total: workPhaseIndices.length,
    done: workPhaseIndices.filter((index) => index < phaseIndex).length,
    active: phase?.kind === 'work' && workPhaseIndices.length > 0,
  };

  const lastPrevious = previous?.sets[previous.sets.length - 1];
  const previousHint = lastPrevious && lastPrevious.weightKg !== null && lastPrevious.reps !== null
    ? `Last: ${formatSessionWeight(lastPrevious.weightKg, system)} × ${lastPrevious.reps}`
    : null;

  // While resting the fields still edit the set that was just logged, so the
  // label says so instead of leaving the user to guess whether they are about
  // to pre-fill the next set.
  const editingHint = !phase
    ? null
    : isRest
      ? phase.afterPhase.setKind === 'warmup'
        ? 'Just logged · Warm-up'
        : targetSetCount > 0
        ? `Just logged · Set ${phase.afterPhase.plannedSetNumber ?? phase.afterPhase.setNumber} of ${targetSetCount}`
        : 'Just logged'
      : 'Active set';

  const nextWorkAfterRest = phase?.kind === 'rest'
    ? phases
        .slice(phaseIndex + 1)
        .find((candidate): candidate is WorkoutWorkPhase => candidate.kind === 'work')
    : undefined;
  // The next set is named even when it belongs to another exercise, so a
  // superset or the end of a movement still says what is coming.
  const nextSetHint = nextWorkAfterRest === undefined
    ? null
    : nextWorkAfterRest.exercise.exerciseId !== phase?.exercise.exerciseId
      ? `Next: ${nextWorkAfterRest.exercise.name}`
      : nextWorkAfterRest.setKind === 'warmup'
        ? 'Next: Warm-up'
        : nextWorkAfterRest.plannedSetNumber
          ? `Next: Set ${nextWorkAfterRest.plannedSetNumber} of ${targetSetCount}`
          : null;

  const restingLabel = phase?.kind === 'rest'
    ? phase.afterPhase.setKind === 'warmup'
      ? 'Warm-up complete · Resting'
      : `Set ${phase.afterPhase.plannedSetNumber ?? phase.afterPhase.setNumber} complete · Resting`
    : 'Resting';

  const subjectSet = subject ? loggedSetForPhase(subject, sets) : undefined;
  const lastSet = setsForCurrent[setsForCurrent.length - 1];
  const lastPerformance = previous?.sets[previous.sets.length - 1];
  const targetReps = subject?.exercise.repRangeMin ?? 0;

  const isOptionalLoadPhase = subject?.setKind === 'warmup' || subject?.setKind === 'drop';
  const suggestedWeightKg = subjectSet?.weightKg ?? (
    isOptionalLoadPhase
      ? subject?.prescribedWeightKg ?? null
      : lastSet?.weightKg ?? lastPerformance?.weightKg ?? null
  );
  const suggestedReps = subjectSet?.reps ?? (
    subject?.setKind === 'warmup' || subject?.setKind === 'drop'
      ? subject.prescribedReps
      : subject?.setKind === 'amrap'
        ? null
        : lastSet?.reps ?? lastPerformance?.reps ?? (targetReps > 0 ? targetReps : null)
  );
  const suggestedWeight = suggestedWeightKg === null
    ? null
    : formatWeightInput(suggestedWeightKg, system);

  // The key follows the set, not the phase, so the values carry over from the
  // set into the rest.
  const inputKey = subject ? `${subject.exercise.exerciseId}:${subject.setNumber}` : 'none';
  const typed = input && input.key === inputKey ? input : null;

  // The fields hold only what the user entered for this set. A set that has
  // not been logged starts empty, and a rest shows the numbers that were saved
  // for its set — even when those are empty. Falling back to a suggestion here
  // is what made a rested set show a different weight from the one just
  // logged.
  const loggedWeightKg = subjectSet ? subjectSet.weightKg : null;
  const loggedReps = subjectSet ? subjectSet.reps : null;
  const weightValue = typed
    ? typed.weight
    : loggedWeightKg === null
      ? ''
      : formatWeightInput(loggedWeightKg, system);
  const repsValue = typed
    ? typed.reps
    : loggedReps === null
      ? ''
      : String(loggedReps);

  // The previous numbers are hints, not values: they sit greyed out in an
  // empty field and only count once the user fills the field in. A rest has a
  // logged set to show, so it needs no hint.
  const weightPlaceholder = phase?.kind === 'work' ? suggestedWeight : null;
  const repsPlaceholder = phase?.kind === 'work' && suggestedReps !== null
    ? String(suggestedReps)
    : null;

  const supersetRoundCount = phase?.kind === 'work' && phase.exercise.supersetGroup
    ? Math.min(
        ...exercises
          .filter((item) => item.supersetGroup === phase.exercise.supersetGroup)
          .map((item) => item.targetSets)
      )
    : 0;
  const phaseConfig = phase?.kind === 'work'
    ? normalizeSetConfiguration(phase.exercise.setConfig, phase.exercise.targetSets)
    : null;
  const dropCount = phase?.kind === 'work' && phase.plannedSetNumber !== null
    ? (phaseConfig?.workSets[phase.plannedSetNumber - 1]?.dropSteps.length ?? 0)
    : 0;
  const hasRemainingDropSteps = phase?.kind === 'work' && phase.setKind === 'drop' &&
    phases.slice(phaseIndex + 1).some((candidate) =>
      candidate.kind === 'work' && candidate.exercise.id === phase.exercise.id &&
      candidate.plannedSetNumber === phase.plannedSetNumber && candidate.setKind === 'drop'
    );
  const setLabel = !phase
    ? phases.length > 0 ? 'All sets complete' : 'No exercises yet'
    : phase.kind !== 'work'
      ? ''
      : phase.setKind === 'warmup'
        ? `Warm-up ${phase.segmentNumber} of ${phaseConfig?.warmups.length ?? phase.segmentNumber}`
        : phase.setKind === 'drop'
          ? phase.segmentNumber === 1
            ? `Drop set · Main effort · Set ${phase.plannedSetNumber}`
            : `Drop ${phase.segmentNumber - 1} of ${dropCount} · Set ${phase.plannedSetNumber}`
          : phase.setKind === 'amrap'
            ? `AMRAP · Set ${phase.plannedSetNumber} of ${phase.exercise.targetSets}`
            : phase.supersetRound !== null
              ? `Superset ${getSupersetLetter(exercises, phase.exercise.supersetGroup)} · Round ${phase.supersetRound} of ${supersetRoundCount} · Set ${phase.plannedSetNumber}`
              : `Set ${phase.plannedSetNumber} of ${phase.exercise.targetSets}`;

  const instruction = phase?.kind !== 'work'
    ? null
    : phase.setKind === 'amrap'
      ? phase.repRangeMin === null
        ? 'As many reps as you choose'
        : `As many reps as you choose · minimum guidance ${phase.repRangeMin}`
      : phase.setKind === 'warmup' || phase.segmentNumber > 1
        ? [
            phase.prescribedWeightKg === null ? null : `${formatSessionWeight(phase.prescribedWeightKg, system)} planned`,
            phase.prescribedReps === null ? null : `${phase.prescribedReps} reps planned`,
          ].filter(Boolean).join(' · ') || 'Enter the load and reps you choose'
        : null;

  const nextWorkPhase = phase?.kind === 'work'
    ? phases
        .slice(phaseIndex + 1)
        .find((candidate): candidate is WorkoutWorkPhase => candidate.kind === 'work')
    : undefined;
  const nextSupersetExercise = phase?.kind === 'work' && phase.supersetRound !== null
    ? phases
        .slice(phaseIndex + 1)
        .find((candidate): candidate is WorkoutWorkPhase =>
          candidate.kind === 'work' && candidate.supersetRound === phase.supersetRound &&
          candidate.exercise.id !== phase.exercise.id
        )
    : undefined;
  const nextHint = phase?.kind !== 'work'
    ? null
    : nextWorkPhase?.exercise.id === phase.exercise.id &&
        nextWorkPhase.plannedSetNumber === phase.plannedSetNumber &&
        nextWorkPhase.segmentNumber !== phase.segmentNumber
      ? `Next drop ${nextWorkPhase.segmentNumber - 1}${nextSupersetExercise ? ` · then ${nextSupersetExercise.exercise.name}` : ''}`
      : nextSupersetExercise
        ? `Next: ${nextSupersetExercise.exercise.name}`
        : null;

  const exerciseSeconds = preview ? 0 : clocks.exerciseSeconds;
  const restRemainingMs = preview && phase?.kind === 'rest'
    ? phase.durationSeconds * 1000
    : clocks.restRemainingMs;
  const restProgress = preview ? 0 : clocks.restProgress;

  const totalVolumeKg = sets.reduce(
    (total, set) => total + (set.isCompleted ? (set.weightKg ?? 0) * (set.reps ?? 0) : 0),
    0
  );
  const displayedVolume = system === 'imperial' ? kgToLb(totalVolumeKg) : totalVolumeKg;
  // On the page that arrives with the final swipe the clocks are stopped just
  // after the preview is drawn, so include the run that is still in progress.
  const liveWorkSeconds = session?.exerciseStartedAt
    ? Math.max(0, Math.floor((now - session.exerciseStartedAt) / 1000))
    : 0;
  const liveRestSeconds = session?.restStartedAt
    ? Math.max(0, Math.floor((now - session.restStartedAt) / 1000))
    : 0;
  const summary: SessionPhaseSummary | null = phase
    ? null
    : {
        volume: `${formatWhole(displayedVolume)} ${weightUnit}`,
        activeTime: formatDuration((session?.workTotalSeconds ?? 0) + liveWorkSeconds),
        restTime: formatDuration((session?.restTotalSeconds ?? 0) + liveRestSeconds),
        totalTime: formatDuration(
          session ? Math.max(0, Math.floor((now - session.startedAt) / 1000)) : 0
        ),
      };

  return {
    phase,
    exercise,
    isRest,
    title: exercise?.name ?? 'Workout',
    subtitle: isRest ? restingLabel : setLabel,
    instruction,
    nextHint,
    subjectSetKind: subject?.setKind ?? null,
    inputKey,
    totalClock,
    setChips,
    progress,
    previousHint,
    editingHint,
    nextSetHint,
    ringValue: isRest
      ? formatRestCountdown(restRemainingMs)
      : formatDuration(exerciseSeconds),
    // The work clock measures one set, so its label says so. "Exercise time"
    // was the number people misread as the whole workout.
    ringLabel: isRest ? 'REST' : 'SET TIME',
    // The rest ring depletes as the countdown runs out. The work ring breathes
    // rather than filling, so it has no progress value to draw.
    ringProgress: isRest ? 1 - Math.min(1, restProgress) : 0,
    restOverdue: isRest && restRemainingMs < 0,
    weightUnit,
    weightValue,
    repsValue,
    weightPlaceholder,
    repsPlaceholder,
    canCorrectSet: subjectSet !== undefined,
    isAmrap: phase?.kind === 'work' && phase.setKind === 'amrap',
    minReps: phase?.kind === 'work' && phase.setKind === 'amrap' ? phase.repRangeMin : null,
    showSkipSuperset: phase?.kind === 'work' && Boolean(phase.exercise.supersetGroup),
    showSkipWarmup: phase?.kind === 'work' && phase.setKind === 'warmup',
    hasRemainingDropSteps,
    canAddSet: Boolean(exercise),
    canRemoveSet: (exercise?.targetSets ?? 0) > 0,
    summary,
  };
}

function getSupersetLetter(
  exercises: { supersetGroup?: string | null }[],
  group?: string | null
): string {
  const groups = [
    ...new Set(
      exercises
        .map((exercise) => exercise.supersetGroup)
        .filter((value): value is string => Boolean(value))
    ),
  ];
  const index = group ? groups.indexOf(group) : -1;
  return index >= 0 ? String.fromCharCode(65 + (index % 26)) : 'A';
}

function formatSessionWeight(weightKg: number, system: 'metric' | 'imperial'): string {
  return `${formatWeightInput(weightKg, system)} ${system === 'imperial' ? 'lb' : 'kg'}`;
}

function formatWhole(value: number): string {
  return Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
