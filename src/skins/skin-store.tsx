import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Text } from '@/components/text';
import { colors, spacing } from '@/constants/theme';
import { purchaseProduct, restoreProduct, type StoreMode } from '@/lib/app-store';
import { useStorefront } from '@/lib/use-storefront';
import { useSkin } from '@/skins/skin-context';
import { SKIN_PACK_FALLBACK_PRICE, SKIN_PACK_PRODUCT_ID } from '@/skins/skins';

const SKIN_PRODUCT_IDS = [SKIN_PACK_PRODUCT_ID];

/**
 * The purchase control for the skin pack.
 *
 * It mounts whenever the pack is not owned and the monthly case has not
 * already collected every skin, so it owns its own storefront lookup, purchase
 * and restore instead of complicating the settings screen. The product itself
 * is defined in App Store Connect and in `storekit/GymPal.storekit`.
 */
export function SkinStore() {
  const { skin, unlockSkins, unlockSkinsForSession } = useSkin();
  const store = useStorefront(SKIN_PRODUCT_IDS);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const price = store?.prices[SKIN_PACK_PRODUCT_ID] ?? SKIN_PACK_FALLBACK_PRICE;
  // The pack only uses the real store when that product itself resolved. If
  // App Store Connect has other products but not this one, unlocking still runs
  // the simulated flow instead of failing against a missing SKU.
  const mode: StoreMode =
    store?.mode === 'app-store' && store.prices[SKIN_PACK_PRODUCT_ID]
      ? 'app-store'
      : store?.mode === 'test'
        ? 'test'
        : 'unavailable';

  // A simulated purchase is a preview, not an entitlement: it grants the pack
  // for this app session only, so a later release install can never inherit it.
  const grant = mode === 'test' ? unlockSkinsForSession : unlockSkins;
  // Restoring does not need the localized price, so keep it available on iOS
  // even when the product lookup failed. A real StoreKit purchase can then
  // still be recovered instead of being stranded behind the disabled buy button.
  const canRestore = Platform.OS === 'ios' && mode !== 'test';

  // A previous skin purchase is an entitlement, so look for it quietly before
  // asking anyone to buy it again.
  useEffect(() => {
    if (!store || !canRestore) {
      return;
    }
    let active = true;
    void restoreProduct(SKIN_PACK_PRODUCT_ID).then((owned) => {
      if (active && owned) {
        grant();
      }
    });
    return () => {
      active = false;
    };
  }, [store, canRestore, grant]);

  const buy = useCallback(async () => {
    if (!store || purchasing || mode === 'unavailable') return;
    setPurchasing(true);
    try {
      const outcome = await purchaseProduct(SKIN_PACK_PRODUCT_ID, mode, false);
      if (outcome === 'cancelled') return;
      grant();
      Alert.alert(
        mode === 'test' ? 'Skins unlocked (test)' : 'Skins unlocked',
        mode === 'test'
          ? 'This build is not connected to the App Store, so the purchase was simulated and nothing was charged. The skins stay unlocked until GymPal restarts.'
          : 'All skins are now available.'
      );
    } catch {
      Alert.alert('Could not unlock skins', 'Nothing was charged. Please try again.');
    } finally {
      setPurchasing(false);
    }
  }, [store, mode, purchasing, grant]);

  const prompt = useCallback(() => {
    if (!store) {
      Alert.alert('Connecting to the App Store', 'Try again in a moment.');
      return;
    }
    if (mode === 'unavailable') {
      Alert.alert('The App Store is not available', 'Skin unlocks are unavailable right now.');
      return;
    }
    const test = mode === 'test';
    Alert.alert(
      'Unlock all skins?',
      test
        ? `Test mode: ${price} is not charged, and all skins unlock immediately.`
        : `A one-time ${price} purchase unlocks every skin for this Apple ID.`,
      [
        { text: 'Not now', style: 'cancel' },
        { text: test ? 'Unlock' : `Buy for ${price}`, onPress: () => void buy() },
      ]
    );
  }, [store, mode, price, buy]);

  const restore = useCallback(async () => {
    if (restoring) return;
    if (!canRestore) {
      Alert.alert('The App Store is not available', 'Please try again later.');
      return;
    }
    setRestoring(true);
    try {
      const owned = await restoreProduct(SKIN_PACK_PRODUCT_ID);
      if (owned) {
        grant();
        Alert.alert('Skins restored', 'All skins are unlocked.');
      } else {
        Alert.alert('Nothing to restore', 'No previous skin purchase was found for this Apple ID.');
      }
    } catch {
      Alert.alert('Could not restore', 'Please try again.');
    } finally {
      setRestoring(false);
    }
  }, [canRestore, restoring, grant]);

  return (
    <View style={styles.footer}>
      <Button
        label={
          store === null
            ? 'Looking for the skin pack…'
            : mode === 'unavailable'
              ? 'Skins unavailable'
              : `Unlock all skins · ${price}`
        }
        variant="secondary"
        size="md"
        onPress={prompt}
        disabled={store !== null && mode === 'unavailable'}
        loading={store === null || purchasing}
        testID="settings-skins-unlock"
      />
      {store === null ? (
        <Text variant="caption" tone="textTertiary">
          Connecting to the App Store…
        </Text>
      ) : canRestore ? (
        <Pressable
          accessibilityRole="button"
          disabled={restoring}
          onPress={() => void restore()}
          style={({ pressed }) => [
            styles.restore,
            pressed ? { backgroundColor: skin.surfaceMuted } : null,
          ]}
          testID="settings-skins-restore">
          <Text variant="caption" tone="textSecondary">
            {restoring ? 'Restoring…' : 'Restore purchases'}
          </Text>
        </Pressable>
      ) : mode === 'unavailable' ? (
        <Text variant="caption" tone="textTertiary">
          The App Store is not available right now.
        </Text>
      ) : (
        <Text variant="caption" tone="textTertiary">
          Test mode · unlocking is simulated.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    marginTop: spacing.base,
    gap: spacing.md,
  },
  restore: {
    alignSelf: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: spacing.sm,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
});
