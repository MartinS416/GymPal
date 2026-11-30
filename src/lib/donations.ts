/**
 * One-time donations through the App Store.
 *
 * The three products below are consumables defined in App Store Connect (and in
 * `storekit/GymPal.storekit` for local Xcode testing). StoreKit owns the price,
 * the payment sheet and the receipt; `@/lib/app-store` drives the purchase.
 */

export type DonationTier = {
  /** App Store Connect product identifier. */
  id: string;
  /** Stable name for test handles. */
  key: 'small' | 'medium' | 'large';
  name: string;
  /** Shown until the store reports its localized price. */
  price: string;
};

export const DONATION_TIERS: DonationTier[] = [
  {
    id: 'com.skachcorp.gympal.donation.small',
    key: 'small',
    name: 'Small tip',
    price: '$0.99',
  },
  {
    id: 'com.skachcorp.gympal.donation.medium',
    key: 'medium',
    name: 'Standard tip',
    price: '$4.99',
  },
  {
    id: 'com.skachcorp.gympal.donation.large',
    key: 'large',
    name: 'Generous tip',
    price: '$19.99',
  },
];
