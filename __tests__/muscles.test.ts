import { describe, expect, it } from '@jest/globals';

import {
  muscleSummary,
  musclesForExercise,
  musclesForSession,
  musclesForWorkout,
} from '@/workouts/muscles';

describe('exercise muscles', () => {
  it('maps a library exercise to primary and supporting regions', () => {
    const muscles = musclesForExercise('Bench Press', 'Chest');

    expect(muscles.filter((muscle) => muscle.role === 'primary').map((m) => m.region)).toEqual([
      'chest',
    ]);
    expect(muscles.filter((muscle) => muscle.role === 'secondary').map((m) => m.region)).toEqual([
      'shoulders',
      'triceps',
    ]);
  });

  it('falls back to the broad muscle group for custom exercises', () => {
    const muscles = musclesForExercise('Zercher Squat', 'Quads');

    expect(muscles[0]).toMatchObject({ region: 'quads', role: 'primary' });
    expect(muscles.some((muscle) => muscle.region === 'glutes')).toBe(true);
  });

  it('promotes a region when any exercise drives it directly', () => {
    const muscles = musclesForWorkout([
      { name: 'Bench Press', muscleGroup: 'Chest' },
      { name: 'Triceps Pushdown', muscleGroup: 'Triceps' },
    ]);
    const triceps = muscles.find((muscle) => muscle.region === 'triceps');

    expect(triceps?.role).toBe('primary');
  });

  it('returns an empty list when nothing is known', () => {
    expect(musclesForExercise('Mystery Movement', 'Other')).toEqual([]);
  });

  it('counts only the exercises a session actually logged', () => {
    const muscles = musclesForSession({
      exercises: [
        { exerciseId: 1, name: 'Bench Press', muscleGroup: 'Chest' },
        { exerciseId: 2, name: 'Back Squat', muscleGroup: 'Quads' },
      ],
      sets: [
        { exerciseId: 1, isCompleted: true },
        { exerciseId: 2, isCompleted: false },
      ],
    });
    const regions = muscles.map((muscle) => muscle.region);

    expect(regions).toContain('chest');
    expect(regions).not.toContain('quads');
  });

  it('lights nothing for a session with no completed sets', () => {
    const muscles = musclesForSession({
      exercises: [{ exerciseId: 1, name: 'Bench Press', muscleGroup: 'Chest' }],
      sets: [{ exerciseId: 1, isCompleted: false }],
    });

    expect(muscles).toEqual([]);
  });

  it('summarises the muscles with primary regions first', () => {
    expect(muscleSummary({ name: 'Bench Press', muscleGroup: 'Chest' })).toBe(
      'Chest · Shoulders · Triceps'
    );
  });
});
