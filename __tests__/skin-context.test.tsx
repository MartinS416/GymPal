import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { SkinProvider, useSkin } from '@/skins/skin-context';
import { skinById } from '@/skins/skins';
import {
  resetSecureStoreMock,
  secureStoreMockEntries,
  setItemAsync,
} from '../test-support/secure-store-mock';

function Probe() {
  const {
    hydrated,
    skinId,
    lastRollMonth,
    rollCreditMonth,
    selectSkin,
    unlockSkins,
    earnRoll,
    claimRoll,
    isSkinUnlocked,
    resetSkins,
  } = useSkin();

  return (
    <>
      <Text testID="hydrated">{hydrated ? 'yes' : 'no'}</Text>
      <Text testID="skin-id">{skinId}</Text>
      <Text testID="last-roll">{lastRollMonth ?? 'none'}</Text>
      <Text testID="roll-credit">{rollCreditMonth ?? 'none'}</Text>
      <Text testID="aurora-state">
        {isSkinUnlocked(skinById('aurora')) ? 'open' : 'locked'}
      </Text>
      <Text testID="seigaiha-state">
        {isSkinUnlocked(skinById('seigaiha')) ? 'open' : 'locked'}
      </Text>
      <Pressable testID="select-aurora" onPress={() => selectSkin('aurora')}>
        <Text>Select Aurora</Text>
      </Pressable>
      <Pressable testID="earn-december" onPress={() => earnRoll('2026-12')}>
        <Text>Earn December</Text>
      </Pressable>
      <Pressable testID="earn-january" onPress={() => earnRoll('2027-01')}>
        <Text>Earn January</Text>
      </Pressable>
      <Pressable testID="claim-aurora" onPress={() => claimRoll('aurora')}>
        <Text>Claim Aurora</Text>
      </Pressable>
      <Pressable testID="claim-seigaiha" onPress={() => claimRoll('seigaiha')}>
        <Text>Claim Seigaiha</Text>
      </Pressable>
      <Pressable testID="unlock-all" onPress={() => unlockSkins()}>
        <Text>Unlock all</Text>
      </Pressable>
      <Pressable testID="reset-skins" onPress={resetSkins}>
        <Text>Reset skins</Text>
      </Pressable>
    </>
  );
}

async function renderProvider() {
  return render(
    <SkinProvider>
      <Probe />
    </SkinProvider>
  );
}

/** Unmount before a second render in the same test. */
async function unmountProvider(view: Awaited<ReturnType<typeof renderProvider>>) {
  await view.unmount();
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}


describe('skin collection', () => {
  beforeEach(() => {
    resetSecureStoreMock();
  });

  it('ignores a simulated purchase and a free-era selection from an older save', async () => {
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({ unlocked: true, id: 'seigaiha' })
    );

    const view = await renderProvider();

    await waitFor(() => expect(screen.getByTestId('hydrated').props.children).toBe('yes'));
    expect(screen.getByTestId('skin-id').props.children).toBe('mono');
    expect(screen.getByTestId('seigaiha-state').props.children).toBe('locked');
    expect(screen.getByTestId('aurora-state').props.children).toBe('locked');
    await unmountProvider(view);
  });

  it('restores a persisted App Store entitlement', async () => {
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({ entitlement: 'app-store', id: 'aurora' })
    );

    const view = await renderProvider();

    await waitFor(() => expect(screen.getByTestId('hydrated').props.children).toBe('yes'));
    expect(screen.getByTestId('skin-id').props.children).toBe('aurora');
    expect(screen.getByTestId('aurora-state').props.children).toBe('open');
    await unmountProvider(view);
  });

  it('refuses to select a locked skin', async () => {
    await renderProvider();
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('mono'));

    expect(screen.getByTestId('aurora-state').props.children).toBe('locked');
    await press('select-aurora');
    expect(screen.getByTestId('skin-id').props.children).toBe('mono');
  });

  it('keeps a chosen pack skin across a provider restart', async () => {
    const first = await renderProvider();
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('mono'));

    await press('unlock-all');
    await waitFor(() => expect(screen.getByTestId('aurora-state').props.children).toBe('open'));

    await press('select-aurora');
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));

    await unmountProvider(first);
    const second = await renderProvider();

    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));
    await unmountProvider(second);
  });

  it('refuses to claim a skin without an earned roll credit', async () => {
    await renderProvider();
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('mono'));

    await press('claim-aurora');

    expect(screen.getByTestId('skin-id').props.children).toBe('mono');
    expect(screen.getByTestId('aurora-state').props.children).toBe('locked');
    expect(screen.getByTestId('last-roll').props.children).toBe('none');
    expect(secureStoreMockEntries()['gympal.skins.v1']).toBeUndefined();
  });

  it('clears the saved entitlement, collection and selection', async () => {
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({
        entitlement: 'app-store',
        id: 'aurora',
        rolled: ['seigaiha'],
        rollCreditMonth: '2026-12',
        lastRollMonth: null,
      })
    );

    await renderProvider();
    await waitFor(() => expect(screen.getByTestId('hydrated').props.children).toBe('yes'));
    expect(screen.getByTestId('aurora-state').props.children).toBe('open');
    expect(screen.getByTestId('seigaiha-state').props.children).toBe('open');

    await press('reset-skins');

    expect(screen.getByTestId('skin-id').props.children).toBe('mono');
    expect(screen.getByTestId('aurora-state').props.children).toBe('locked');
    expect(screen.getByTestId('seigaiha-state').props.children).toBe('locked');
    expect(screen.getByTestId('roll-credit').props.children).toBe('none');
    await waitFor(() =>
      expect(secureStoreMockEntries()['gympal.skins.v1']).toBeUndefined()
    );
  });

  it('unlocks a roll skin, equips it, and spends the earned credit', async () => {
    const first = await renderProvider();
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('mono'));

    await press('earn-december');
    await waitFor(() => expect(screen.getByTestId('roll-credit').props.children).toBe('2026-12'));

    await press('claim-aurora');

    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));
    expect(screen.getByTestId('last-roll').props.children).toBe('2026-12');
    expect(screen.getByTestId('roll-credit').props.children).toBe('none');
    expect(screen.getByTestId('aurora-state').props.children).toBe('open');
    expect(screen.getByTestId('seigaiha-state').props.children).toBe('locked');

    // A second claim without another credit is refused, even for another skin.
    await press('claim-seigaiha');
    expect(screen.getByTestId('skin-id').props.children).toBe('aurora');
    expect(screen.getByTestId('last-roll').props.children).toBe('2026-12');
    expect(screen.getByTestId('seigaiha-state').props.children).toBe('locked');

    // Re-earning an already spent month is refused too.
    await press('earn-december');
    expect(screen.getByTestId('roll-credit').props.children).toBe('none');

    // The claim and the month are persisted together for the next launch.
    const saved = JSON.parse(secureStoreMockEntries()['gympal.skins.v1']);
    expect(saved).toMatchObject({
      id: 'aurora',
      rolled: ['aurora'],
      lastRollMonth: '2026-12',
      rollCreditMonth: null,
    });

    await unmountProvider(first);
  });

});
