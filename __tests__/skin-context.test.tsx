import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { SkinProvider, useSkin } from '@/skins/skin-context';
import { resetSecureStoreMock } from '../test-support/secure-store-mock';

function Probe() {
  const { skinId, selectSkin } = useSkin();
  return (
    <Pressable testID="select-aurora" onPress={() => selectSkin('aurora')}>
      <Text testID="skin-id">{skinId}</Text>
    </Pressable>
  );
}

describe('skin preference', () => {
  beforeEach(() => {
    resetSecureStoreMock();
  });

  it('keeps the chosen skin across a provider restart', async () => {
    const first = await render(
      <SkinProvider>
        <Probe />
      </SkinProvider>
    );

    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('mono'));

    fireEvent.press(screen.getByTestId('select-aurora'));
    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));

    await first.unmount();

    await render(
      <SkinProvider>
        <Probe />
      </SkinProvider>
    );

    await waitFor(() => expect(screen.getByTestId('skin-id').props.children).toBe('aurora'));
  });
});
