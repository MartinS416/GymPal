import { useCallback, useEffect, useRef, useState } from 'react';

import { useDatabase } from '@/db/database-provider';
import type { PreviousPerformance } from '@/db/repositories/sessions';

/**
 * The last performance of each exercise, looked up once and kept.
 *
 * The workout screen draws the arriving phase before the timeline moves, and
 * the page that arrives has to keep the numbers the dragged-in page already
 * showed. Both read from this cache, so an exercise boundary can never display
 * the previous exercise's figures — or empty fields — for a beat before they
 * are corrected.
 *
 * Entries are keyed by session as well as exercise: "last time" excludes the
 * workout being done, so it only means anything for one session at a time.
 */
export function usePreviousPerformances(
  exerciseIds: (number | null | undefined)[],
  excludeSessionId: number
): (exerciseId: number | null | undefined) => PreviousPerformance | null {
  const database = useDatabase();
  const [performances, setPerformances] = useState<Record<string, PreviousPerformance | null>>({});
  const requested = useRef(new Set<string>());

  // A stable key for the exercises that matter, so the lookup runs on the set
  // of ids rather than on every render's fresh array.
  const key = [...new Set(exerciseIds.filter((id): id is number => typeof id === 'number'))]
    .sort((a, b) => a - b)
    .join(',');

  useEffect(() => {
    if (key === '') {
      return;
    }
    const cacheKey = (exerciseId: number) => `${excludeSessionId}:${exerciseId}`;
    const missing = key
      .split(',')
      .map(Number)
      .filter((exerciseId) => !requested.current.has(cacheKey(exerciseId)));
    if (missing.length === 0) {
      return;
    }
    for (const exerciseId of missing) {
      requested.current.add(cacheKey(exerciseId));
    }

    void (async () => {
      const loaded: [number, PreviousPerformance | null][] = [];
      await Promise.all(
        missing.map(async (exerciseId) => {
          try {
            loaded.push([
              exerciseId,
              await database.getPreviousPerformance(exerciseId, { excludeSessionId }),
            ]);
          } catch {
            // A failed lookup leaves the exercise without its reference instead
            // of borrowing another exercise's numbers. Forget the request so a
            // later change of exercise can try again.
            requested.current.delete(cacheKey(exerciseId));
          }
        })
      );
      if (loaded.length === 0) {
        return;
      }
      setPerformances((current) => {
        const next = { ...current };
        for (const [exerciseId, performance] of loaded) {
          next[cacheKey(exerciseId)] = performance;
        }
        return next;
      });
    })();
  }, [database, excludeSessionId, key]);

  return useCallback(
    (exerciseId: number | null | undefined) =>
      exerciseId === null || exerciseId === undefined
        ? null
        : performances[`${excludeSessionId}:${exerciseId}`] ?? null,
    [excludeSessionId, performances]
  );
}
