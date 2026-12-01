import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { SkinProvider, useSkin } from '@/skins/skin-context';
import { SkinPicker } from '@/skins/skin-picker';
import { skinById } from '@/skins/skins';
import { resetSecureStoreMock } from '../test-support/secure-store-mock';

// Simulate a build compiled with EXPO_PUBLIC_UNLOCK_ALL_SKINS=1.
jest.mock('@/skins/skins', () => {
  const actual = jest.requireActual<typeof import('@/skins/skins')>('@/skins/skins');
  return { ...actual, ALL_SKINS_UNLOCKED: true };
});

function Harness() {
  const { hydrated, allSkinsUnlocked, isSkinUnlocked, skinId, selectSkin } =
    useSkin();
  return (
    <>
      <Text testID="hydrated">{hydrated ? 'yes' : 'no'}</Text>
      <Text testID="every-skin">{allSkinsUnlocked ? 'yes' : 'no'}</Text>
      <Text testID="aurora-open">
        {isSkinUnlocked(skinById('aurora')) ? 'yes' : 'no'}
      </Text>
      <Text testID="selected">{skinId}</Text>
      <Pressable testID="select-aurora" onPress={() => selectSkin('aurora')}>
        <Text>Aurora</Text>
      </Pressable>
      <SkinPicker />
    </>
  );
}

function textOf(testID: string): string {
  const children = screen.getByTestId(testID).props.children;
  return Array.isArray(children) ? children.join('') : String(children);
}

describe('an all-skins test build', () => {
  beforeEach(() => {
    resetSecureStoreMock();
  });

  it('treats every skin as owned without a purchase or a roll', async () => {
    await render(
      <SkinProvider>
        <Harness />
      </SkinProvider>
    );

    await waitFor(() => expect(textOf('hydrated')).toBe('yes'));

    expect(textOf('every-skin')).toBe('yes');
    expect(textOf('aurora-open')).toBe('yes');
    expect(
      screen.getByTestId('settings-skin-aurora').props.accessibilityState.disabled
    ).toBe(false);

    await act(async () => {
      fireEvent.press(screen.getByTestId('select-aurora'));
    });
    expect(textOf('selected')).toBe('aurora');
  });
});
