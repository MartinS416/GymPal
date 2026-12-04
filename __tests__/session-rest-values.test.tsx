import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';

import { GymPalDatabase, migrateDatabase } from '@/db';
import { openEncryptedDatabase } from '@/db/client';
import { addSessionExercise, switchSessionPhase } from '@/db/repositories/sessions';
import { lbToKg } from '@/lib/units';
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

/** A touch at a horizontal position, for the swipe gesture. */
function touch(pageX: number) {
  return {
    nativeEvent: {
      touches: [
        { identifier: 1, pageX, pageY: 300, locationX: pageX, locationY: 300, target: 1 },
      ],
      changedTouches: [
        { identifier: 1, pageX, pageY: 300, locationX: pageX, locationY: 300, target: 1 },
      ],
      timestamp: 1,
    },
  };
}

/** Drags left and lifts, the gesture the report described. */
async function swipeLeft() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderGrant?.(touch(280));
    view.props.onResponderMove?.(touch(180));
    view.props.onResponderRelease?.(touch(120));
  });
}

/** Drags right and lifts, going back one phase. */
async function swipeRight() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderGrant?.(touch(120));
    view.props.onResponderMove?.(touch(220));
    view.props.onResponderRelease?.(touch(280));
  });
}

/**
 * A bench press session on its first set, after an earlier session of the same
 * exercise logged 100 kg × 10. That earlier weight is the number that must not
 * appear in this workout's fields or its rest.
 */
async function seedWorkout(
  options: { system?: 'metric' | 'imperial'; startAtRest?: boolean } = {}
): Promise<{ sessionId: number }> {
  const { db } = await openEncryptedDatabase();
  await migrateDatabase(db);
  const database = new GymPalDatabase(db);

  await database.saveProfile({
    name: 'Alex Carter',
    heightCm: 180,
    weightKg: 80,
    system: options.system ?? 'metric',
    injuries: [],
    injuryWarnings: true,
  });

  const bench = await database.findExerciseByName('Bench Press');
  if (!bench) {
    throw new Error('The exercise library did not seed.');
  }

  const earlierStartedAt = Date.now() - 86_400_000;
  const earlier = await database.startSession({ title: 'Push', startedAt: earlierStartedAt });
  await addSessionExercise(db, {
    sessionId: earlier.id,
    exerciseId: bench.id,
    position: 0,
    name: 'Bench Press',
    muscleGroup: 'Chest',
    equipment: 'Barbell',
    targetSets: 1,
    repRangeMin: 5,
    repRangeMax: 8,
    restSeconds: 90,
  });
  await database.logSet({
    sessionId: earlier.id,
    exerciseId: bench.id,
    setNumber: 1,
    weightKg: 100,
    reps: 10,
    completedAt: earlierStartedAt + 60_000,
  });
  await database.completeSession(earlier.id, { endedAt: earlierStartedAt + 600_000 });

  const session = await database.startSession({ title: 'Push' });
  await addSessionExercise(db, {
    sessionId: session.id,
    exerciseId: bench.id,
    position: 0,
    name: 'Bench Press',
    muscleGroup: 'Chest',
    equipment: 'Barbell',
    targetSets: 2,
    repRangeMin: 5,
    repRangeMax: 8,
    restSeconds: 90,
  });

  if (options.startAtRest) {
    // A set already logged as 100 kg, viewed on an imperial profile: its 220.5
    // lb display must not be converted back and written over the row.
    await database.logSet({
      sessionId: session.id,
      exerciseId: bench.id,
      setNumber: 1,
      weightKg: 100,
      reps: 8,
      setKind: 'straight',
      plannedSetNumber: 1,
      segmentNumber: 1,
    });
    await switchSessionPhase(db, session.id, {
      kind: 'rest',
      restSeconds: 90,
      phaseIndex: 1,
      exerciseId: bench.id,
    });
  }

  await db.closeAsync();
  return { sessionId: session.id };
}

describe('the set and its rest', () => {
  it('saves pounds at the precision the rest shows', async () => {
    const { sessionId } = await seedWorkout({ system: 'imperial' });
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    // 100 kg from the last session is 220.5 lb, shown only as a hint.
    expect(screen.getByTestId('set-weight').props.value).toBe('');
    expect(screen.getByTestId('set-weight').props.placeholder).toBe('220.5');

    await type('set-weight', '132.25');
    await type('set-reps', '8');
    await press('session-next');
    await waitFor(() => expect(screen.getByText('Set 1 complete · Resting')).toBeTruthy());

    // The field accepts a second decimal, but the app works in tenths of a
    // pound: the rest reads the saved number, not the raw text.
    expect(screen.getByTestId('set-weight').props.value).toBe('132.3');

    const { db } = await openEncryptedDatabase();
    const stored = await new GymPalDatabase(db).getSetsForSession(sessionId);
    expect(stored).toHaveLength(1);
    expect(stored[0].weightKg).toBe(lbToKg(132.3));
    await db.closeAsync();
  });

  it('keeps a correction made during the rest when finishing from it', async () => {
    const { sessionId } = await seedWorkout();
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    await type('set-weight', '60');
    await type('set-reps', '8');
    await swipeLeft();
    await waitFor(() => expect(screen.getByText('Set 1 complete · Resting')).toBeTruthy());

    // Correct the weight while resting, then finish from this screen instead
    // of swiping on: the correction is what the rest is showing.
    await type('set-weight', '62.5');
    await press('finish-workout');
    await press('confirm-finish');
    await waitFor(() => expect(screen.getByTestId('stat-sets')).toBeTruthy());

    const { db } = await openEncryptedDatabase();
    const stored = await new GymPalDatabase(db).getSetsForSession(sessionId);
    expect(stored).toHaveLength(1);
    expect(stored[0].weightKg).toBe(62.5);
    expect(stored[0].reps).toBe(8);
    await db.closeAsync();
  });

  it('keeps a rest correction when going back and finishing from the set', async () => {
    const { sessionId } = await seedWorkout();
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    await type('set-weight', '60');
    await type('set-reps', '8');
    await swipeLeft();
    await waitFor(() => expect(screen.getByText('Set 1 complete · Resting')).toBeTruthy());

    await type('set-weight', '62.5');
    await swipeRight();
    await waitFor(() => expect(screen.getByText('SET TIME')).toBeTruthy());
    // The set now shows the correction from the rest.
    expect(screen.getByTestId('set-weight').props.value).toBe('62.5');

    await press('finish-workout');
    await press('confirm-finish');
    await waitFor(() => expect(screen.getByTestId('stat-sets')).toBeTruthy());

    const { db } = await openEncryptedDatabase();
    const stored = await new GymPalDatabase(db).getSetsForSession(sessionId);
    expect(stored).toHaveLength(1);
    expect(stored[0].weightKg).toBe(62.5);
    expect(stored[0].reps).toBe(8);
    await db.closeAsync();
  });

  it('does not rewrite a set when an imperial rest was left untouched', async () => {
    const { sessionId } = await seedWorkout({ system: 'imperial', startAtRest: true });
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    // 100 kg reads as 220.5 lb. Leaving the rest without editing must not
    // turn that display back into slightly different kilograms.
    expect(screen.getByTestId('set-weight').props.value).toBe('220.5');
    await press('session-next');
    await waitFor(() => expect(screen.getByText('Set 2 of 2')).toBeTruthy());

    const { db } = await openEncryptedDatabase();
    const stored = await new GymPalDatabase(db).getSetsForSession(sessionId);
    expect(stored).toHaveLength(1);
    expect(stored[0].weightKg).toBe(100);
    expect(stored[0].reps).toBe(8);
    await db.closeAsync();
  });

  it('saves only what was entered and the rest shows exactly that', async () => {
    const { sessionId } = await seedWorkout();
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());

    // The earlier 100 kg and 10 reps are hints in empty fields, not values.
    expect(screen.getByTestId('set-weight').props.value).toBe('');
    expect(screen.getByTestId('set-weight').props.placeholder).toBe('100');
    expect(screen.getByTestId('set-reps').props.value).toBe('');
    expect(screen.getByTestId('set-reps').props.placeholder).toBe('10');

    // Log the set with reps only: the weight stays empty.
    await type('set-reps', '8');
    await swipeLeft();

    await waitFor(() => expect(screen.getByText('Set 1 complete · Resting')).toBeTruthy());
    // The rest is tied to the logged set: the untouched weight is empty, not
    // the 100 kg from the last time this exercise was done.
    expect(screen.getByTestId('set-weight').props.value).toBe('');
    expect(screen.getByTestId('set-reps').props.value).toBe('8');

    await swipeLeft();
    await waitFor(() => expect(screen.getByText('Set 2 of 2')).toBeTruthy());

    // The next set also starts empty; the last set's numbers are hints only.
    expect(screen.getByTestId('set-weight').props.value).toBe('');
    expect(screen.getByTestId('set-reps').props.value).toBe('');
    expect(screen.getByTestId('set-weight').props.placeholder).toBe('100');
    expect(screen.getByTestId('set-reps').props.placeholder).toBe('8');

    // Pressing a stepper adopts the hint and moves from it; typing the same
    // number is what makes it a value.
    await press('set-reps-increment');
    expect(screen.getByTestId('set-reps').props.value).toBe('9');

    // The rest saved the untouched weight as empty: the previous session's
    // 100 kg never reached the row.
    const { db } = await openEncryptedDatabase();
    const stored = await new GymPalDatabase(db).getSetsForSession(sessionId);
    expect(stored).toHaveLength(1);
    expect(stored[0].weightKg).toBeNull();
    expect(stored[0].reps).toBe(8);
    await db.closeAsync();
  });
});
