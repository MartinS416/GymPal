import { act, renderHook, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';

import { useAsyncData } from '@/hooks/use-async-data';

/**
 * The hook reloads whenever the loader function changes identity, so every
 * loader below is defined once instead of being written inline in the hook
 * callback — exactly as the screens do with `useCallback`.
 */
const loadRows = async () => ['a', 'b'];
const rejectWithString = () => Promise.reject('nope');

describe('useAsyncData', () => {
  it('returns the loaded value', async () => {
    const { result } = await renderHook(() => useAsyncData(loadRows));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data).toEqual(['a', 'b']);
    expect(result.current.error).toBeNull();
  });

  it('reports a failed read instead of an empty result, and retries', async () => {
    let resolveRetry: (value: string[]) => void = () => {};
    const retry = new Promise<string[]>((resolve) => {
      resolveRetry = resolve;
    });
    const loader = jest
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error('database is locked'))
      .mockReturnValueOnce(retry);

    const { result } = await renderHook(() => useAsyncData(loader));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('database is locked');

    await act(async () => {
      result.current.reload();
    });

    // Nothing usable is on screen, so the retry reports progress again.
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      resolveRetry(['recovered']);
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data).toEqual(['recovered']);
  });

  it('keeps the last good data when a refresh fails', async () => {
    const loader = jest
      .fn<() => Promise<string[]>>()
      .mockResolvedValueOnce(['kept'])
      .mockRejectedValueOnce(new Error('gone'));

    const { result } = await renderHook(() => useAsyncData(loader));
    await waitFor(() => expect(result.current.data).toEqual(['kept']));

    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());

    // Data that is already visible stays; the failure is still reported.
    expect(result.current.data).toEqual(['kept']);
    expect(result.current.loading).toBe(false);
  });

  it('resolves reload only once the new value has landed', async () => {
    let resolveSecond: (value: string[]) => void = () => {};
    const second = new Promise<string[]>((resolve) => {
      resolveSecond = resolve;
    });
    const loader = jest
      .fn<() => Promise<string[]>>()
      .mockResolvedValueOnce(['first'])
      .mockReturnValueOnce(second);

    const { result } = await renderHook(() => useAsyncData(loader));
    await waitFor(() => expect(result.current.data).toEqual(['first']));

    let settled = false;
    let reloadedOk: boolean | null = null;
    let reloading: Promise<void> = Promise.resolve();
    await act(async () => {
      reloading = result.current.reload().then((ok) => {
        reloadedOk = ok;
        settled = true;
      });
    });

    // The caller that awaits the reload is still waiting on the read.
    expect(settled).toBe(false);

    await act(async () => {
      resolveSecond(['second']);
    });
    await reloading;

    expect(settled).toBe(true);
    expect(reloadedOk).toBe(true);
    expect(result.current.data).toEqual(['second']);
  });

  it('wraps a non-Error rejection', async () => {
    const { result } = await renderHook(() => useAsyncData(rejectWithString));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('nope');
  });

  it('ignores a result that arrives after the loader changes', async () => {
    let resolveStale: (value: string[]) => void = () => {};
    const stale = new Promise<string[]>((resolve) => {
      resolveStale = resolve;
    });
    const loadStale = () => stale;
    const loadFresh = () => Promise.resolve(['fresh']);

    const { result, rerender } = await renderHook(
      ({ version }: { version: number }) =>
        useAsyncData(version === 1 ? loadStale : loadFresh),
      { initialProps: { version: 1 } }
    );

    await rerender({ version: 2 });
    await waitFor(() => expect(result.current.data).toEqual(['fresh']));

    await act(async () => {
      resolveStale(['stale']);
    });

    expect(result.current.data).toEqual(['fresh']);
  });
});
