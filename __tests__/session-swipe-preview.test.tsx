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

/** Presses a finger down and drags left, without lifting it. */
async function beginSwipeLeft() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderGrant?.(touch(280));
    view.props.onResponderMove?.(touch(180));
  });
}

/** Lifts the finger, committing the swipe started by `beginSwipeLeft`. */
async function endSwipeLeft() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderRelease?.(touch(120));
  });
}

/** Presses a finger down and drags right, without lifting it. */
async function beginSwipeRight() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderGrant?.(touch(120));
    view.props.onResponderMove?.(touch(220));
  });
}

/** Lifts the finger, committing the swipe started by `beginSwipeRight`. */
async function endSwipeRight() {
  const view = screen.getByTestId('session-screen');
  await act(async () => {
    view.props.onResponderRelease?.(touch(280));
  });
}

async function type(testID: string, text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), text);
  });
}

/** A three-set workout, sitting on its first set. */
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
  if (!bench) {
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

  await db.closeAsync();
  return { sessionId: session.id };
}

describe('the workout swipe preview', () => {
  it('draws the arriving phase on every forward swipe, including two in a row', async () => {
    const { sessionId } = await seedWorkout();
    await renderRouter(APP_DIR, { initialUrl: `/session/${sessionId}` });
    await waitFor(() => expect(screen.getByTestId('set-weight')).toBeTruthy());
    await type('set-weight', '60');

    // The preview is hidden from screen readers, so the query has to opt in.
    const previewed = (text: string) => screen.getByText(text, { includeHiddenElements: true });

    // The drag draws the rest beside the set, before the finger lifts.
    await beginSwipeLeft();
    expect(previewed('Set 1 complete · Resting')).toBeTruthy();
    await endSwipeLeft();
    await waitFor(() => expect(screen.getByText('REST')).toBeTruthy());

    // The very next swipe goes the same way: it has to draw its own arriving
    // page too, not slide over the bare strip because the preview direction is
    // still latched to the swipe before it.
    await beginSwipeLeft();
    expect(previewed('Set 2 of 3')).toBeTruthy();
    await endSwipeLeft();
    await waitFor(() => expect(screen.getByText('SET TIME')).toBeTruthy());

    // A third forward swipe still previews the next phase.
    await beginSwipeLeft();
    expect(previewed('Set 2 complete · Resting')).toBeTruthy();
    await endSwipeLeft();
    await waitFor(() => expect(screen.getByText('Set 2 complete · Resting')).toBeTruthy());

    // Back swipes share the latch, and must preview just as reliably when two
    // of them happen in a row.
    await beginSwipeRight();
    expect(previewed('Set 2 of 3')).toBeTruthy();
    await endSwipeRight();
    await waitFor(() => expect(screen.getByText('SET TIME')).toBeTruthy());

    await beginSwipeRight();
    expect(previewed('Set 1 complete · Resting')).toBeTruthy();
    await endSwipeRight();
    await waitFor(() => expect(screen.getByText('Set 1 complete · Resting')).toBeTruthy());
  });
});
