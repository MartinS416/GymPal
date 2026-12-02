import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads data from the database.
 *
 * The loader is expected to be memoised by the caller (with `useCallback`), so
 * this hook only reloads when the data it depends on actually changes.
 *
 * A failed read is reported through `error` instead of looking like an empty
 * result — a list that shows "nothing here" because the query failed is lying
 * to the user. `reload` retries, and is also what focus handlers call.
 */
export type AsyncDataResult<T> = {
  /** The last value the loader returned, or null before the first success. */
  data: T | null;
  loading: boolean;
  /** The last failure, or null. Cleared as soon as a retry starts. */
  error: Error | null;
  /**
   * Loads again. Safe to call from retry buttons and focus handlers.
   *
   * Resolves once the reload has settled, with whether it succeeded. A caller
   * that has to wait for the new data — a committed swipe, for instance — can
   * `await` it instead of racing the render, and step back if the read failed.
   */
  reload: () => Promise<boolean>;
};

export function useAsyncData<T>(loader: () => Promise<T>): AsyncDataResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  /** True once a load has settled successfully, even when it returned null. */
  const settled = useRef(false);
  /** True when the last attempt failed, so the next one shows its progress. */
  const failed = useRef(false);
  /** Callers waiting on `reload`, resolved as soon as a load settles. */
  const waiters = useRef<((ok: boolean) => void)[]>([]);

  const settleReload = useCallback((ok: boolean) => {
    const pending = waiters.current;
    waiters.current = [];
    for (const resolve of pending) {
      resolve(ok);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    loader().then(
      (result) => {
        if (cancelled) {
          return;
        }
        settled.current = true;
        failed.current = false;
        setData(result);
        setError(null);
        setLoading(false);
        settleReload(true);
      },
      (caught: unknown) => {
        if (cancelled) {
          return;
        }
        failed.current = true;
        setError(toAsyncDataError(caught));
        setLoading(false);
        settleReload(false);
      }
    );

    return () => {
      // A superseded load hands its waiters to the newer attempt, which
      // settles them; only an unmount has to release them itself.
      cancelled = true;
    };
  }, [loader, attempt, settleReload]);

  useEffect(() => () => settleReload(false), [settleReload]);

  const reload = useCallback(() => {
    // A retry after a failure, or the first load, has nothing usable on screen
    // and reports progress. A refresh of data that is already visible stays
    // quiet, so returning to a screen does not flash skeletons over content.
    if (!settled.current || failed.current) {
      setLoading(true);
    }
    setError(null);
    setAttempt((value) => value + 1);
    return new Promise<boolean>((resolve) => {
      waiters.current.push(resolve);
    });
  }, []);

  return { data, loading, error, reload };
}

/** Keeps the rejection as an Error, so callers can log or match on it. */
function toAsyncDataError(caught: unknown): Error {
  if (caught instanceof Error) {
    return caught;
  }
  if (typeof caught === 'string' && caught.trim() !== '') {
    return new Error(caught);
  }
  return new Error('The data could not be loaded.');
}
