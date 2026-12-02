import { renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { PreviousPerformance } from '@/db/repositories/sessions';

const mockGetPreviousPerformance = jest.fn<
  (exerciseId: number, options?: { excludeSessionId?: number }) => Promise<PreviousPerformance | null>
>();

jest.mock('@/db/database-provider', () => ({
  useDatabase: () => ({ getPreviousPerformance: mockGetPreviousPerformance }),
}));

// eslint-disable-next-line import/first -- the database mock has to be in place.
import { usePreviousPerformances } from '@/hooks/use-previous-performances';

const performance: PreviousPerformance = {
  sessionId: 9,
  startedAt: 0,
  sets: [{ setNumber: 1, weightKg: 100, reps: 5, rpe: null }],
};

describe('usePreviousPerformances', () => {
  beforeEach(() => {
    mockGetPreviousPerformance.mockReset();
  });

  it('reads each exercise once and shares the result with every reader', async () => {
    mockGetPreviousPerformance.mockResolvedValue(performance);

    const { result, rerender } = await renderHook(
      ({ ids }: { ids: number[] }) => usePreviousPerformances(ids, 7),
      { initialProps: { ids: [1, 2] } }
    );

    await waitFor(() => expect(result.current(1)?.sets[0]?.weightKg).toBe(100));
    expect(result.current(2)?.sets[0]?.weightKg).toBe(100);
    expect(mockGetPreviousPerformance).toHaveBeenCalledWith(1, { excludeSessionId: 7 });

    // Coming back to an exercise reuses the cached read instead of refetching:
    // the arriving page reads the same value the peeked page already showed.
    await rerender({ ids: [2] });
    await rerender({ ids: [1, 2] });
    expect(mockGetPreviousPerformance).toHaveBeenCalledTimes(2);
    expect(result.current(1)).toBe(performance);
  });

  it('reports nothing for an exercise it has not read yet', async () => {
    mockGetPreviousPerformance.mockImplementation(() => new Promise(() => {}));

    const { result } = await renderHook(() => usePreviousPerformances([1], 7));

    expect(result.current(1)).toBeNull();
    expect(result.current(null)).toBeNull();
  });

  it('keeps an exercise without a reference when its read fails', async () => {
    mockGetPreviousPerformance.mockRejectedValue(new Error('database is locked'));

    const { result } = await renderHook(() => usePreviousPerformances([1], 7));

    await waitFor(() => expect(mockGetPreviousPerformance).toHaveBeenCalledTimes(1));
    expect(result.current(1)).toBeNull();
  });
});
