import { Platform } from 'react-native';

/**
 * The App Store bridge.
 *
 * Purchases are deliberately small: a price lookup and a single purchase or
 * restore call. StoreKit owns the sheet and the receipt.
 *
 * A build without the native module — the web preview, Expo Go, Android, or an
 * iOS build made before `expo-iap` was added — resolves to `test` mode, where
 * purchases are simulated so the flows can still be walked through.
 */

export type StoreMode = 'app-store' | 'test';

export type Storefront = {
  mode: StoreMode;
  /** Localized prices reported by the store, keyed by product id. */
  prices: Record<string, string>;
};

export type PurchaseOutcome = 'purchased' | 'cancelled';

type StoreKit = typeof import('expo-iap');

async function loadStoreKit(): Promise<StoreKit | null> {
  if (Platform.OS !== 'ios') {
    return null;
  }

  try {
    return await import('expo-iap');
  } catch {
    return null;
  }
}

const CONNECT_TIMEOUT_MS = 6000;

/** Resolves to `null` when the store does not answer in time. */
async function withTimeout<T>(operation: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readPrices(
  storeKit: StoreKit,
  productIds: string[]
): Promise<Record<string, string>> {
  await storeKit.initConnection();
  const products = await storeKit.fetchProducts({ skus: productIds, type: 'in-app' });
  const prices: Record<string, string> = {};
  for (const product of products ?? []) {
    prices[product.id] = product.displayPrice;
  }
  return prices;
}

/** Connects to the store and reads the localized prices for these products. */
export async function loadStorefront(productIds: string[]): Promise<Storefront> {
  // StoreKit can stay silent in a development build (or before the products
  // exist), so the connection is bounded. A store that never answers must not
  // leave the purchase buttons dead.
  const storeKit = await withTimeout(loadStoreKit(), CONNECT_TIMEOUT_MS);
  if (!storeKit) {
    return { mode: 'test', prices: {} };
  }

  try {
    const prices = await withTimeout(readPrices(storeKit, productIds), CONNECT_TIMEOUT_MS);

    // Products have to exist in App Store Connect first. Until they do, the
    // test flow keeps the screens usable instead of failing every tap.
    if (!prices || Object.keys(prices).length === 0) {
      return { mode: 'test', prices: {} };
    }

    return { mode: 'app-store', prices };
  } catch {
    return { mode: 'test', prices: {} };
  }
}

/**
 * Opens the App Store payment sheet and finishes the transaction. Consumables
 * (donations) can be bought again; non-consumables (the skin pack) cannot.
 */
export async function purchaseProduct(
  productId: string,
  mode: StoreMode,
  isConsumable: boolean
): Promise<PurchaseOutcome> {
  if (mode === 'test') {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return 'purchased';
  }

  const storeKit = await loadStoreKit();
  if (!storeKit) {
    throw new Error('The App Store is not available on this build.');
  }

  return new Promise<PurchaseOutcome>((resolve, reject) => {
    let settled = false;
    let updates: { remove: () => void } | null = null;
    let errors: { remove: () => void } | null = null;

    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      updates?.remove();
      errors?.remove();
      finish();
    };

    updates = storeKit.purchaseUpdatedListener((purchase) => {
      if (purchase.productId !== productId) return;
      void storeKit
        .finishTransaction({ purchase, isConsumable })
        .then(() => settle(() => resolve('purchased')))
        .catch((error: unknown) =>
          settle(() =>
            reject(error instanceof Error ? error : new Error('The purchase could not be completed.'))
          )
        );
    });

    errors = storeKit.purchaseErrorListener((error) => {
      if (error.productId && error.productId !== productId) return;
      if (storeKit.isUserCancelledError(error)) {
        settle(() => resolve('cancelled'));
        return;
      }
      settle(() => reject(new Error(error.message)));
    });

    void storeKit
      .initConnection()
      .then(() =>
        storeKit.requestPurchase({
          request: { apple: { sku: productId } },
          type: 'in-app',
        })
      )
      .catch((error: unknown) => {
        if (storeKit.isUserCancelledError(error)) {
          settle(() => resolve('cancelled'));
          return;
        }
        settle(() =>
          reject(error instanceof Error ? error : new Error('The purchase could not be started.'))
        );
      });
  });
}

/** Looks for an earlier non-consumable purchase and finishes it when found. */
export async function restoreProduct(productId: string): Promise<boolean> {
  const storeKit = await loadStoreKit();
  if (!storeKit) {
    return false;
  }

  try {
    await storeKit.initConnection();
    const purchases = await storeKit.getAvailablePurchases();
    const previous = (purchases ?? []).find((purchase) => purchase.productId === productId);
    if (!previous) {
      return false;
    }
    await storeKit.finishTransaction({ purchase: previous, isConsumable: false });
    return true;
  } catch {
    return false;
  }
}
