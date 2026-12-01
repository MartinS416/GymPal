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
  /** Loads again. Safe to call from retry buttons and focus handlers. */
  reload: () => void;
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
      },
      (caught: unknown) => {
        if (cancelled) {
          return;
        }
        failed.current = true;
        setError(toAsyncDataError(caught));
        setLoading(false);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [loader, attempt]);

  const reload = useCallback(() => {
    // A retry after a failure, or the first load, has nothing usable on screen
    // and reports progress. A refresh of data that is already visible stays
    // quiet, so returning to a screen does not flash skeletons over content.
    if (!settled.current || failed.current) {
      setLoading(true);
    }
    setError(null);
    setAttempt((value) => value + 1);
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
