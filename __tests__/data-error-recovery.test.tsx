import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';

import { GymPalDatabase } from '@/db';
import { resetCryptoMock } from '../test-support/crypto-mock';
import { resetSecureStoreMock } from '../test-support/secure-store-mock';
import { resetSqliteMock } from '../test-support/sqlite-mock';

const APP_DIR = { appDir: './src/app', overrides: {} };

beforeEach(() => {
  resetSqliteMock();
  resetSecureStoreMock();
  resetCryptoMock();
});

async function type(testID: string, text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId(testID), text);
  });
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

/** Walks the onboarding wizard and lands on home. */
async function openHome() {
  await renderRouter(APP_DIR, { initialUrl: '/onboarding' });
  await type('field-name', 'Alex Carter');
  await press('onboarding-continue');
  await waitFor(() => expect(screen.getByTestId('field-height')).toBeTruthy());
  await type('field-height', '180');
  await type('field-weight', '80');
  await press('onboarding-next');
  await waitFor(() => expect(screen.getByTestId('injury-none')).toBeTruthy());
  await press('onboarding-submit');
  await waitFor(() => expect(screen.getByText(/Hello, Alex Carter/)).toBeTruthy());
}

describe('read failure recovery', () => {
  it('does not report zero lifts when the count cannot be read', async () => {
    const spy = jest
      .spyOn(GymPalDatabase.prototype, 'countCompletedSessionsSince')
      .mockRejectedValue(new Error('database is locked'));

    await openHome();

    await waitFor(() => expect(screen.getByText('Lift count unavailable')).toBeTruthy());
    // A failed read is unknown, not zero.
    expect(screen.queryByText(/0 lifts this week/)).toBeNull();

    spy.mockRestore();
  });

  it('offers a way back when the active workout cannot be read', async () => {
    await openHome();

    const spy = jest
      .spyOn(GymPalDatabase.prototype, 'getSession')
      .mockRejectedValue(new Error('database is locked'));

    await act(async () => {
      router.push('/session/999');
    });
    await waitFor(() => expect(screen.getByTestId('session-load-error')).toBeTruthy());

    // The route hides its header and disables the back gesture, so the error
    // screen itself has to provide the exit.
    await press('session-load-error-back');
    await waitFor(() => expect(screen.getByText('Workout history')).toBeTruthy());

    spy.mockRestore();
  });

  it('shows a retry instead of an empty history, and recovers', async () => {
    await openHome();

    const spy = jest
      .spyOn(GymPalDatabase.prototype, 'listSessions')
      .mockRejectedValue(new Error('database is locked'));

    await press('tab-history');
    await waitFor(() => expect(screen.getByTestId('history-error')).toBeTruthy());

    // A failed read is never rendered as "you have no workouts".
    expect(screen.getByText('Could not load your history')).toBeTruthy();
    expect(screen.queryByText('No workouts logged')).toBeNull();

    spy.mockRestore();
    await press('history-error-retry');

    await waitFor(() => expect(screen.getByText('No workouts logged')).toBeTruthy());
    expect(screen.queryByTestId('history-error')).toBeNull();
  });
});
