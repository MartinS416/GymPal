import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { useDatabase } from '@/db/database-provider';
import type { Profile } from '@/lib/profile';
import { createProfileWriter } from '@/state/profile-save-queue';

export type ProfileStatus = 'loading' | 'ready';

export type ProfileContextValue = {
  status: ProfileStatus;
  /** `null` until onboarding has been completed. */
  profile: Profile | null;
  /** Writes the profile to the encrypted database and updates the state. */
  saveProfile: (profile: Profile) => Promise<void>;
  /**
   * Merges a patch into the latest profile and writes it.
   *
   * Saves run one at a time, so changing two preferences in quick succession
   * cannot make the second write undo the first.
   */
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  /** Removes the stored profile, returning the app to onboarding. */
  clearProfile: () => Promise<void>;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

/**
 * The user's profile.
 *
 * Stage 2 keeps the profile in the encrypted local database, so it survives
 * restarts. The context is a thin cache in front of the data access layer —
 * the database stays the source of truth.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const database = useDatabase();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<ProfileStatus>('loading');

  const applyProfile = useCallback((next: Profile | null) => {
    setProfile(next);
  }, []);

  const writer = useMemo(
    () =>
      createProfileWriter({
        save: (next) => database.saveProfile(next),
        clearStored: () => database.clearProfile(),
        apply: applyProfile,
      }),
    [applyProfile, database]
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const stored = await database.getProfile();
      if (cancelled) {
        return;
      }
      await writer.load(stored);
      if (!cancelled) {
        setStatus('ready');
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [database, writer]);

  const { save: saveProfile, update: updateProfile, clear: clearProfile } = writer;

  const value = useMemo<ProfileContextValue>(
    () => ({ status, profile, saveProfile, updateProfile, clearProfile }),
    [status, profile, saveProfile, updateProfile, clearProfile]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used within a <ProfileProvider>.');
  }
  return context;
}
