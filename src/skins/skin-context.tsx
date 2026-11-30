import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import {
  DEFAULT_SKIN_ID,
  SKINS,
  SKINS_REQUIRE_PURCHASE,
  skinById,
  type Skin,
  type SkinId,
} from '@/skins/skins';

/**
 * The selected skin and the skin-pack entitlement.
 *
 * Both live in the keychain (localStorage in the web preview, where SecureStore
 * is unavailable): the choice is a preference, and the unlock is an entitlement
 * that survives a reinstall and is also restored from the App Store.
 *
 * While `SKINS_REQUIRE_PURCHASE` is false every skin is available; the stored
 * entitlement is simply ignored, and the chosen skin is kept either way.
 */

const STORAGE_KEY = 'gympal.skins.v1';

type SkinState = {
  unlocked: boolean;
  id: SkinId;
};

const INITIAL_STATE: SkinState = { unlocked: false, id: DEFAULT_SKIN_ID };

type SkinContextValue = {
  skin: Skin;
  skinId: SkinId;
  unlocked: boolean;
  /** Selects a skin. Returns `false` when the skin is still locked. */
  selectSkin: (id: SkinId) => boolean;
  /** Grants the skin pack, optionally selecting a skin at the same time. */
  unlockSkins: (id?: SkinId) => void;
};

const DEFAULT_CONTEXT: SkinContextValue = {
  skin: skinById(DEFAULT_SKIN_ID),
  skinId: DEFAULT_SKIN_ID,
  unlocked: false,
  selectSkin: () => false,
  unlockSkins: () => {},
};

const SkinContext = createContext<SkinContextValue>(DEFAULT_CONTEXT);

/** The slice of `localStorage` used on the web. */
type WebStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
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

function parseSaved(saved: string | null): SkinState | null {
  if (!saved) {
    return null;
  }
  try {
    const parsed = JSON.parse(saved) as Partial<SkinState>;
    const id =
      typeof parsed.id === 'string' && SKINS.some((skin) => skin.id === parsed.id)
        ? (parsed.id as SkinId)
        : DEFAULT_SKIN_ID;
    return { unlocked: parsed.unlocked === true, id };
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

export function SkinProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SkinState>(INITIAL_STATE);

  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await readSaved();
      if (!active) return;
      const restored = parseSaved(saved);
      // Keep the choice even when it was made while the skins were free. The
      // context only exposes it once the pack is unlocked.
      if (restored) {
        setState(restored);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback((next: SkinState) => {
    setState(next);
    writeSaved(JSON.stringify(next));
  }, []);

  const selectSkin = useCallback(
    (id: SkinId) => {
      const unlocked = !SKINS_REQUIRE_PURCHASE || state.unlocked;
      if (!unlocked && !skinById(id).free) {
        return false;
      }
      persist({ ...state, id });
      return true;
    },
    [persist, state]
  );

  const unlockSkins = useCallback(
    (id?: SkinId) => {
      persist({ unlocked: true, id: id ?? state.id });
    },
    [persist, state.id]
  );

  const value = useMemo<SkinContextValue>(() => {
    const unlocked = !SKINS_REQUIRE_PURCHASE || state.unlocked;
    const skinId = unlocked ? state.id : DEFAULT_SKIN_ID;
    return {
      skin: skinById(skinId),
      skinId,
      unlocked,
      selectSkin,
      unlockSkins,
    };
  }, [state, selectSkin, unlockSkins]);

  return <SkinContext.Provider value={value}>{children}</SkinContext.Provider>;
}

export function useSkin(): SkinContextValue {
  return useContext(SkinContext);
}
