import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Card, Divider } from '@/components/card';
import { Text } from '@/components/text';
import { colors, spacing } from '@/constants/theme';
import { purchaseProduct } from '@/lib/app-store';
import { DONATION_TIERS, type DonationTier } from '@/lib/donations';
import { useStorefront } from '@/lib/use-storefront';
import { useSkin } from '@/skins/skin-context';

const DONATION_PRODUCT_IDS = DONATION_TIERS.map((tier) => tier.id);

/** The Support card: three one-time tips, handled by the App Store. */
export function SupportCard() {
  const { skin } = useSkin();
  const store = useStorefront(DONATION_PRODUCT_IDS);
  const [purchasing, setPurchasing] = useState<string | null>(null);

  const donate = useCallback(
    async (tier: DonationTier) => {
      if (!store || purchasing) return;
      setPurchasing(tier.id);
      try {
        const outcome = await purchaseProduct(tier.id, store.mode, true);
        if (outcome === 'cancelled') return;
        if (store.mode === 'test') {
          Alert.alert(
            'Test donation',
            `This build is not connected to the App Store, so the ${tier.price} tip was simulated and nothing was charged.`
          );
        } else {
          Alert.alert('Thank you', 'Your support keeps GymPal free.');
        }
      } catch {
        Alert.alert('Donation failed', 'Nothing was charged. Please try again.');
      } finally {
        setPurchasing(null);
      }
    },
    [store, purchasing]
  );

  // A release build without a working store must not offer simulated money.
  // Development builds still use test mode so the flow can be exercised.
  if (store?.mode === 'unavailable') {
    return (
      <Card flush>
        <View style={styles.header}>
          <Text variant="subheading">Support GymPal</Text>
          <Text variant="caption" tone="textSecondary">
            Donations are unavailable right now.
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card flush>
      <View style={styles.header}>
        <Text variant="subheading">Support GymPal</Text>
        <Text variant="caption" tone="textSecondary">
          GymPal is free and offline. If it helps your training, a one-time tip keeps it going.
        </Text>
      </View>
      {DONATION_TIERS.map((tier) => {
        const price = store?.prices[tier.id] ?? tier.price;
        const busy = purchasing === tier.id;
        const disabled = purchasing !== null || store === null;

        return (
          <View key={tier.id}>
            <Divider />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tier.name}, ${price}. One-time donation.`}
              accessibilityState={{ disabled, busy }}
              disabled={disabled}
              onPress={() => void donate(tier)}
              testID={`settings-donation-${tier.key}`}
              style={({ pressed }) => [
                styles.row,
                pressed && !disabled ? { backgroundColor: skin.surfaceMuted } : null,
                disabled && !busy ? styles.disabled : null,
              ]}>
              <View style={styles.rowText}>
                <Text variant="bodyStrong">{tier.name}</Text>
              </View>
              {busy ? (
                <ActivityIndicator color={skin.text} />
              ) : (
                <Text variant="bodyStrong">{price}</Text>
              )}
            </Pressable>
          </View>
        );
      })}
      <Divider />
      <Text variant="caption" tone="textTertiary" style={styles.note}>
        {store === null
          ? 'Connecting to the App Store…'
          : store.mode === 'app-store'
            ? 'One-time purchase · handled by the App Store.'
            : 'Test mode · donations are simulated, nothing is charged.'}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.base,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: spacing.xxs,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: 0.5,
  },
  note: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
