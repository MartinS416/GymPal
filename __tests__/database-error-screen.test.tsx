import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseErrorScreen } from '@/components/database-error-screen';
import { DatabaseError } from '@/db/errors';
import { SkinProvider } from '@/skins/skin-context';

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('database recovery screen', () => {
  it('explains a failed deletion instead of re-enabling the button silently', async () => {
    const onDeleteAllData = jest
      .fn<() => Promise<void>>()
      .mockRejectedValue(new Error('disk is busy'));
    const onRetry = jest.fn<() => void>();

    const view = await render(
      <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
        <SkinProvider>
          <DatabaseErrorScreen
            error={
              new DatabaseError(
                'OPEN_FAILED',
                'Could not open the database',
                'The database could not be opened.'
              )
            }
            onRetry={onRetry}
            onDeleteAllData={onDeleteAllData}
          />
        </SkinProvider>
      </SafeAreaProvider>
    );

    await act(async () => {
      fireEvent.press(view.getByTestId('database-delete-data'));
    });
    expect(view.getByText('Confirm deletion')).toBeTruthy();

    await act(async () => {
      fireEvent.press(view.getByTestId('database-delete-data'));
    });

    await waitFor(() =>
      expect(view.getByTestId('database-delete-error').props.children).toBe(
        'Your data could not be fully deleted. Please try again.'
      )
    );
    expect(onDeleteAllData).toHaveBeenCalledTimes(1);
  });
});
