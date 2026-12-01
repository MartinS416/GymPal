import { useCallback, useEffect, useState } from 'react';

import type { GymPalDatabase } from '@/db/database';
import { addMonths, monthKey, startOfMonth } from '@/lib/calendar';

type MonthlyTrainingSnapshot = {
  /** The month this snapshot belongs to. */
  month: string;
  current: number[];
  previous: number[];
};

export type MonthlyTraining = {
  month: string;
  monthStart: number;
  nextMonthStart: number;
  previousMonth: string;
  currentDays: number[] | null;
  previousDays: number[] | null;
  loading: boolean;
  failed: boolean;
  reload: () => void;
};

/**
 * The completed training days for this month and the month before it.
 *
 * The snapshot is tagged with its month. When the calendar rolls over, the old
 * snapshot is ignored immediately even though its values still exist in state,
 * so yesterday's 10/10 can never enable a new month's case. The previous month
 * is loaded too, so a roll earned just before the boundary can still be
 * collected.
 */
export function useMonthlyTraining(
  database: GymPalDatabase,
  now: number
): MonthlyTraining {
  const monthStart = startOfMonth(now);
  const previousMonthStart = addMonths(monthStart, -1);
  const nextMonthStart = addMonths(monthStart, 1);
  const month = monthKey(now);
  const previousMonth = monthKey(previousMonthStart);

  const [snapshot, setSnapshot] = useState<MonthlyTrainingSnapshot | null>(null);
  const [failedMonth, setFailedMonth] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    setReloadToken((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const [current, previous] = await Promise.all([
          database.getCompletedTrainingDaysBetween(monthStart, nextMonthStart),
          database.getCompletedTrainingDaysBetween(previousMonthStart, monthStart),
        ]);
        if (active) {
          setSnapshot({ month, current, previous });
          setFailedMonth(null);
        }
      } catch {
        if (active) {
          setFailedMonth(month);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [
    database,
    month,
    monthStart,
    nextMonthStart,
    previousMonthStart,
    reloadToken,
  ]);

  const currentSnapshot = snapshot?.month === month ? snapshot : null;

  return {
    month,
    monthStart,
    nextMonthStart,
    previousMonth,
    currentDays: currentSnapshot?.current ?? null,
    previousDays: currentSnapshot?.previous ?? null,
    // Until the snapshot belongs to this month, the card is still checking,
    // even when the hook's previous request has already completed.
    loading: currentSnapshot === null && failedMonth !== month,
    failed: failedMonth === month,
    reload,
  };
}
