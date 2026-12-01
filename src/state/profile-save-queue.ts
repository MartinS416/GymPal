import type { Profile } from '@/lib/profile';

export type ProfileSaveQueue = {
  /** Seeds the writer with the profile loaded from storage. Call before writes. */
  load: (profile: Profile | null) => Promise<void>;
  /** Writes a complete profile. */
  save: (profile: Profile) => Promise<void>;
  /** Merges a patch into the latest profile and writes it. */
  update: (patch: Partial<Profile>) => Promise<void>;
  /** Removes the stored profile. */
  clear: () => Promise<void>;
};

type ProfileWriterOptions = {
  save: (profile: Profile) => Promise<unknown>;
  clearStored: () => Promise<unknown>;
  /** Applies a profile to the UI and the latest-profile store. */
  apply: (profile: Profile | null) => void;
};

/**
 * Serializes writes to the single local profile.
 *
 * Preferences live on one row, so two writes that each spread the profile can
 * silently undo each other. Queuing them and merging patches into the latest
 * profile keeps both changes, and a failed write never stalls the queue.
 */
function assertLoaded(loaded: boolean): void {
  if (!loaded) {
    throw new Error('The profile has not loaded yet.');
  }
}

export function createProfileWriter({
  save,
  clearStored,
  apply,
}: ProfileWriterOptions): ProfileSaveQueue {
  let current: Profile | null = null;
  let loaded = false;
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = (task: () => Promise<void>): Promise<void> => {
    const result = queue.then(task);
    // A failed save must not stall the writes queued behind it.
    queue = result.catch(() => undefined);
    return result;
  };

  return {
    load: (next) =>
      enqueue(async () => {
        current = next;
        loaded = true;
        apply(next);
      }),
    save: (next) =>
      enqueue(async () => {
        assertLoaded(loaded);
        await save(next);
        current = next;
        apply(next);
      }),
    update: (patch) =>
      enqueue(async () => {
        assertLoaded(loaded);
        if (!current) {
          throw new Error('There is no profile to update.');
        }
        const next = { ...current, ...patch };
        await save(next);
        current = next;
        apply(next);
      }),
    clear: () =>
      enqueue(async () => {
        assertLoaded(loaded);
        await clearStored();
        current = null;
        apply(null);
      }),
  };
}
