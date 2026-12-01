import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';

import { ErrorState } from '@/components/states';

describe('ErrorState', () => {
  it('explains the failure and retries when asked', async () => {
    const onRetry = jest.fn();

    await render(
      <ErrorState
        title="Could not load your plans"
        description="Your plans are still on this device."
        onRetry={onRetry}
      />
    );

    expect(screen.getByText('Could not load your plans')).toBeTruthy();
    expect(screen.getByText('Your plans are still on this device.')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('error-state-retry'));
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('lets a screen give the state its own test id', async () => {
    await render(
      <ErrorState title="Could not load your history" onRetry={() => {}} testID="history-error" />
    );

    expect(screen.getByTestId('history-error')).toBeTruthy();
    expect(screen.getByTestId('history-error-retry')).toBeTruthy();
  });
});
