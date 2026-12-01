import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { SkinProvider, useSkin } from '@/skins/skin-context';
import { skinById } from '@/skins/skins';
import {
  resetSecureStoreMock,
  setItemAsync,
} from '../test-support/secure-store-mock';

function Probe() {
  const {
    skinId,
    lastRollMonth,
    rollCreditMonth,
    earnRoll,
    claimRoll,
    isSkinUnlocked,
  } = useSkin();

  return (
    <>
      <Text testID="skin-id">{skinId}</Text>
      <Text testID="last-roll">{lastRollMonth ?? 'none'}</Text>
      <Text testID="roll-credit">{rollCreditMonth ?? 'none'}</Text>
      <Text testID="aurora-state">
        {isSkinUnlocked(skinById('aurora')) ? 'open' : 'locked'}
      </Text>
      <Pressable testID="earn-january" onPress={() => earnRoll('2027-01')}>
        <Text>Earn January</Text>
      </Pressable>
      <Pressable testID="claim-aurora" onPress={() => claimRoll('aurora')}>
        <Text>Claim Aurora</Text>
      </Pressable>
    </>
  );
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

describe('banked skin rolls', () => {
  beforeEach(() => {
    resetSecureStoreMock();
  });

  it('restores a banked roll and keeps only one waiting credit', async () => {
    // This is the shape a previous launch leaves behind: December was earned
    // but never spent. Restoring it must not lose the roll at the boundary.
    await setItemAsync(
      'gympal.skins.v1',
      JSON.stringify({
        entitlement: null,
        id: 'mono',
        rolled: [],
        rollCreditMonth: '2026-12',
        lastRollMonth: null,
      })
    );

    await render(
      <SkinProvider>
        <Probe />
      </SkinProvider>
    );

    await waitFor(() => expect(screen.getByTestId('roll-credit').props.children).toBe('2026-12'));
    expect(screen.getByTestId('skin-id').props.children).toBe('mono');

    // A second eligible month cannot stack a second waiting credit.
    await press('earn-january');
    expect(screen.getByTestId('roll-credit').props.children).toBe('2026-12');

    await press('claim-aurora');
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));
    expect(screen.getByTestId('last-roll').props.children).toBe('2026-12');
    expect(screen.getByTestId('roll-credit').props.children).toBe('none');

    // After spending December's banked roll, January's roll can be earned.
    await press('earn-january');
    await waitFor(() => expect(screen.getByTestId('roll-credit').props.children).toBe('2027-01'));
  });
});
