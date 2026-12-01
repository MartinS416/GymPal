import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { GymPalDatabase, migrateDatabase } from '@/db';
import { openEncryptedDatabase } from '@/db/client';
import { addMonths, dayOfMonth, monthKey, startOfMonth } from '@/lib/calendar';
import {
  CASE_REEL_LENGTH,
  CASE_TARGET_INDEX,
  buildCaseReel,
  caseCardCentreX,
  caseTargetX,
} from '@/skins/skin-roll';
import { skinById } from '@/skins/skins';
import { resetCryptoMock } from '../test-support/crypto-mock';
import {
  resetSecureStoreMock,
  secureStoreMockEntries,
} from '../test-support/secure-store-mock';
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

function textOf(testID: string): string {
  const children = screen.getByTestId(testID).props.children;
  return Array.isArray(children) ? children.join('') : String(children);
}

/**
 * Seeds one completed session per listed day. Repeating a day adds a second
 * session on that day, which must not increase the collection progress.
 */
async function seedTrainingDays(days: number[], monthOffset = 0): Promise<void> {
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

  const monthStart = addMonths(startOfMonth(Date.now()), monthOffset);
  for (const day of days) {
    const startedAt = dayOfMonth(monthStart, day) + 12 * 60 * 60 * 1000;
    const session = await database.startSession({ title: `Day ${day}`, startedAt });
    await database.logSet({
      sessionId: session.id,
      exerciseId: bench.id,
      setNumber: 1,
      weightKg: 60,
      reps: 8,
      completedAt: startedAt + 60_000,
    });
    await database.completeSession(session.id, { endedAt: startedAt + 30 * 60_000 });
  }

  await db.closeAsync();
}

describe('the monthly skin roll', () => {
  it('stays locked until 10 different days are completed', async () => {
    // Ten sessions over nine days: the repeated day still counts only once.
    await seedTrainingDays([1, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() => expect(textOf('settings-skin-roll-progress')).toBe('9/10'));
    expect(screen.getByTestId('settings-skin-roll-open').props.accessibilityState.disabled).toBe(
      true
    );
    expect(screen.getByTestId('settings-skin-roll-open').props.accessibilityLabel).toBe(
      'Roll locked · 9/10'
    );
    expect(screen.getByText(/1 more completed workout day this month/)).toBeTruthy();
  });

  it('opens a case after ten different days and spends the month’s roll', async () => {
    const reducedMotion = jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    await seedTrainingDays([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() => expect(textOf('settings-skin-roll-progress')).toBe('10/10'));
    expect(screen.getByTestId('settings-skin-roll-open').props.accessibilityState.disabled).toBe(
      false
    );

    await press('settings-skin-roll-open');

    await waitFor(() => expect(screen.getByTestId('skin-case-result')).toBeTruthy());
    expect(screen.getByText('Skin unlocked')).toBeTruthy();
    expect(screen.getByTestId('skin-case-done')).toBeTruthy();

    const saved = JSON.parse(secureStoreMockEntries()['gympal.skins.v1']);
    expect(saved.lastRollMonth).toBe(monthKey(Date.now()));
    expect(saved.rollCreditMonth).toBeNull();
    expect(saved.rolled).toHaveLength(1);
    expect(saved.id).toBe(saved.rolled[0]);

    await press('skin-case-done');
    await waitFor(() => expect(screen.queryByTestId('skin-case-modal')).toBeNull());
    expect(screen.getByTestId('settings-skin-roll-open').props.accessibilityLabel).toBe(
      'Roll used this month'
    );

    reducedMotion.mockRestore();
  });

  it('carries a roll earned last month into this month', async () => {
    const reducedMotion = jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    await seedTrainingDays([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], -1);
    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    const previousMonth = monthKey(addMonths(startOfMonth(Date.now()), -1));
    await waitFor(() => expect(textOf('settings-skin-roll-progress')).toBe('0/10'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-skin-roll-open').props.accessibilityState.disabled).toBe(
        false
      )
    );
    expect(screen.getByText(/Roll ready from/)).toBeTruthy();

    await press('settings-skin-roll-open');
    await waitFor(() => expect(screen.getByTestId('skin-case-result')).toBeTruthy());

    const saved = JSON.parse(secureStoreMockEntries()['gympal.skins.v1']);
    expect(saved.lastRollMonth).toBe(previousMonth);
    expect(saved.rollCreditMonth).toBeNull();

    await press('skin-case-done');
    reducedMotion.mockRestore();
  });
});

describe('the case reel', () => {
  it('plants the result at the target and keeps it under the centre marker', () => {
    const result = skinById('aurora');
    const reel = buildCaseReel(result);

    expect(reel).toHaveLength(CASE_REEL_LENGTH);
    expect(reel[CASE_TARGET_INDEX]).toBe(result);

    const viewport = 360;
    const distance = caseCardCentreX(viewport) - caseTargetX(viewport);
    expect(distance).toBeGreaterThan(0);
    expect(distance % 1).toBe(0);
  });
});
