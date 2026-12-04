import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';

import { GymPalDatabase, migrateDatabase } from '@/db';
import { openEncryptedDatabase } from '@/db/client';
import { resetCryptoMock } from '../test-support/crypto-mock';
import { resetSecureStoreMock } from '../test-support/secure-store-mock';
import { resetSqliteMock } from '../test-support/sqlite-mock';

const APP_DIR = { appDir: './src/app', overrides: {} };

const mockScrollTo = jest.fn();

/**
 * Home's only need from `Screen` here is the scroll view it exposes through
 * `scrollRef`. This stand-in hands back a recording one, so the tests can see
 * the scroll-to-top call that follows a second tap on the Home tab — under the
 * test renderer the real native scroll view would swallow it.
 */
jest.mock('@/components/screen', () => {
  const React = jest.requireActual<typeof import('react')>('react');

  function Screen({
    children,
    scrollRef,
  }: {
    children?: React.ReactNode;
    scrollRef?: { current: unknown };
  }) {
    React.useEffect(() => {
      if (scrollRef) {
        scrollRef.current = { scrollTo: mockScrollTo };
      }
      return () => {
        if (scrollRef) {
          scrollRef.current = null;
        }
      };
    }, [scrollRef]);

    return React.createElement(React.Fragment, null, children);
  }

  return { Screen };
});

beforeEach(() => {
  resetSqliteMock();
  resetSecureStoreMock();
  resetCryptoMock();
  mockScrollTo.mockClear();
});

/** A profile is all Home needs to render; the feed itself may be empty. */
async function openHome(): Promise<void> {
  const { db } = await openEncryptedDatabase();
  await migrateDatabase(db);
  await new GymPalDatabase(db).saveProfile({
    name: 'Alex Carter',
    heightCm: 180,
    weightKg: 80,
    system: 'metric',
    injuries: [],
    injuryWarnings: true,
  });
  await db.closeAsync();

  await renderRouter(APP_DIR, { initialUrl: '/home' });
  await waitFor(() => expect(screen.getByText('Hello, Alex Carter')).toBeTruthy());
}

describe('home scroll to top', () => {
  it('scrolls back to the top when the active Home tab is pressed again', async () => {
    await openHome();

    await act(async () => {
      fireEvent.press(screen.getByTestId('tab-home'));
    });

    // The hook scrolls on the next frame.
    await waitFor(() =>
      expect(mockScrollTo).toHaveBeenCalledWith({ y: 0, animated: true })
    );
  });

  it('leaves the scroll alone when Home is opened from another tab, then scrolls on a re-tap', async () => {
    await openHome();

    await act(async () => {
      fireEvent.press(screen.getByTestId('tab-history'));
    });
    await waitFor(() => expect(screen).toHavePathname('/history'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('tab-home'));
    });
    await waitFor(() => expect(screen).toHavePathname('/home'));

    // Let any frame the press might have scheduled run.
    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    expect(mockScrollTo).not.toHaveBeenCalled();

    // The listener survived the trip to another tab: a re-tap now scrolls.
    await act(async () => {
      fireEvent.press(screen.getByTestId('tab-home'));
    });
    await waitFor(() =>
      expect(mockScrollTo).toHaveBeenCalledWith({ y: 0, animated: true })
    );
  });
});
