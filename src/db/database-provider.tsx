import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { DatabaseErrorScreen } from '@/components/database-error-screen';
import { LoadingScreen } from '@/components/loading-screen';
import {
  DatabaseError,
  deleteLocalData,
  GymPalDatabase,
  isDatabaseError,
  openEncryptedDatabase,
  type OpenDatabaseResult,
} from '@/db';

export type DatabaseStatus = 'loading' | 'ready' | 'error';

export type DatabaseContextValue = {
  status: DatabaseStatus;
  /** The open database, or `null` while loading or after a failure. */
  database: GymPalDatabase | null;
  error: DatabaseError | null;
  /** Closes and reopens the database. */
  retry: () => void;
  /**
   * Deletes the database file and the encryption key, then starts again with
   * an empty database.
   */
  deleteAllData: () => Promise<void>;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

/**
 * Owns the lifecycle of the encrypted database.
 *
 * The app never renders until the database has been opened, unlocked and
 * migrated. If that fails, the user is told what happened and offered a way
 * out — the app never quietly starts again with an empty database.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DatabaseStatus>('loading');
  const [database, setDatabase] = useState<GymPalDatabase | null>(null);
  const [error, setError] = useState<DatabaseError | null>(null);

  const databaseRef = useRef<GymPalDatabase | null>(null);
  const pathRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  /** The in-flight deletion. Second callers share it instead of racing. */
  const deletionRef = useRef<Promise<void> | null>(null);

  const handleOpened = useCallback((result: OpenDatabaseResult) => {
    if (!mountedRef.current) {
      void result.db.closeAsync();
      return;
    }
    const gympal = new GymPalDatabase(result.db);
    databaseRef.current = gympal;
    pathRef.current = result.db.databasePath;
    setDatabase(gympal);
    setStatus('ready');
  }, []);

  const handleFailure = useCallback((caught: unknown) => {
    if (!mountedRef.current) {
      return;
    }
    setDatabase(null);
    setError(
      isDatabaseError(caught)
        ? caught
        : new DatabaseError(
            'OPEN_FAILED',
            'Could not open the database',
            'GymPal could not open its local database on this device.'
          )
    );
    setStatus('error');
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    openEncryptedDatabase().then(handleOpened, handleFailure);

    return () => {
      mountedRef.current = false;
      const current = databaseRef.current;
      databaseRef.current = null;
      if (current) {
        void current.close();
      }
    };
  }, [handleOpened, handleFailure]);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    openEncryptedDatabase().then(handleOpened, handleFailure);
  }, [handleOpened, handleFailure]);

  const deleteAllData = useCallback(async (): Promise<void> => {
    // One deletion at a time. A retry tap during a slow close or reopen must
    // not start a second close/delete against the same storage.
    if (deletionRef.current) {
      return deletionRef.current;
    }

    const operation = (async () => {
      // The loading screen replaces the app before the live connection closes,
      // so no screen can issue a query against a closed database.
      setStatus('loading');
      setError(null);

      const current = databaseRef.current;
      databaseRef.current = null;
      if (current) {
        try {
          await current.close();
        } catch (error) {
          // The connection is still the live one if it could not close.
          databaseRef.current = current;
          handleFailure(error);
          throw error;
        }
      }

      try {
        await deleteLocalData(pathRef.current ?? undefined);
      } catch (error) {
        // A partial delete must be visible. Do not reopen into the normal app
        // and let the caller's catch land on an unmounted screen: the user
        // would keep using a database that may be half-deleted. The error
        // screen offers retry and deletion again.
        handleFailure(
          new DatabaseError(
            'OPEN_FAILED',
            'Could not delete all data',
            'GymPal could not remove all local data. Your database may be partially deleted. Try again.'
          )
        );
        throw error;
      }
      pathRef.current = null;

      try {
        const reopened = await openEncryptedDatabase();
        handleOpened(reopened);
      } catch (error) {
        handleFailure(error);
        throw error;
      }
    })();

    deletionRef.current = operation;
    try {
      await operation;
    } finally {
      deletionRef.current = null;
    }
  }, [handleOpened, handleFailure]);

  const value = useMemo<DatabaseContextValue>(
    () => ({ status, database, error, retry, deleteAllData }),
    [status, database, error, retry, deleteAllData]
  );

  if (status === 'loading') {
    return <LoadingScreen label="Opening your local database" />;
  }

  if (status === 'error') {
    return (
      <DatabaseErrorScreen
        error={error}
        onRetry={retry}
        onDeleteAllData={deleteAllData}
      />
    );
  }

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

/** The open database. Only safe to call inside the provider. */
export function useDatabase(): GymPalDatabase {
  const context = useContext(DatabaseContext);
  if (!context?.database) {
    throw new Error('useDatabase must be used inside a <DatabaseProvider>.');
  }
  return context.database;
}

/** The full database state, including errors and recovery actions. */
export function useDatabaseState(): DatabaseContextValue {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabaseState must be used inside a <DatabaseProvider>.');
  }
  return context;
}
