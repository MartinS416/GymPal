import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { DatabaseErrorScreen } from '@/components/database-error-screen';
import { DatabaseError } from '@/db/errors';
import { useDatabase, useDatabaseState } from '@/db/database-provider';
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
  const { deleteAllData } = useDatabaseState();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<ProfileStatus>('loading');
  const [loadedDatabase, setLoadedDatabase] = useState(database);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // A deleted database is replaced with a fresh instance. Clear the old
  // profile in the same render so onboarding cannot briefly see it and bounce
  // the user back to the home tab while the new database opens.
  if (loadedDatabase !== database) {
    setLoadedDatabase(database);
    setProfile(null);
    setStatus('loading');
    setLoadError(false);
  }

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
      try {
        const stored = await database.getProfile();
        if (cancelled) {
          return;
        }
        await writer.load(stored);
        if (!cancelled) {
          setStatus('ready');
        }
      } catch {
        // A failed profile read must not leave the whole app on a spinner.
        // The database error screen offers a retry and the existing recovery
        // actions instead.
        if (!cancelled) {
          setLoadError(true);
          setStatus('ready');
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [database, writer, loadAttempt]);

  const { save: saveProfile, update: updateProfile, clear: clearProfile } = writer;

  const value = useMemo<ProfileContextValue>(
    () => ({ status, profile, saveProfile, updateProfile, clearProfile }),
    [status, profile, saveProfile, updateProfile, clearProfile]
  );

  if (loadError) {
    return (
      <DatabaseErrorScreen
        error={
          new DatabaseError(
            'OPEN_FAILED',
            'Could not load your profile',
            'GymPal could not read your saved profile. Your database is still on this device.'
          )
        }
        onRetry={() => {
          setLoadError(false);
          setStatus('loading');
          setLoadAttempt((attempt) => attempt + 1);
        }}
        onDeleteAllData={deleteAllData}
      />
    );
  }

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used within a <ProfileProvider>.');
  }
  return context;
}
