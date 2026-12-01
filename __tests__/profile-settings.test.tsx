import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { renderRouter, screen } from 'expo-router/testing-library';

import { GymPalDatabase, migrateDatabase, openEncryptedDatabase } from '@/db';
import type { Profile } from '@/lib/profile';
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

async function seedProfile(overrides: Partial<Profile> = {}) {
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
    ...overrides,
  });

  return database;
}

describe('profile details in Settings', () => {
  it('edits the name, height and weight and keeps unrelated preferences', async () => {
    const database = await seedProfile();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByTestId('settings-profile')).toBeTruthy()
    );
    const row = screen.getByTestId('settings-profile');
    expect(row.props.accessibilityLabel).toContain('Alex Carter');
    expect(row.props.accessibilityLabel).toContain('180 cm');
    expect(row.props.accessibilityLabel).toContain('80 kg');

    await press('settings-profile');
    await waitFor(() => expect(screen).toHavePathname('/profile'));

    expect(screen.getByTestId('profile-name').props.value).toBe('Alex Carter');
    expect(screen.getByTestId('profile-height').props.value).toBe('180');
    expect(screen.getByTestId('profile-weight').props.value).toBe('80');

    await type('profile-name', 'Sam Rivera');
    await type('profile-height', '182');
    await type('profile-weight', '82.5');
    await press('profile-save');

    await waitFor(() => expect(screen).toHavePathname('/settings'));
    await waitFor(async () => {
      const stored = await database.getProfile();
      expect(stored?.name).toBe('Sam Rivera');
      expect(stored?.heightCm).toBe(182);
      expect(stored?.weightKg).toBe(82.5);
      // Details editing leaves the injury settings alone.
      expect(stored?.injuries).toEqual(['shoulders']);
      expect(stored?.injuryWarnings).toBe(true);
    });

    expect(
      screen.getByTestId('settings-profile').props.accessibilityLabel
    ).toContain('Sam Rivera');
    expect(
      screen.getByTestId('settings-profile').props.accessibilityLabel
    ).toContain('182 cm');

    await settleNavigation();
  });

  it('keeps the stored details when the editor is left without saving', async () => {
    const database = await seedProfile();

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-profile')).toBeTruthy()
    );
    await press('settings-profile');
    await waitFor(() => expect(screen).toHavePathname('/profile'));

    await type('profile-name', 'Someone Else');
    await press('profile-back');
    await waitFor(() => expect(screen).toHavePathname('/settings'));

    expect((await database.getProfile())?.name).toBe('Alex Carter');
    expect(
      screen.getByTestId('settings-profile').props.accessibilityLabel
    ).toContain('Alex Carter');

    await settleNavigation();
  });

  it('refuses invalid details, explains why, and saves once they are fixed', async () => {
    const database = await seedProfile();

    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    await waitFor(() => expect(screen.getByTestId('profile-name')).toBeTruthy());

    await type('profile-name', 'A');
    await type('profile-height', '90');
    await type('profile-weight', '400');
    await press('profile-save');

    await waitFor(() =>
      expect(
        screen.getByText('Name must be at least 2 characters')
      ).toBeTruthy()
    );
    const nameError = screen.getByText('Name must be at least 2 characters');
    expect(nameError.props.accessibilityRole).toBe('alert');
    expect(screen.getByTestId('profile-name').props.accessibilityHint).toBe(
      'Name must be at least 2 characters'
    );
    expect(screen.getByText('Height must be between 100 and 250 cm')).toBeTruthy();
    expect(screen.getByText('Weight must be between 25 and 300 kg')).toBeTruthy();
    expect(screen.getByTestId('profile-errors').props.accessibilityLiveRegion).toBe(
      'polite'
    );
    expect(screen).toHavePathname('/profile');
    expect((await database.getProfile())?.name).toBe('Alex Carter');
    expect((await database.getProfile())?.heightCm).toBe(180);

    await type('profile-name', 'Alex C');
    await type('profile-height', '181');
    await type('profile-weight', '81');
    await press('profile-save');

    await waitFor(() => expect(screen).toHavePathname('/settings'));
    await waitFor(async () => {
      const stored = await database.getProfile();
      expect(stored?.name).toBe('Alex C');
      expect(stored?.heightCm).toBe(181);
      expect(stored?.weightKg).toBe(81);
    });

    await settleNavigation();
  });

  it('edits an imperial profile without shifting the untouched height', async () => {
    const database = await seedProfile({ system: 'imperial' });

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-profile')).toBeTruthy()
    );
    const row = screen.getByTestId('settings-profile');
    expect(row.props.accessibilityLabel).toContain('5\'11"');
    expect(row.props.accessibilityLabel).toContain('176 lb');

    await press('settings-profile');
    await waitFor(() =>
      expect(screen.getByTestId('profile-height-feet')).toBeTruthy()
    );

    expect(screen.getByTestId('profile-height-feet').props.value).toBe('5');
    expect(screen.getByTestId('profile-height-inches').props.value).toBe('11');
    expect(screen.getByTestId('profile-weight').props.value).toBe('176');

    // Change only the weight. The height must not drift through conversion.
    await type('profile-weight', '180');
    await press('profile-save');

    await waitFor(() => expect(screen).toHavePathname('/settings'));
    await waitFor(async () => {
      const stored = await database.getProfile();
      expect(stored?.system).toBe('imperial');
      expect(stored?.heightCm).toBe(180);
      expect(stored?.weightKg).toBeCloseTo(81.6466, 3);
      expect(stored?.name).toBe('Alex Carter');
    });

    await settleNavigation();
  });

  it('opens a foot-boundary imperial height as 6 ft 0 in and saves nothing unchanged', async () => {
    const database = await seedProfile({ system: 'imperial', heightCm: 182 });

    await renderRouter(APP_DIR, { initialUrl: '/settings' });
    await waitFor(() =>
      expect(screen.getByTestId('settings-profile')).toBeTruthy()
    );
    expect(
      screen.getByTestId('settings-profile').props.accessibilityLabel
    ).toContain('6\'0"');

    await press('settings-profile');
    await waitFor(() =>
      expect(screen.getByTestId('profile-height-feet')).toBeTruthy()
    );
    // 182 cm used to open as a rejected 5 ft 12 in.
    expect(screen.getByTestId('profile-height-feet').props.value).toBe('6');
    expect(screen.getByTestId('profile-height-inches').props.value).toBe('0');

    const saveProfile = jest.spyOn(GymPalDatabase.prototype, 'saveProfile');
    try {
      await press('profile-save');
      await waitFor(() => expect(screen).toHavePathname('/settings'));
      // An unchanged form closes without writing anything.
      expect(saveProfile).not.toHaveBeenCalled();
    } finally {
      saveProfile.mockRestore();
    }

    expect((await database.getProfile())?.heightCm).toBe(182);
    await settleNavigation();
  });

  it('does not dirty untouched measurements when a profile write lands while editing', async () => {
    const database = await seedProfile({ heightCm: 180.7, weightKg: 80.4 });
    const originalSave = GymPalDatabase.prototype.saveProfile;
    let releaseUnits!: () => void;
    const unitsGate = new Promise<void>((resolve) => {
      releaseUnits = resolve;
    });
    const saveProfile = jest
      .spyOn(GymPalDatabase.prototype, 'saveProfile')
      .mockImplementationOnce(async function (this: GymPalDatabase, next) {
        await unitsGate;
        return originalSave.call(this, next);
      });

    try {
      await renderRouter(APP_DIR, { initialUrl: '/settings' });
      await waitFor(() =>
        expect(screen.getByTestId('settings-profile')).toBeTruthy()
      );

      // Hold the unit preference save open, then open the details editor
      // while the stored profile still reports metric units.
      await press('settings-units-imperial');
      await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));

      await press('settings-profile');
      await waitFor(() => expect(screen).toHavePathname('/profile'));
      expect(screen.getByTestId('profile-height').props.value).toBe('181');
      await settleNavigation();

      await act(async () => {
        releaseUnits();
        await unitsGate;
      });
      await settleNavigation();
      await waitFor(async () => {
        expect((await database.getProfile())?.system).toBe('imperial');
      });

      // The editor still holds the metric draft it opened with.
      expect(screen.getByTestId('profile-height').props.value).toBe('181');

      await type('profile-name', 'Alex C.');
      await press('profile-save');
      await waitFor(() => expect(screen).toHavePathname('/settings'));

      const stored = await database.getProfile();
      expect(stored?.name).toBe('Alex C.');
      expect(stored?.system).toBe('imperial');
      expect(stored?.heightCm).toBe(180.7);
      expect(stored?.weightKg).toBe(80.4);

      await settleNavigation();
    } finally {
      saveProfile.mockRestore();
    }
  });

  it('saves a name when imperial display rounds a stored measurement out of range', async () => {
    const database = await seedProfile({
      name: 'Alex Carter',
      system: 'imperial',
      heightCm: 100,
      weightKg: 300,
    });

    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    await waitFor(() =>
      expect(screen.getByTestId('profile-name')).toBeTruthy()
    );

    // 100 cm rounds to 3 ft 3 in and 300 kg to 661 lb; both are stored
    // values that must not block an edit to the name alone.
    expect(screen.getByTestId('profile-height-feet').props.value).toBe('3');
    expect(screen.getByTestId('profile-height-inches').props.value).toBe('3');
    expect(screen.getByTestId('profile-weight').props.value).toBe('661');

    await type('profile-name', 'Alex C.');
    await press('profile-save');
    await waitFor(() => expect(screen).toHavePathname('/settings'));

    await waitFor(async () => {
      const stored = await database.getProfile();
      expect(stored?.name).toBe('Alex C.');
      expect(stored?.heightCm).toBe(100);
      expect(stored?.weightKg).toBe(300);
      expect(stored?.system).toBe('imperial');
    });

    await settleNavigation();
  });

  it('changes only the name without rewriting the stored body values', async () => {
    const database = await seedProfile({ heightCm: 180.7, weightKg: 80.4 });

    await renderRouter(APP_DIR, { initialUrl: '/profile' });
    await waitFor(() => expect(screen.getByTestId('profile-name')).toBeTruthy());

    await type('profile-name', 'Alex C.');
    await press('profile-save');

    await waitFor(() => expect(screen).toHavePathname('/settings'));
    const stored = await database.getProfile();
    expect(stored?.name).toBe('Alex C.');
    expect(stored?.heightCm).toBe(180.7);
    expect(stored?.weightKg).toBe(80.4);

    await settleNavigation();
  });

  it('shows a failed save in the footer and lets the user retry', async () => {
    const database = await seedProfile();
    const saveProfile = jest
      .spyOn(GymPalDatabase.prototype, 'saveProfile')
      .mockRejectedValueOnce(new Error('disk full'));

    try {
      await renderRouter(APP_DIR, { initialUrl: '/profile' });
      await waitFor(() =>
        expect(screen.getByTestId('profile-name')).toBeTruthy()
      );

      await type('profile-name', 'Sam Rivera');
      await press('profile-save');

      const footer = screen.getByTestId('profile-footer');
      await waitFor(() =>
        expect(
          within(footer).getByText(
            'Could not save your details. Please try again.'
          )
        ).toBeTruthy()
      );
      expect(
        within(footer).getByText(
          'Could not save your details. Please try again.'
        ).props.accessibilityRole
      ).toBe('alert');
      expect(screen).toHavePathname('/profile');
      expect((await database.getProfile())?.name).toBe('Alex Carter');

      // Editing clears the stale failure banner before the retry.
      await type('profile-name', 'Sam Rivera');
      await waitFor(() =>
        expect(
          screen.queryByText('Could not save your details. Please try again.')
        ).toBeNull()
      );

      await press('profile-save');
      await waitFor(() => expect(screen).toHavePathname('/settings'));
      expect((await database.getProfile())?.name).toBe('Sam Rivera');

      await settleNavigation();
    } finally {
      saveProfile.mockRestore();
    }
  });
});
