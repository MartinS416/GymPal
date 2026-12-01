import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { GymPalDatabase, migrateDatabase, openEncryptedDatabase } from '@/db';
import { resetCryptoMock } from '../test-support/crypto-mock';
import { resetSecureStoreMock } from '../test-support/secure-store-mock';
import { resetSqliteMock } from '../test-support/sqlite-mock';

const APP_DIR = { appDir: './src/app', overrides: {} };

beforeEach(() => {
  resetSqliteMock();
  resetSecureStoreMock();
  resetCryptoMock();
});

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

async function type(testID: string, text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), text);
  });
}

/**
 * Lets a pushed or popped screen finish its transition. The router tests run
 * on fake timers, so a test that ends mid-navigation would otherwise leave
 * the next mount on a stack that is still settling.
 */
async function settleNavigation() {
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

/**
 * A profile with a shoulder injury and one upper-body workout. The overhead
 * press is the example the warnings are built around; the squat is a control.
 */
async function seedShoulderWorkout(): Promise<{
  workoutId: number;
  pressId: number;
  database: GymPalDatabase;
}> {
  const { db } = await openEncryptedDatabase();
  await migrateDatabase(db);
  const database = new GymPalDatabase(db);

  await database.saveProfile({
    name: 'Alex Carter',
    heightCm: 180,
    weightKg: 80,
    system: 'metric',
    injuries: ['shoulders'],
    injuryWarnings: true,
  });

  const pressExercise = await database.findExerciseByName('Overhead Press');
  const squat = await database.findExerciseByName('Back Squat');
  const plank = await database.findExerciseByName('Plank');
  const closeGrip = await database.findExerciseByName('Close-Grip Bench Press');
  if (!pressExercise || !squat || !plank || !closeGrip) {
    throw new Error('The exercise library did not seed.');
  }

  await database.createPlan({
    name: 'Shoulder day',
    splitType: 'custom',
    weeklyFrequency: 1,
    workouts: [
      {
        name: 'Push',
        exercises: [
          {
            exerciseId: pressExercise.id,
            targetSets: 3,
            repRangeMin: 8,
            repRangeMax: 10,
            restSeconds: 90,
          },
          {
            exerciseId: squat.id,
            targetSets: 3,
            repRangeMin: 6,
            repRangeMax: 8,
            restSeconds: 120,
          },
          {
            exerciseId: closeGrip.id,
            targetSets: 3,
            repRangeMin: 8,
            repRangeMax: 10,
            restSeconds: 90,
          },
          {
            exerciseId: plank.id,
            targetSets: 3,
            repRangeMin: 30,
            repRangeMax: 60,
            restSeconds: 60,
          },
        ],
      },
    ],
    schedule: [],
  });

  const workouts = await database.listWorkouts();
  return { workoutId: workouts[0].id, pressId: pressExercise.id, database };
}

describe('injury warnings', () => {
  it('flags a shoulder press on the workout list, overview, and active session', async () => {
    const { workoutId } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/start' });

    await waitFor(() =>
      expect(screen.getByTestId(`workout-${workoutId}`)).toBeTruthy()
    );
    expect(screen.getByText('3 exercises may strain shoulders')).toBeTruthy();

    await press(`workout-${workoutId}`);

    await waitFor(() => expect(screen.getByText('Overhead Press')).toBeTruthy());
    // Overhead Press, Close-Grip Bench Press and Plank all load the shoulder.
    expect(screen.getAllByText('May strain shoulders')).toHaveLength(3);
    expect(screen.getByText('Back Squat')).toBeTruthy();

    await press('workout-start');

    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());
    expect(screen.getByText('May strain shoulders')).toBeTruthy();
  });

  it('shows the warning with its reason in the exercise library while building a plan', async () => {
    const { pressId } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/plans/new' });

    await waitFor(() => expect(screen.getByTestId('split-custom')).toBeTruthy());
    await press('split-custom');
    await waitFor(() => expect(screen.getByTestId('builder-name')).toBeTruthy());
    await press('builder-continue');
    await waitFor(() => expect(screen.getByTestId('builder-add-exercise')).toBeTruthy());
    await press('builder-add-exercise');

    await waitFor(() => expect(screen.getByTestId('exercise-search')).toBeTruthy());
    await type('exercise-search', 'overhead');
    await waitFor(() => expect(screen.getByText('Overhead Press')).toBeTruthy());
    expect(screen.getByText('May strain shoulders')).toBeTruthy();
    expect(
      screen.getByTestId(`exercise-option-${pressId}`).props.accessibilityLabel
    ).toContain('Pressing overhead loads the shoulder.');

    await type('exercise-search', 'back squat');
    await waitFor(() => expect(screen.getByText('Back Squat')).toBeTruthy());
    expect(screen.queryByText('May strain shoulders')).toBeNull();
  });

  it('turns injury messages off from Settings and back on', async () => {
    const { database } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByTestId('settings-injury-messages')).toBeTruthy()
    );
    const toggle = screen.getByTestId('settings-injury-messages');
    expect(toggle.props.accessibilityRole).toBe('switch');
    expect(toggle.props.accessibilityLabel).toContain('Injury messages');
    expect(toggle.props.accessibilityState).toMatchObject({
      checked: true,
      disabled: false,
    });

    await press('settings-injury-messages');

    await waitFor(() =>
      expect(
        screen.getByTestId('settings-injury-messages').props.accessibilityState.checked
      ).toBe(false)
    );
    await waitFor(async () => {
      expect((await database.getProfile())?.injuryWarnings).toBe(false);
    });
    // Turning the messages off keeps the selected areas for later.
    expect((await database.getProfile())?.injuries).toEqual(['shoulders']);

    // Switching them back on restores the preference.
    await press('settings-injury-messages');
    await waitFor(() =>
      expect(
        screen.getByTestId('settings-injury-messages').props.accessibilityState.checked
      ).toBe(true)
    );
    await waitFor(async () => {
      expect((await database.getProfile())?.injuryWarnings).toBe(true);
    });
  });

  it('hides the warnings while injury messages are off', async () => {
    const { workoutId, database } = await seedShoulderWorkout();
    const stored = await database.getProfile();
    if (!stored) {
      throw new Error('The profile did not save.');
    }
    await database.saveProfile({ ...stored, injuryWarnings: false });

    await renderRouter(APP_DIR, { initialUrl: '/start' });

    await waitFor(() =>
      expect(screen.getByTestId(`workout-${workoutId}`)).toBeTruthy()
    );
    expect(screen.queryByText('3 exercises may strain shoulders')).toBeNull();
    expect((await database.getProfile())?.injuries).toEqual(['shoulders']);
  });

  it('edits the injury areas from Settings and saves the new selection', async () => {
    const { workoutId, database } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByTestId('settings-injury-areas')).toBeTruthy()
    );
    expect(
      screen.getByTestId('settings-injury-areas').props.accessibilityLabel
    ).toContain('Shoulders');

    await press('settings-injury-areas');
    await waitFor(() => expect(screen).toHavePathname('/injuries'));

    // The editor opens on the stored selection.
    expect(
      screen.getByTestId('injury-shoulders').props.accessibilityState
    ).toEqual({ checked: true });
    expect(screen.getByTestId('injury-knees').props.accessibilityState).toEqual({
      checked: false,
    });

    await press('injury-knees');
    await press('injury-shoulders');
    await press('injury-save');

    await waitFor(() => expect(screen).toHavePathname('/settings'));
    await waitFor(async () => {
      const stored = await database.getProfile();
      expect(stored?.injuries).toEqual(['knees']);
      expect(stored?.injuryWarnings).toBe(true);
    });

    // The row summarises the new selection and the messages switch is untouched.
    expect(
      screen.getByTestId('settings-injury-areas').props.accessibilityLabel
    ).toContain('Knees');
    expect(
      screen.getByTestId('settings-injury-messages').props.accessibilityState.checked
    ).toBe(true);

    // Warnings now follow the new area: only the squat loads the knees.
    await act(async () => {
      router.push('/start');
    });
    await waitFor(() =>
      expect(screen.getByTestId(`workout-${workoutId}`)).toBeTruthy()
    );
    expect(screen.getByText('1 exercise may strain knees')).toBeTruthy();
    expect(screen.queryByText('3 exercises may strain shoulders')).toBeNull();

    await settleNavigation();
  });

  it('keeps the stored areas when the editor is left without saving', async () => {
    const { database } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-injury-areas')).toBeTruthy()
    );
    await press('settings-injury-areas');
    await waitFor(() => expect(screen).toHavePathname('/injuries'));

    await press('injury-knees');
    expect(screen.getByTestId('injury-knees').props.accessibilityState).toEqual({
      checked: true,
    });

    await press('injury-back');
    await waitFor(() => expect(screen).toHavePathname('/settings'));

    expect((await database.getProfile())?.injuries).toEqual(['shoulders']);

    await settleNavigation();
  });

  it('keeps injury messages off while the areas are edited', async () => {
    const { database } = await seedShoulderWorkout();
    const stored = await database.getProfile();
    if (!stored) {
      throw new Error('The profile did not save.');
    }
    await database.saveProfile({ ...stored, injuryWarnings: false });

    await renderRouter(APP_DIR, { initialUrl: '/injuries' });
    await waitFor(() => expect(screen.getByTestId('injury-shoulders')).toBeTruthy());

    // The editor explains that areas stay quiet while messages are off.
    expect(screen.getByText(/Injury messages are off in Settings/)).toBeTruthy();

    await press('injury-knees');
    await press('injury-save');

    await waitFor(async () => {
      expect((await database.getProfile())?.injuries).toEqual([
        'shoulders',
        'knees',
      ]);
    });
    // Saving areas never switches the messages back on behind the user's back.
    expect((await database.getProfile())?.injuryWarnings).toBe(false);
    // A deep link has no history, so the editor returns to Settings itself.
    await waitFor(() => expect(screen).toHavePathname('/settings'));

    await settleNavigation();
  });

  it('shows a failed save in the footer and lets the user retry', async () => {
    const { database } = await seedShoulderWorkout();
    const saveProfile = jest
      .spyOn(GymPalDatabase.prototype, 'saveProfile')
      .mockRejectedValueOnce(new Error('disk full'));

    try {
      await renderRouter(APP_DIR, { initialUrl: '/injuries' });
      await waitFor(() => expect(screen.getByTestId('injury-knees')).toBeTruthy());

      await press('injury-knees');
      await press('injury-save');

      const footer = screen.getByTestId('injury-footer');
      await waitFor(() =>
        expect(
          within(footer).getByText(
            'Could not save your injury areas. Please try again.'
          )
        ).toBeTruthy()
      );
      // The message must stay beside Save, where a short screen still shows it.
      expect(
        within(footer).getByText(
          'Could not save your injury areas. Please try again.'
        ).props.accessibilityRole
      ).toBe('alert');
      expect(screen).toHavePathname('/injuries');

      // The failed write changed nothing, and the editor keeps the draft.
      expect((await database.getProfile())?.injuries).toEqual(['shoulders']);
      expect(screen.getByTestId('injury-knees').props.accessibilityState).toEqual({
        checked: true,
      });

      // Retrying after the failure writes the draft.
      await press('injury-save');
      await waitFor(() => expect(screen).toHavePathname('/settings'));
      expect((await database.getProfile())?.injuries).toEqual([
        'shoulders',
        'knees',
      ]);

      await settleNavigation();
    } finally {
      saveProfile.mockRestore();
    }
  });

  it('points out an empty selection and opens the editor on None of these', async () => {
    const { database } = await seedShoulderWorkout();
    const stored = await database.getProfile();
    if (!stored) {
      throw new Error('The profile did not save.');
    }
    await database.saveProfile({ ...stored, injuries: [] });

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-injury-areas')).toBeTruthy()
    );
    expect(
      screen.getByTestId('settings-injury-areas').props.accessibilityLabel
    ).toContain('None selected');

    await press('settings-injury-areas');
    await waitFor(() => expect(screen).toHavePathname('/injuries'));
    expect(screen.getByTestId('injury-none').props.accessibilityState).toEqual({
      checked: true,
    });

    await settleNavigation();
  });

  it('removes warnings from the workout list after turning messages off in Settings', async () => {
    const { workoutId, database } = await seedShoulderWorkout();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-injury-messages')).toBeTruthy()
    );
    await press('settings-injury-messages');
    await waitFor(async () => {
      expect((await database.getProfile())?.injuryWarnings).toBe(false);
    });

    await act(async () => {
      router.push('/start');
    });

    await waitFor(() =>
      expect(screen.getByTestId(`workout-${workoutId}`)).toBeTruthy()
    );
    expect(screen.queryByText('3 exercises may strain shoulders')).toBeNull();
    expect(
      screen.getByTestId(`workout-${workoutId}`).props.accessibilityLabel
    ).not.toContain('Warning');
  });

});
