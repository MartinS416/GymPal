import { describe, expect, it } from '@jest/globals';

import {
  enabledInjuries,
  injuriesFromJson,
  injurySelectionLabel,
  normalizeInjuries,
  strainAreasForExercise,
  strainRisksForExercise,
  strainSummaryForExercises,
  strainWarningText,
  type InjuryPreferences,
} from '@/lib/injuries';
import {
  BUILT_IN_EXERCISE_NAMES,
  musclesForExercise,
} from '@/workouts/muscles';

const overheadPress = { name: 'Overhead Press', muscleGroup: 'Shoulders' };
const backSquat = { name: 'Back Squat', muscleGroup: 'Quads' };

describe('injury selections', () => {
  it('normalizes stored values into picker order and drops unknown entries', () => {
    expect(
      normalizeInjuries(['knees', 'shoulders', 'knees', 'somethingElse'])
    ).toEqual(['shoulders', 'knees']);
  });

  it('reads malformed or missing JSON as no injuries', () => {
    expect(injuriesFromJson(null)).toEqual([]);
    expect(injuriesFromJson('not json')).toEqual([]);
    expect(injuriesFromJson('{"shoulders":true}')).toEqual([]);
    expect(injuriesFromJson('["wrists","nope"]')).toEqual(['wrists']);
  });

  it('summarises the selection for Settings', () => {
    expect(injurySelectionLabel([])).toBe('None selected');
    expect(injurySelectionLabel(['shoulders'])).toBe('Shoulders');
    expect(injurySelectionLabel(['knees', 'shoulders'])).toBe(
      'Shoulders and knees'
    );
    expect(injurySelectionLabel(['wrists', 'shoulders', 'lowerBack'])).toBe(
      'Shoulders, lower back and wrists'
    );
  });

  it('shows the selected areas while injury messages are on', () => {
    expect(
      enabledInjuries({ injuryWarnings: true, injuries: ['knees', 'shoulders'] })
    ).toEqual(['shoulders', 'knees']);
  });

  it('hides every message when they are switched off, keeping the selection', () => {
    const profile = { injuryWarnings: false, injuries: ['shoulders' as const] };

    expect(enabledInjuries(profile)).toEqual([]);
    expect(profile.injuries).toEqual(['shoulders']);
  });

  it('treats a missing preference as on, matching the database default', () => {
    const legacy = { injuries: ['shoulders'] } as unknown as InjuryPreferences;

    expect(enabledInjuries(legacy)).toEqual(['shoulders']);
  });

  it('shows nothing without a profile', () => {
    expect(enabledInjuries(null)).toEqual([]);
    expect(enabledInjuries(undefined)).toEqual([]);
  });
});

describe('exercise strain warnings', () => {
  it('warns about the overhead press for a shoulder injury', () => {
    const risks = strainRisksForExercise(overheadPress, ['shoulders']);

    expect(risks).toHaveLength(1);
    expect(risks[0].area).toBe('shoulders');
    expect(risks[0].reason).toMatch(/overhead/i);
    expect(strainWarningText(risks.map((risk) => risk.area))).toBe(
      'May strain shoulders'
    );
  });

  it('does not warn when no injuries are selected', () => {
    expect(strainRisksForExercise(overheadPress, [])).toEqual([]);
  });

  it('only reports the selected areas', () => {
    expect(strainAreasForExercise(overheadPress, ['wrists'])).toEqual(['wrists']);
    expect(strainAreasForExercise(overheadPress, ['knees'])).toEqual([]);
  });

  it('does not assign a shoulder warning to a squat', () => {
    expect(strainAreasForExercise(backSquat, ['shoulders'])).toEqual([]);
    expect(strainAreasForExercise(backSquat, ['knees', 'lowerBack'])).toEqual([
      'lowerBack',
      'knees',
    ]);
  });

  it('warns about shoulders for every built-in that lists them as worked', () => {
    let checked = 0;

    for (const name of BUILT_IN_EXERCISE_NAMES) {
      const worksShoulders = musclesForExercise(name, '').some(
        (muscle) => muscle.region === 'shoulders'
      );
      if (!worksShoulders) {
        continue;
      }
      checked += 1;
      expect(
        strainAreasForExercise({ name, muscleGroup: '' }, ['shoulders'])
      ).toContain('shoulders');
    }

    expect(checked).toBeGreaterThan(0);
  });

  it('uses the muscle group for custom exercises', () => {
    expect(
      strainAreasForExercise({ name: 'Cable Y Raise', muscleGroup: 'Shoulders' }, [
        'shoulders',
      ])
    ).toEqual(['shoulders']);
  });

  it('understands free-text muscle groups such as "Lower back"', () => {
    expect(
      strainAreasForExercise({ name: 'Good Morning', muscleGroup: 'Lower back' }, [
        'lowerBack',
      ])
    ).toEqual(['lowerBack']);
    expect(
      strainAreasForExercise({ name: 'Reverse Fly', muscleGroup: 'Upper back' }, [
        'shoulders',
      ])
    ).toEqual(['shoulders']);
    expect(
      strainAreasForExercise({ name: 'Burpee', muscleGroup: 'Full body' }, [
        'knees',
      ])
    ).toEqual(['knees']);
    expect(
      strainAreasForExercise({ name: 'Cable Pushdown', muscleGroup: 'Arms' }, [
        'elbows',
      ])
    ).toEqual(['elbows']);
    expect(
      strainAreasForExercise({ name: 'Landmine Press', muscleGroup: 'Push' }, [
        'shoulders',
      ])
    ).toEqual(['shoulders']);
    expect(
      strainAreasForExercise({ name: 'Chest-Supported Row', muscleGroup: 'Pull' }, [
        'lowerBack',
      ])
    ).toEqual(['lowerBack']);
  });

  it('ignores separators in free-text names and groups', () => {
    expect(
      strainAreasForExercise({ name: 'Good Morning', muscleGroup: 'lower-back' }, [
        'lowerBack',
      ])
    ).toEqual(['lowerBack']);
    expect(
      strainAreasForExercise({ name: 'Kettlebell Swing', muscleGroup: 'full_body' }, [
        'hips',
      ])
    ).toEqual(['hips']);
    expect(
      strainAreasForExercise({ name: 'Push Up', muscleGroup: 'Other' }, ['wrists'])
    ).toEqual(['wrists']);
  });

  it('joins multiple areas of one exercise with "and"', () => {
    expect(strainWarningText(['knees', 'wrists'])).toBe(
      'May strain knees and wrists'
    );
  });

  it('summarises a workout by unique areas and affected exercises', () => {
    const summary = strainSummaryForExercises(
      [overheadPress, backSquat, { name: 'Seated Dumbbell Press', muscleGroup: 'Shoulders' }],
      ['shoulders', 'knees']
    );

    expect(summary).toEqual({
      areas: ['shoulders', 'knees'],
      exerciseCount: 3,
    });
    expect(strainWarningText(summary.areas, summary.exerciseCount)).toBe(
      '3 exercises may strain shoulders or knees'
    );
  });

  it('returns an empty summary when nothing in the workout is flagged', () => {
    expect(strainSummaryForExercises([backSquat], ['shoulders'])).toEqual({
      areas: [],
      exerciseCount: 0,
    });
  });
});
