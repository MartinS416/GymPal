import { useEffect, useState } from 'react';

import { loadStorefront, type Storefront } from '@/lib/app-store';

/**
 * Loads the storefront once for a fixed set of products.
 *
 * Product ids are serialized into the effect key so callers can pass a literal
 * array without reconnecting on every render. A failed lookup resolves to the
 * simulated store in development, and to an unavailable store in release, so
 * screens never wait on a silent StoreKit or offer a fake purchase.
 */
export function useStorefront(productIds: readonly string[]): Storefront | null {
  const key = productIds.join(',');
  const [store, setStore] = useState<Storefront | null>(null);

  useEffect(() => {
    let active = true;
    void loadStorefront(key.split(','))
      .then((next) => {
        if (active) setStore(next);
      })
      .catch(() => {
        if (active) {
          setStore({ mode: __DEV__ ? 'test' : 'unavailable', prices: {} });
        }
      });
    return () => {
      active = false;
    };
  }, [key]);

  return store;
}
