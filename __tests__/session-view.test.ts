import { describe, expect, it } from '@jest/globals';

import type { SessionExercise } from '@/db/repositories/sessions';
import type { LoggedSet } from '@/db/repositories/sets';
import { buildPhases } from '@/workouts/session-runner';
import { buildSessionPhaseView } from '@/workouts/session-view';

const NOW = 1_700_000_000_000;

const exercise: SessionExercise = {
  id: 11,
  sessionId: 5,
  exerciseId: 7,
  workoutExerciseId: null,
  name: 'Bench Press',
  muscleGroup: 'Chest',
  equipment: 'Barbell',
  position: 0,
  status: 'pending',
  targetSets: 3,
  repRangeMin: 5,
  repRangeMax: 8,
  restSeconds: 90,
};

const phases = buildPhases([exercise]);

const session = {
  startedAt: NOW - 60_000,
  exerciseElapsedSeconds: 0,
  exerciseStartedAt: NOW,
  restTotalSeconds: 0,
  workTotalSeconds: 0,
  restStartedAt: null,
  restEndsAt: null,
};

/** The last time this exercise was done, with a weight the user should not inherit. */
const previous = {
  sessionId: 4,
  startedAt: NOW - 86_400_000,
  sets: [{ setNumber: 1, weightKg: 100, reps: 10, rpe: null }],
};

function loggedSet(patch: Partial<LoggedSet> = {}): LoggedSet {
  return {
    id: 1,
    sessionId: 5,
    exerciseId: 7,
    setNumber: 1,
    weightKg: 60,
    reps: 8,
    rpe: null,
    isCompleted: true,
    completedAt: NOW - 30_000,
    setKind: 'straight',
    plannedSetNumber: 1,
    segmentNumber: 1,
    supersetRound: null,
    ...patch,
  };
}

function viewAt(
  phaseIndex: number,
  options: {
    sets?: LoggedSet[];
    input?: { key: string; weight: string; reps: string } | null;
    system?: 'metric' | 'imperial';
  } = {}
) {
  return buildSessionPhaseView({
    phases,
    phaseIndex,
    exercises: [exercise],
    sets: options.sets ?? [],
    session,
    now: NOW,
    system: options.system ?? 'metric',
    previous,
    input: options.input ?? null,
  });
}

describe('the phase fields', () => {
  it('starts a set empty and shows the last performance only as a grey hint', () => {
    const view = viewAt(0);

    expect(view.weightValue).toBe('');
    expect(view.repsValue).toBe('');
    // The hints are not values: nothing is logged unless the user fills in a
    // field, so the last session can never be saved by accident.
    expect(view.weightPlaceholder).toBe('100');
    expect(view.repsPlaceholder).toBe('10');
    expect(view.previousHint).toBe('Last: 100 kg × 10');
  });

  it('shows exactly what was logged for the set while resting', () => {
    const view = viewAt(1, { sets: [loggedSet()] });

    expect(view.isRest).toBe(true);
    expect(view.weightValue).toBe('60');
    expect(view.repsValue).toBe('8');
    expect(view.weightPlaceholder).toBeNull();
    expect(view.repsPlaceholder).toBeNull();
  });

  it('does not borrow the previous weight for a set logged without one', () => {
    // The exact discrepancy: the user leaves weight empty, logs the set, and
    // the rest used to show the last recorded weight instead of nothing.
    const view = viewAt(1, { sets: [loggedSet({ weightKg: null, reps: 8 })] });

    expect(view.weightValue).toBe('');
    expect(view.repsValue).toBe('8');
  });

  it('keeps a correction made while resting', () => {
    const view = viewAt(1, {
      sets: [loggedSet()],
      input: { key: '7:1', weight: '62.5', reps: '7' },
    });

    expect(view.weightValue).toBe('62.5');
    expect(view.repsValue).toBe('7');
  });

  it('shows a logged set again when the user goes back to it', () => {
    const view = viewAt(0, { sets: [loggedSet({ weightKg: 40, reps: 6 })] });

    expect(view.weightValue).toBe('40');
    expect(view.repsValue).toBe('6');
  });

  it('converts a logged weight the same way it converts the hint', () => {
    const view = viewAt(1, { sets: [loggedSet({ weightKg: 60 })], system: 'imperial' });

    expect(view.weightValue).toBe('132.3');
    expect(view.weightUnit).toBe('lb');
  });
});
