import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Alert, Text, type AlertButton } from 'react-native';

import { GymPalDatabase, migrateDatabase, openEncryptedDatabase } from '@/db';
import { SkinProvider, useSkin } from '@/skins/skin-context';
import { SkinPicker } from '@/skins/skin-picker';
import { SkinStore } from '@/skins/skin-store';
import { SKINS, SKIN_PACK_PRODUCT_ID, skinById } from '@/skins/skins';
import { resetCryptoMock } from '../test-support/crypto-mock';
import {
  resetSecureStoreMock,
  secureStoreMockEntries,
  setItemAsync,
} from '../test-support/secure-store-mock';
import { resetSqliteMock } from '../test-support/sqlite-mock';

const APP_DIR = { appDir: './src/app', overrides: {} };
const lockedSkins = SKINS.filter((skin) => !skin.free);

let mockStorefront: {
  mode: 'app-store' | 'test' | 'unavailable';
  prices: Record<string, string>;
} = { mode: 'test', prices: {} };

jest.mock('@/lib/use-storefront', () => ({
  useStorefront: () => mockStorefront,
}));

jest.mock('@/lib/app-store', () => ({
  purchaseProduct: jest.fn(),
  restoreProduct: jest.fn(),
}));

const store = jest.requireMock('@/lib/app-store') as {
  purchaseProduct: jest.Mock;
  restoreProduct: jest.Mock;
};

let alert: jest.SpyInstance;

function PickerHarness() {
  const { hydrated } = useSkin();
  return (
    <>
      <Text testID="hydrated">{hydrated ? 'yes' : 'no'}</Text>
      <SkinPicker />
    </>
  );
}

function StoreHarness() {
  const { hydrated, allSkinsUnlocked, isSkinUnlocked } = useSkin();
  return (
    <>
      <Text testID="hydrated">{hydrated ? 'yes' : 'no'}</Text>
      <Text testID="every-skin">{allSkinsUnlocked ? 'yes' : 'no'}</Text>
      <Text testID="aurora-open">
        {isSkinUnlocked(skinById('aurora')) ? 'yes' : 'no'}
      </Text>
      <SkinStore />
    </>
  );
}

function textOf(testID: string): string {
  const children = screen.getByTestId(testID).props.children;
  return Array.isArray(children) ? children.join('') : String(children);
}

async function waitForHydration() {
  await waitFor(() => expect(textOf('hydrated')).toBe('yes'));
}

async function seedProfile(): Promise<void> {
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
}

beforeEach(() => {
  resetSqliteMock();
  resetSecureStoreMock();
  resetCryptoMock();
  mockStorefront = { mode: 'test', prices: {} };
  store.purchaseProduct.mockReset().mockResolvedValue('purchased');
  store.restoreProduct.mockReset().mockResolvedValue(false);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  alert.mockRestore();
});

describe('skins on a fresh install', () => {
  it('locks every non-free skin and leaves the default skin usable', async () => {
    await render(
      <SkinProvider>
        <PickerHarness />
      </SkinProvider>
    );
    await waitForHydration();

    expect(screen.getByTestId('settings-skin-mono').props.accessibilityState.disabled).toBe(
      false
    );
    for (const skin of lockedSkins) {
      expect(
        screen.getByTestId(`settings-skin-${skin.id}`).props.accessibilityState.disabled
      ).toBe(true);
    }
    expect(screen.getAllByText('Locked')).toHaveLength(lockedSkins.length);
  });
});

describe('the skin pack', () => {
  it('offers the $1.99 pack and unlocks every skin after a simulated purchase', async () => {
    const first = await render(
      <SkinProvider>
        <StoreHarness />
      </SkinProvider>
    );
    await waitForHydration();

    expect(textOf('every-skin')).toBe('no');
    expect(textOf('aurora-open')).toBe('no');

    const unlock = screen.getByTestId('settings-skins-unlock');
    expect(unlock.props.accessibilityLabel).toBe('Unlock all skins · $1.99');
    expect(unlock.props.accessibilityState.disabled).toBe(false);

    await act(async () => {
      fireEvent.press(unlock);
    });

    const [title, message, buttons] = alert.mock.calls[0] as [
      string,
      string,
      AlertButton[],
    ];
    expect(title).toBe('Unlock all skins?');
    expect(message).toContain('$1.99');
    const buy = buttons.find((button) => button.text === 'Unlock');
    expect(buy).toBeTruthy();

    await act(async () => {
      buy?.onPress?.();
    });

    await waitFor(() => expect(textOf('every-skin')).toBe('yes'));
    expect(textOf('aurora-open')).toBe('yes');
    expect(store.purchaseProduct).toHaveBeenCalledWith(
      SKIN_PACK_PRODUCT_ID,
      'test',
      false
    );
    expect(alert.mock.calls[1]?.[0]).toBe('Skins unlocked (test)');
    expect(alert.mock.calls[1]?.[1]).toContain('until GymPal restarts');

    // The simulated unlock is session-only: nothing is written that a later
    // release install could restore.
    expect(secureStoreMockEntries()['gympal.skins.v1']).toBeUndefined();

    await first.unmount();
    await render(
      <SkinProvider>
        <StoreHarness />
      </SkinProvider>
    );
    await waitForHydration();

    expect(textOf('every-skin')).toBe('no');
    expect(textOf('aurora-open')).toBe('no');
  });

  it('restores an earlier App Store purchase automatically', async () => {
    mockStorefront = {
      mode: 'app-store',
      prices: { [SKIN_PACK_PRODUCT_ID]: '$1.99' },
    };
    store.restoreProduct.mockResolvedValue(true);

    await render(
      <SkinProvider>
        <StoreHarness />
      </SkinProvider>
    );

    await waitFor(() => expect(textOf('every-skin')).toBe('yes'));
    expect(store.restoreProduct).toHaveBeenCalledWith(SKIN_PACK_PRODUCT_ID);

    const saved = JSON.parse(
      secureStoreMockEntries()['gympal.skins.v1']
    ) as { entitlement: 'app-store' | null };
    expect(saved.entitlement).toBe('app-store');
  });

  it('still restores when the product lookup is unavailable', async () => {
    mockStorefront = { mode: 'unavailable', prices: {} };
    store.restoreProduct.mockResolvedValue(true);

    await render(
      <SkinProvider>
        <StoreHarness />
      </SkinProvider>
    );

    await waitFor(() => expect(textOf('every-skin')).toBe('yes'));
    expect(store.restoreProduct).toHaveBeenCalledWith(SKIN_PACK_PRODUCT_ID);
  });

  it('restores from the Appearance control when the automatic check finds nothing', async () => {
    mockStorefront = {
      mode: 'app-store',
      prices: { [SKIN_PACK_PRODUCT_ID]: '$1.99' },
    };

    await render(
      <SkinProvider>
        <StoreHarness />
      </SkinProvider>
    );
    await waitForHydration();
    await waitFor(() =>
      expect(screen.getByTestId('settings-skins-restore')).toBeTruthy()
    );
    expect(textOf('every-skin')).toBe('no');

    const callsBefore = store.restoreProduct.mock.calls.length;
    store.restoreProduct.mockResolvedValue(true);

    await act(async () => {
      fireEvent.press(screen.getByTestId('settings-skins-restore'));
    });

    await waitFor(() => expect(textOf('every-skin')).toBe('yes'));
    expect(store.restoreProduct.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(
      alert.mock.calls.some((call) => call[0] === 'Skins restored')
    ).toBe(true);
  });
});

describe('Appearance in Settings', () => {
  it('shows every non-free skin locked and the $1.99 pack', async () => {
    await seedProfile();
    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByTestId('settings-skin-aurora')).toBeTruthy()
    );
    await waitFor(() =>
      expect(screen.getByTestId('settings-skins-unlock')).toBeTruthy()
    );

    expect(
      screen.getByTestId('settings-skin-aurora').props.accessibilityState.disabled
    ).toBe(true);
    expect(
      screen.getByTestId('settings-skins-unlock').props.accessibilityLabel
    ).toBe('Unlock all skins · $1.99');
  });

  it('hides the pack when the monthly case has collected every skin', async () => {
    await seedProfile();
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({
        entitlement: null,
        id: 'mono',
        rolled: lockedSkins.map((skin) => skin.id),
        rollCreditMonth: null,
        lastRollMonth: null,
      })
    );

    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByText('All skins are unlocked.')).toBeTruthy()
    );
    expect(screen.queryByTestId('settings-skins-unlock')).toBeNull();
  });

  it('locks an install that still has the old simulated entitlement', async () => {
    await seedProfile();
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({ unlocked: true, id: 'aurora' })
    );

    await renderRouter(APP_DIR, { initialUrl: '/settings' });

    await waitFor(() =>
      expect(screen.getByTestId('settings-skins-unlock')).toBeTruthy()
    );
    expect(
      screen.getByTestId('settings-skin-aurora').props.accessibilityState.disabled
    ).toBe(true);
    expect(
      screen.getByTestId('settings-skin-mono').props.accessibilityState.disabled
    ).toBe(false);
  });
});
