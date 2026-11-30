import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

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
 * It only mounts while the skins are gated (`SKINS_REQUIRE_PURCHASE`), so it
 * owns its own storefront lookup, purchase and restore instead of complicating
 * the settings screen. The product itself is defined in App Store Connect and
 * in `storekit/GymPal.storekit`.
 */
export function SkinStore() {
  const { skin, unlockSkins } = useSkin();
  const store = useStorefront(SKIN_PRODUCT_IDS);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const price = store?.prices[SKIN_PACK_PRODUCT_ID] ?? SKIN_PACK_FALLBACK_PRICE;
  // The pack only uses the real store when that product itself resolved. If
  // App Store Connect has other products but not this one, unlocking still runs
  // the simulated flow instead of failing against a missing SKU.
  const mode: StoreMode =
    store?.mode === 'app-store' && store.prices[SKIN_PACK_PRODUCT_ID] ? 'app-store' : 'test';

  // A previous skin purchase is an entitlement, so look for it quietly before
  // asking anyone to buy it again.
  useEffect(() => {
    if (!store || mode !== 'app-store') {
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
  }, [store, mode, unlockSkins]);

  const buy = useCallback(async () => {
    if (!store || purchasing) return;
    setPurchasing(true);
    try {
      const outcome = await purchaseProduct(SKIN_PACK_PRODUCT_ID, mode, false);
      if (outcome === 'cancelled') return;
      unlockSkins();
      Alert.alert(
        mode === 'test' ? 'Skins unlocked (test)' : 'Skins unlocked',
        mode === 'test'
          ? 'This build is not connected to the App Store, so the purchase was simulated and nothing was charged.'
          : 'All four skins are now available.'
      );
    } catch {
      Alert.alert('Could not unlock skins', 'Nothing was charged. Please try again.');
    } finally {
      setPurchasing(false);
    }
  }, [store, mode, purchasing, unlockSkins]);

  const prompt = useCallback(() => {
    if (!store) {
      Alert.alert('Connecting to the App Store', 'Try again in a moment.');
      return;
    }
    const test = mode === 'test';
    Alert.alert(
      'Unlock all skins?',
      test
        ? `Test mode: ${price} is not charged, and all four skins unlock immediately.`
        : `A one-time ${price} purchase unlocks all four skins for this Apple ID.`,
      [
        { text: 'Not now', style: 'cancel' },
        { text: test ? 'Unlock' : `Buy for ${price}`, onPress: () => void buy() },
      ]
    );
  }, [store, mode, price, buy]);

  const restore = useCallback(async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const owned = await restoreProduct(SKIN_PACK_PRODUCT_ID);
      if (owned) {
        unlockSkins();
        Alert.alert('Skins restored', 'All four skins are unlocked.');
      } else {
        Alert.alert('Nothing to restore', 'No previous skin purchase was found for this Apple ID.');
      }
    } catch {
      Alert.alert('Could not restore', 'Please try again.');
    } finally {
      setRestoring(false);
    }
  }, [restoring, unlockSkins]);

  return (
    <View style={styles.footer}>
      <Button
        label={store === null ? 'Looking for the skin pack…' : `Unlock all skins · ${price}`}
        variant="secondary"
        size="md"
        onPress={prompt}
        loading={store === null || purchasing}
        testID="settings-skins-unlock"
      />
      {store === null ? (
        <Text variant="caption" tone="textTertiary">
          Connecting to the App Store…
        </Text>
      ) : mode === 'app-store' ? (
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
