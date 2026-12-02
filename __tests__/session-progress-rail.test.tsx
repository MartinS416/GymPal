import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';

import { GymPalDatabase, migrateDatabase } from '@/db';
import { openEncryptedDatabase } from '@/db/client';
import { addSessionExercise } from '@/db/repositories/sessions';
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

/** A three-set bench press followed by a two-set squat, on its first set. */
async function seedWorkout(): Promise<{ sessionId: number }> {
  const { db } = await openEncryptedDatabase();
  await migrateDatabase(db);
  const database = new GymPalDatabase(db);

  await database.saveProfile({
    name: 'Alex Carter',
    heightCm: 180,
    weightKg: 80,
    system: 'metric',
    injuries: [],
    injuryWarnings: true,
  });

  const bench = await database.findExerciseByName('Bench Press');
  const squat = await database.findExerciseByName('Back Squat');
  if (!bench || !squat) {
    throw new Error('The exercise library did not seed.');
  }

  const session = await database.startSession({ title: 'Push' });
  await addSessionExercise(db, {
    sessionId: session.id,
    exerciseId: bench.id,
    position: 0,
    name: 'Bench Press',
    muscleGroup: 'Chest',
    equipment: 'Barbell',
    targetSets: 3,
    repRangeMin: 5,
    repRangeMax: 8,
    restSeconds: 90,
  });
  await addSessionExercise(db, {
    sessionId: session.id,
    exerciseId: squat.id,
    position: 1,
    name: 'Back Squat',
    muscleGroup: 'Quads',
    equipment: 'Barbell',
    targetSets: 2,
    repRangeMin: 6,
    repRangeMax: 8,
    restSeconds: 150,
  });

  await db.closeAsync();
  return { sessionId: session.id };
}

describe('the workout progress rail', () => {
  it('counts every set in the workout, not only the exercise in focus', async () => {
    const { sessionId } = await seedWorkout();
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    const rail = () => screen.getByTestId('workout-progress').props.accessibilityValue;

    // Five work phases in the workout; the set bar under the name still shows
    // only this exercise's three.
    expect(rail()).toEqual({ min: 0, max: 5, now: 0 });
    expect(screen.getByTestId('set-chip-3')).toBeTruthy();
    expect(screen.queryByTestId('set-chip-4')).toBeNull();
    expect(screen.getByTestId('progress-blip-5')).toBeTruthy();

    // Logging a set carries the rail on, even though the page has moved to a
    // rest that has no set of its own.
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('set-weight'), '60');
    });
    await press('session-next');
    await waitFor(() => expect(screen.getByText('REST')).toBeTruthy());
    expect(rail()).toEqual({ min: 0, max: 5, now: 1 });
  });
});
