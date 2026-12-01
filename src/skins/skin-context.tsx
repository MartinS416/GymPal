import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { restoreProduct } from '@/lib/app-store';
import {
  ALL_SKINS_UNLOCKED,
  DEFAULT_SKIN_ID,
  SKIN_PACK_PRODUCT_ID,
  SKINS,
  skinById,
  type Skin,
  type SkinId,
} from '@/skins/skins';

/**
 * The selected skin, the skin-pack entitlement and the roll collection.
 *
 * All of it lives in the keychain (localStorage in the web preview, where
 * SecureStore is unavailable). Only a real App Store purchase is persisted as
 * the pack entitlement; a simulated development purchase is session-only.
 * Roll unlocks are local because they are earned from local training data.
 *
 * A non-free skin is usable when the pack is owned, when the monthly roll has
 * unlocked it, or in a dedicated test build that compiles every skin as owned
 * (`EXPO_PUBLIC_UNLOCK_ALL_SKINS=1`). The default skin is always free. The
 * selected skin can be temporarily locked after an update; it falls back to
 * the default until it is owned again.
 */

const STORAGE_KEY = 'gympal.skins.v1';

type SkinState = {
  /**
   * The all-skins entitlement. Only a StoreKit purchase is trusted; older
   * builds also wrote simulated purchases to `unlocked`, which is ignored.
   */
  entitlement: 'app-store' | null;
  id: SkinId;
  /** Non-free skins won from the monthly case. */
  rolled: SkinId[];
  /**
   * The month (`YYYY-MM`) whose ten-day goal earned a roll that has not been
   * spent yet. A credit survives the end of the month, so an earned case is
   * never quietly lost.
   */
  rollCreditMonth: string | null;
  /** The last calendar month (`YYYY-MM`) whose credit was claimed. */
  lastRollMonth: string | null;
};

const INITIAL_STATE: SkinState = {
  entitlement: null,
  id: DEFAULT_SKIN_ID,
  rolled: [],
  rollCreditMonth: null,
  lastRollMonth: null,
};

type SkinContextValue = {
  skin: Skin;
  skinId: SkinId;
  /** True when every palette is owned, so the pack offer is unnecessary. */
  allSkinsUnlocked: boolean;
  /** The month whose ten-day goal is waiting to be opened, if any. */
  rollCreditMonth: string | null;
  /** The last calendar month whose roll was claimed. */
  lastRollMonth: string | null;
  /** False until the saved keychain state has been read at least once. */
  hydrated: boolean;
  /** Selects a skin. Returns `false` when the skin is still locked. */
  selectSkin: (id: SkinId) => boolean;
  /** Grants the skin pack, optionally selecting a skin at the same time. */
  unlockSkins: (id?: SkinId) => void;
  /**
   * Grants every skin until the app restarts.
   *
   * A simulated development purchase uses this instead of the persisted
   * entitlement, so it can never survive into a release install.
   */
  unlockSkinsForSession: () => void;
  /** Whether a skin is free, pack-owned or already rolled. */
  isSkinUnlocked: (skin: Skin) => boolean;
  /**
   * Records that the ten-day goal was completed for a month.
   *
   * Only one credit can wait at a time, and a month that already spent its
   * roll cannot earn another. The credit is persisted, so it survives a
   * restart and the end of the month.
   */
  earnRoll: (month: string) => boolean;
  /**
   * Spends the waiting roll on a skin and equips it.
   *
   * Returns `false` when no credit is waiting or the skin is already owned.
   * The claim is the only place that clears the credit and records the month.
   */
  claimRoll: (id: SkinId) => boolean;
  /** Removes the saved entitlement, collection and selection from this device. */
  resetSkins: () => void;
};

const DEFAULT_CONTEXT: SkinContextValue = {
  skin: skinById(DEFAULT_SKIN_ID),
  skinId: DEFAULT_SKIN_ID,
  allSkinsUnlocked: ALL_SKINS_UNLOCKED,
  rollCreditMonth: null,
  lastRollMonth: null,
  hydrated: false,
  selectSkin: () => false,
  unlockSkins: () => {},
  unlockSkinsForSession: () => {},
  isSkinUnlocked: (skin) => ALL_SKINS_UNLOCKED || skin.free,
  earnRoll: () => false,
  claimRoll: () => false,
  resetSkins: () => {},
};

const SkinContext = createContext<SkinContextValue>(DEFAULT_CONTEXT);

/** The slice of `localStorage` used on the web. */
type WebStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function webStorage(): WebStorage | null {
  if (Platform.OS !== 'web') {
    return null;
  }
  return (globalThis as { localStorage?: WebStorage }).localStorage ?? null;
}

async function readSaved(): Promise<string | null> {
  const storage = webStorage();
  if (storage) {
    try {
      return storage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(STORAGE_KEY);
  } catch {
    return null;
  }
}

function isSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && SKINS.some((skin) => skin.id === value);
}

function isValidMonthKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function parseSaved(saved: string | null): SkinState | null {
  if (!saved) {
    return null;
  }
  try {
    const parsed = JSON.parse(saved) as Partial<SkinState> & {
      rolled?: unknown;
      /** The old, untrusted simulated-purchase flag. */
      unlocked?: unknown;
    };
    const id = isSkinId(parsed.id) ? parsed.id : DEFAULT_SKIN_ID;
    const rolled = Array.isArray(parsed.rolled)
      ? parsed.rolled.filter(isSkinId).filter((skinId) => !skinById(skinId).free)
      : [];

    return {
      // A simulated development purchase used to be persisted as
      // `unlocked: true`. It is deliberately not trusted: only StoreKit can
      // grant the entitlement, and its restore path re-grants a real purchase.
      entitlement: parsed.entitlement === 'app-store' ? 'app-store' : null,
      id,
      rolled: [...new Set(rolled)],
      rollCreditMonth: isValidMonthKey(parsed.rollCreditMonth)
        ? parsed.rollCreditMonth
        : null,
      lastRollMonth: isValidMonthKey(parsed.lastRollMonth) ? parsed.lastRollMonth : null,
    };
  } catch {
    return null;
  }
}

function writeSaved(value: string): void {
  const storage = webStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, value);
    } catch {
      // Private browsing can refuse writes; the choice still applies this run.
    }
    return;
  }
  void SecureStore.setItemAsync(STORAGE_KEY, value).catch(() => {});
}

function clearSaved(): void {
  const storage = webStorage();
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // A refused removal leaves the previous choice; nothing else to do.
    }
    return;
  }
  void SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => {});
}

function ownsSkin(
  state: SkinState,
  skin: Skin,
  sessionUnlock = false
): boolean {
  return (
    ALL_SKINS_UNLOCKED ||
    sessionUnlock ||
    skin.free ||
    state.entitlement === 'app-store' ||
    state.rolled.includes(skin.id)
  );
}

export function SkinProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SkinState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
  // A simulated purchase grants the pack in memory only. Keeping it out of the
  // persisted state means a later release install can never inherit it.
  const [sessionUnlock, setSessionUnlock] = useState(false);
  const sessionUnlockRef = useRef(false);
  // Two actions can be dispatched before React commits the first one (for
  // example, finishing a case and then tapping the card again). The ref gives
  // every action the latest committed value immediately, instead of a stale
  // render closure that could grant a second roll or ignore a just-earned one.
  const stateRef = useRef<SkinState>(INITIAL_STATE);

  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await readSaved();
      if (!active) return;
      const restored = parseSaved(saved);
      if (restored) {
        stateRef.current = restored;
        setState(restored);
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback((next: SkinState) => {
    stateRef.current = next;
    setState(next);
    writeSaved(JSON.stringify(next));
  }, []);

  const selectSkin = useCallback(
    (id: SkinId) => {
      const current = stateRef.current;
      if (!ownsSkin(current, skinById(id), sessionUnlockRef.current)) {
        return false;
      }
      persist({ ...current, id });
      return true;
    },
    [persist]
  );

  const unlockSkins = useCallback(
    (id?: SkinId) => {
      const current = stateRef.current;
      persist({ ...current, entitlement: 'app-store', id: id ?? current.id });
    },
    [persist]
  );

  const unlockSkinsForSession = useCallback(() => {
    sessionUnlockRef.current = true;
    setSessionUnlock(true);
  }, []);

  // A reinstall or a new device has no saved entitlement, but StoreKit still
  // remembers a previous purchase. Restore it once the saved state is known,
  // so the user does not have to open Settings to unlock the skins. Development
  // builds keep the simulated flow in SkinStore instead.
  useEffect(() => {
    if (
      !hydrated ||
      __DEV__ ||
      ALL_SKINS_UNLOCKED ||
      Platform.OS !== 'ios' ||
      state.entitlement !== null
    ) {
      return;
    }
    let active = true;
    void restoreProduct(SKIN_PACK_PRODUCT_ID).then((owned) => {
      if (active && owned) {
        unlockSkins();
      }
    });
    return () => {
      active = false;
    };
  }, [hydrated, state.entitlement, unlockSkins]);

  const resetSkins = useCallback(() => {
    stateRef.current = INITIAL_STATE;
    setState(INITIAL_STATE);
    sessionUnlockRef.current = false;
    setSessionUnlock(false);
    clearSaved();
  }, []);

  const isSkinUnlocked = useCallback(
    (skin: Skin) => ownsSkin(state, skin, sessionUnlock),
    [state, sessionUnlock]
  );

  const earnRoll = useCallback(
    (month: string) => {
      const current = stateRef.current;
      if (
        !isValidMonthKey(month) ||
        current.rollCreditMonth !== null ||
        current.lastRollMonth === month
      ) {
        return false;
      }
      persist({ ...current, rollCreditMonth: month });
      return true;
    },
    [persist]
  );

  const claimRoll = useCallback(
    (id: SkinId) => {
      const current = stateRef.current;
      const creditMonth = current.rollCreditMonth;
      if (!creditMonth) {
        return false;
      }
      const skin = skinById(id);
      if (ownsSkin(current, skin, sessionUnlockRef.current)) {
        return false;
      }
      persist({
        ...current,
        id,
        rolled: [...current.rolled, id],
        rollCreditMonth: null,
        lastRollMonth: creditMonth,
      });
      return true;
    },
    [persist]
  );

  const value = useMemo<SkinContextValue>(() => {
    const selected = skinById(state.id);
    const skinId = ownsSkin(state, selected, sessionUnlock)
      ? state.id
      : DEFAULT_SKIN_ID;
    return {
      skin: skinById(skinId),
      skinId,
      allSkinsUnlocked: SKINS.every((candidate) =>
        ownsSkin(state, candidate, sessionUnlock)
      ),
      rollCreditMonth: state.rollCreditMonth,
      lastRollMonth: state.lastRollMonth,
      hydrated,
      selectSkin,
      unlockSkins,
      unlockSkinsForSession,
      isSkinUnlocked,
      earnRoll,
      claimRoll,
      resetSkins,
    };
  }, [
    state,
    sessionUnlock,
    hydrated,
    selectSkin,
    unlockSkins,
    unlockSkinsForSession,
    isSkinUnlocked,
    earnRoll,
    claimRoll,
    resetSkins,
  ]);

  return <SkinContext.Provider value={value}>{children}</SkinContext.Provider>;
}

export function useSkin(): SkinContextValue {
  return useContext(SkinContext);
}
