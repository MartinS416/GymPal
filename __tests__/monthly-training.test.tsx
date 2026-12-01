import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { GymPalDatabase } from '@/db/database';
import { useMonthlyTraining } from '@/skins/use-monthly-training';

const DECEMBER = new Date(2026, 11, 15, 12).getTime();
const JANUARY = new Date(2027, 0, 15, 12).getTime();
const JANUARY_START = new Date(2027, 0, 1).getTime();
const TEN_DECEMBER_DAYS = Array.from({ length: 10 }, (_, index) =>
  new Date(2026, 11, index + 1, 12).getTime()
);

function Probe({ database, now }: { database: GymPalDatabase; now: number }) {
  const training = useMonthlyTraining(database, now);
  return (
    <Text testID="snapshot">
      {training.month}:{training.currentDays?.length ?? 'loading'}:
      {training.loading ? 'loading' : 'ready'}
    </Text>
  );
}

describe('monthly training data', () => {
  it('does not treat last month’s ten days as this month’s progress', async () => {
    let resolveJanuary: (days: number[]) => void = () => {};
    const database = {
      getCompletedTrainingDaysBetween: jest.fn((since: number) => {
        if (since === JANUARY_START) {
          return new Promise<number[]>((resolve) => {
            resolveJanuary = resolve;
          });
        }
        return Promise.resolve(TEN_DECEMBER_DAYS);
      }),
    } as unknown as GymPalDatabase;

    const view = await render(<Probe database={database} now={DECEMBER} />);
    await waitFor(() => expect(screen.getByTestId('snapshot').props.children.join('')).toBe('2026-12:10:ready'));

    await act(async () => {
      await view.rerender(<Probe database={database} now={JANUARY} />);
    });

    // The old snapshot still exists in state, but it belongs to December and
    // must not be presented as January progress while the new query is open.
    expect(screen.getByTestId('snapshot').props.children.join('')).toBe('2027-01:loading:loading');

    await act(async () => {
      resolveJanuary([]);
    });
    await waitFor(() => expect(screen.getByTestId('snapshot').props.children.join('')).toBe('2027-01:0:ready'));
  });
});
