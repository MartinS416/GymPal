import { describe, expect, it } from '@jest/globals';

import type { Profile } from '@/lib/profile';
import { createProfileWriter } from '@/state/profile-save-queue';

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    name: 'Alex Carter',
    heightCm: 180,
    weightKg: 80,
    system: 'metric',
    injuries: ['shoulders'],
    injuryWarnings: true,
    ...overrides,
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('profile save queue', () => {
  it('merges a second patch into the first queued save', async () => {
    let latest: Profile | null = profile();
    const saves: Profile[] = [];
    const firstSaveGate = deferred();
    let first = true;

    const writer = createProfileWriter({
      save: async (next) => {
        saves.push(next);
        if (first) {
          first = false;
          await firstSaveGate.promise;
        }
        latest = next;
      },
      clearStored: async () => {
        latest = null;
      },
      apply: (next) => {
        latest = next;
      },
    });
    writer.load(profile());

    // The unit change is still being written when the toggle is pressed.
    const changeUnits = writer.update({ system: 'imperial' });
    const changeMessages = writer.update({ injuryWarnings: false });
    firstSaveGate.resolve();
    await Promise.all([changeUnits, changeMessages]);

    expect(saves).toHaveLength(2);
    expect(saves[0]).toMatchObject({ system: 'imperial', injuryWarnings: true });
    // The second write must build on the first, not restore metric units.
    expect(saves[1]).toMatchObject({ system: 'imperial', injuryWarnings: false });
    expect(latest).toMatchObject({ system: 'imperial', injuryWarnings: false });
  });

  it('keeps saving after a failed write', async () => {
    let latest: Profile | null = profile();
    const saves: Profile[] = [];

    const writer = createProfileWriter({
      save: async (next) => {
        if (!next.injuryWarnings) {
          throw new Error('The disk is full.');
        }
        saves.push(next);
        latest = next;
      },
      clearStored: async () => {
        latest = null;
      },
      apply: (next) => {
        latest = next;
      },
    });
    writer.load(profile());

    const failed = writer.update({ injuryWarnings: false });
    const after = writer.update({ system: 'imperial' });

    await expect(failed).rejects.toThrow('The disk is full.');
    await expect(after).resolves.toBeUndefined();
    expect(saves).toEqual([profile({ system: 'imperial' })]);
    expect(latest).toMatchObject({ system: 'imperial', injuryWarnings: true });
  });

  it('refuses an update before the profile has loaded', async () => {
    let saves = 0;

    const writer = createProfileWriter({
      save: async () => {
        saves += 1;
      },
      clearStored: async () => {},
      apply: () => {},
    });

    await expect(writer.update({ injuryWarnings: false })).rejects.toThrow(
      'has not loaded'
    );
    await expect(writer.save(profile())).rejects.toThrow('has not loaded');
    await expect(writer.clear()).rejects.toThrow('has not loaded');
    expect(saves).toBe(0);
  });
});
