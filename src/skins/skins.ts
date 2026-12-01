import { colors } from '@/constants/theme';

/**
 * App skins.
 *
 * A skin is a complete palette, not a tint: it owns the canvas and its wash,
 * every card and field, type, the primary action, charts, the training
 * calendar, the tab bar and the inverted workout screen. Components read the
 * palette from `useSkin`, so a skin reaches every surface in the app instead
 * of only the chrome around it.
 *
 * The default skin is always free. The other skins can be earned one at a
 * time with the monthly workout roll, or unlocked together with the skin-pack
 * product.
 */

export type SkinId =
  | 'mono'
  | 'cupertino'
  | 'orchard'
  | 'sunrise'
  | 'seigaiha'
  | 'cappuccino'
  | 'synthwave'
  | 'aurora';

/** Decorative backgrounds a skin can paint behind the app. */
export type SkinPattern = 'seigaiha';

/** Opacities that keep the seigaiha motif quiet enough to read over. */
export const SEIGAIHA_PATTERN = {
  layerOpacity: 0.58,
  outerRingOpacity: 0.24,
  innerRingOpacity: 0.18,
  shadowOpacity: 0.16,
} as const;

/**
 * Every colour a component can ask for. The names mirror the old static
 * `colors` tokens so text tones keep working, with the surfaces a full theme
 * needs added alongside them.
 */
export type SkinPalette = {
  /** Page canvas, and the first stop when a gradient is set. */
  background: string;
  /** Cards, sheets and menu surfaces. */
  surface: string;
  /** Quiet fill for wells, chips, segmented tracks and skeletons. */
  surfaceMuted: string;
  /** Input fields. */
  field: string;

  text: string;
  textSecondary: string;
  textTertiary: string;
  /** Type drawn on the inverted (rest screen) surface. */
  textOnInverted: string;

  border: string;
  borderStrong: string;

  /** The dark workout surface, and the fill of inverted controls. */
  inverted: string;
  /** Muted and faint type on that surface. */
  onInvertedMuted: string;
  onInvertedFaint: string;
  /** A faint wash of the inverted ink, for badges on dark rows. */
  onInvertedSoft: string;

  /** Validation. */
  danger: string;
  dangerBright: string;
  dangerSurface: string;

  /** Primary action and selected tab. */
  accent: string;
  onAccent: string;
  /** A soft tint of the accent for selected and highlighted surfaces. */
  accentSoft: string;
  onAccentSoft: string;

  /** The tab bar's own surface, lifted from the canvas. */
  tabBar: string;

  /** Data ink. */
  chart: string;
  chartGrid: string;

  /** The training calendar dots. */
  calendarActive: string;
  calendarInactive: string;

  /** Modal backdrop. */
  scrim: string;
};

export type Skin = SkinPalette & {
  id: SkinId;
  /** Available without the skin pack or a monthly roll. */
  free: boolean;
  name: string;
  description: string;
  /** Drives the status bar, keyboard appearance and any light-on-dark detail. */
  isDark: boolean;
  /** Two-stop diagonal wash painted behind every screen. */
  gradient: readonly [string, string] | null;
  /** Optional repeating motif painted over the wash. */
  pattern?: SkinPattern;
  /** Four stops of the new-exercise edge glow. */
  glow: readonly [string, string, string, string];
};

export const SKIN_PACK_PRODUCT_ID = 'com.skachcorp.gympal.skins';

/** Shown until App Store Connect reports the product's localized price. */
export const SKIN_PACK_FALLBACK_PRICE = '$1.99';

/**
 * Set `EXPO_PUBLIC_UNLOCK_ALL_SKINS=1` in a build profile (see the `skins`
 * profile in `eas.json`) to compile every skin as owned for a personal test
 * build. The value is inlined into the bundle, so only that profile ever sets
 * it; App Store builds never do.
 */
export const ALL_SKINS_UNLOCKED =
  process.env.EXPO_PUBLIC_UNLOCK_ALL_SKINS === '1';

const MONO: Skin = {
  id: 'mono',
  free: true,
  name: 'Default',
  description: 'Ink on paper. The original.',
  isDark: false,
  gradient: null,
  ...colors,
  textSecondary: '#5F5F64',
  textTertiary: '#6A6A70',
  accent: colors.inverted,
  onAccent: colors.textOnInverted,
  accentSoft: colors.surfaceMuted,
  onAccentSoft: colors.text,
  tabBar: colors.surface,
  chart: colors.text,
  chartGrid: colors.border,
  calendarActive: colors.text,
  calendarInactive: colors.border,
  onInvertedMuted: 'rgba(255, 255, 255, 0.62)',
  onInvertedFaint: 'rgba(255, 255, 255, 0.45)',
  onInvertedSoft: 'rgba(255, 255, 255, 0.16)',
  scrim: 'rgba(0, 0, 0, 0.35)',
  glow: [colors.successBright, colors.success, colors.successCool, colors.successDeep],
};

const CUPERTINO: Skin = {
  id: 'cupertino',
  free: false,
  name: 'Cupertino',
  description: 'System blue on frosted glass.',
  isDark: false,
  gradient: ['#E7F1FF', '#F6F9FF'],
  background: '#EDF3FC',
  surface: '#FFFFFF',
  surfaceMuted: '#E7EEF9',
  field: '#FFFFFF',
  text: '#0A1220',
  textSecondary: '#5A6A80',
  textTertiary: '#5E6C81',
  textOnInverted: '#F5F9FF',
  border: '#D3DEEF',
  borderStrong: '#B4C6DF',
  inverted: '#0B1526',
  onInvertedMuted: 'rgba(245, 249, 255, 0.64)',
  onInvertedFaint: 'rgba(245, 249, 255, 0.45)',
  onInvertedSoft: 'rgba(245, 249, 255, 0.16)',
  danger: '#D70015',
  dangerBright: '#FF6961',
  dangerSurface: '#FFECEB',
  accent: '#0068D9',
  onAccent: '#FFFFFF',
  accentSoft: '#DCEBFF',
  onAccentSoft: '#004A99',
  tabBar: '#F5F9FF',
  chart: '#007AFF',
  chartGrid: '#D3DEEF',
  calendarActive: '#007AFF',
  calendarInactive: '#D3DEEF',
  scrim: 'rgba(5, 12, 24, 0.35)',
  glow: ['#5AC8FA', '#007AFF', '#34C759', '#30B0C7'],
};

const ORCHARD: Skin = {
  id: 'orchard',
  free: false,
  name: 'Orchard',
  description: 'Deep green, warm paper, clay accents.',
  isDark: false,
  gradient: ['#F3F7E7', '#DDEBDA'],
  background: '#F1F5E8',
  surface: '#FFFDF6',
  surfaceMuted: '#E9F0DE',
  field: '#FFFDF6',
  text: '#1E2A17',
  textSecondary: '#5B6A4C',
  textTertiary: '#5F6E52',
  textOnInverted: '#F8F4E6',
  border: '#D6E1C7',
  borderStrong: '#B9C9A7',
  inverted: '#1C3A29',
  onInvertedMuted: 'rgba(248, 244, 230, 0.64)',
  onInvertedFaint: 'rgba(248, 244, 230, 0.45)',
  onInvertedSoft: 'rgba(248, 244, 230, 0.16)',
  danger: '#A33A2A',
  dangerBright: '#FF9B84',
  dangerSurface: '#FBEDE7',
  accent: '#2F6B45',
  onAccent: '#FFFDF6',
  accentSoft: '#DCEBD8',
  onAccentSoft: '#1F4A2E',
  tabBar: '#F7F8EC',
  chart: '#2F6B45',
  chartGrid: '#D6E1C7',
  calendarActive: '#2F6B45',
  calendarInactive: '#D6E1C7',
  scrim: 'rgba(16, 30, 18, 0.38)',
  glow: ['#A8D97C', '#4A9D63', '#2F6B45', '#B2763C'],
};

const SUNRISE: Skin = {
  id: 'sunrise',
  free: false,
  name: 'Sunrise',
  description: 'Peach, rose and berry — a warm wash.',
  isDark: false,
  gradient: ['#FFD6A5', '#FFB8CB'],
  background: '#FFF1E4',
  surface: '#FFF9F3',
  surfaceMuted: '#FFE7D8',
  field: '#FFF9F3',
  text: '#3A1424',
  textSecondary: '#7A4A56',
  textTertiary: '#8A5A65',
  textOnInverted: '#FFF4EA',
  border: '#F1CDB7',
  borderStrong: '#E0AA90',
  inverted: '#38132A',
  onInvertedMuted: 'rgba(255, 244, 234, 0.66)',
  onInvertedFaint: 'rgba(255, 244, 234, 0.46)',
  onInvertedSoft: 'rgba(255, 244, 234, 0.16)',
  danger: '#B3261E',
  dangerBright: '#FF8A7A',
  dangerSurface: '#FFE9E5',
  accent: '#D12B52',
  onAccent: '#FFFFFF',
  accentSoft: '#FFDCE4',
  onAccentSoft: '#8A1733',
  tabBar: '#FFF6EE',
  chart: '#D12B52',
  chartGrid: '#F1CDB7',
  calendarActive: '#D12B52',
  calendarInactive: '#F1CDB7',
  scrim: 'rgba(58, 20, 36, 0.38)',
  glow: ['#FFB347', '#F07A5A', '#E23A5E', '#8A1733'],
};

const SEIGAIHA: Skin = {
  id: 'seigaiha',
  free: false,
  name: 'Seigaiha',
  description: 'Japanese waves in indigo on warm washi paper.',
  isDark: false,
  pattern: 'seigaiha',
  gradient: ['#F8F3E9', '#E7EFEA'],
  background: '#F3EEE4',
  surface: '#FBF8F0',
  surfaceMuted: '#ECE7DC',
  field: '#FFFCF5',
  text: '#1C2B34',
  textSecondary: '#445760',
  textTertiary: '#4B5E67',
  textOnInverted: '#F6F1E7',
  border: '#D7CEBC',
  borderStrong: '#B9AF99',
  inverted: '#162A35',
  onInvertedMuted: 'rgba(246, 241, 231, 0.64)',
  onInvertedFaint: 'rgba(246, 241, 231, 0.44)',
  onInvertedSoft: 'rgba(246, 241, 231, 0.15)',
  danger: '#A33A2C',
  dangerBright: '#D9634F',
  dangerSurface: '#F6E2DC',
  accent: '#A94432',
  onAccent: '#FFF9F0',
  accentSoft: '#F0DAD1',
  onAccentSoft: '#78291F',
  tabBar: '#F8F4EA',
  chart: '#2C5D75',
  chartGrid: '#D7CEBC',
  calendarActive: '#2C5D75',
  calendarInactive: '#B9AF99',
  scrim: 'rgba(20, 30, 34, 0.4)',
  glow: ['#E6D8BC', '#8FAFBE', '#2C5D75', '#A94432'],
};

const CAPPUCCINO: Skin = {
  id: 'cappuccino',
  free: false,
  name: 'Cappuccino',
  description: 'Espresso dark, crema light, caramel accent.',
  isDark: true,
  gradient: ['#1B0E08', '#5A2E1A'],
  background: '#190F0A',
  surface: '#25160F',
  surfaceMuted: '#332016',
  field: '#20130C',
  text: '#F7E9D7',
  textSecondary: '#D8BDA1',
  textTertiary: '#C0A184',
  textOnInverted: '#F7E9D7',
  border: '#4B3020',
  borderStrong: '#6E4A31',
  inverted: '#110805',
  onInvertedMuted: 'rgba(247, 233, 215, 0.64)',
  onInvertedFaint: 'rgba(247, 233, 215, 0.44)',
  onInvertedSoft: 'rgba(247, 233, 215, 0.15)',
  danger: '#FFA08C',
  dangerBright: '#FFB7A4',
  dangerSurface: '#3C1D16',
  accent: '#E7A25A',
  onAccent: '#2B1507',
  accentSoft: '#422A18',
  onAccentSoft: '#FFD7A6',
  tabBar: '#1E110A',
  chart: '#E7A25A',
  chartGrid: '#4B3020',
  calendarActive: '#E7A25A',
  calendarInactive: '#6E4A31',
  scrim: 'rgba(10, 4, 2, 0.6)',
  glow: ['#F7E9D7', '#E7A25A', '#C47B3E', '#8A4B2A'],
};

const SYNTHWAVE: Skin = {
  id: 'synthwave',
  free: false,
  name: 'Synthwave',
  description: 'Neon magenta and cyan over a dusk horizon.',
  isDark: true,
  gradient: ['#170B38', '#6C1548'],
  background: '#12092A',
  surface: '#1D1140',
  surfaceMuted: '#2A1858',
  field: '#170D35',
  text: '#F5EDFF',
  textSecondary: '#CDBCEA',
  textTertiary: '#B39FD6',
  textOnInverted: '#FFF0FB',
  border: '#3D2A6B',
  borderStrong: '#5E4296',
  inverted: '#0B041D',
  onInvertedMuted: 'rgba(245, 237, 255, 0.64)',
  onInvertedFaint: 'rgba(245, 237, 255, 0.44)',
  onInvertedSoft: 'rgba(245, 237, 255, 0.15)',
  danger: '#FF93A6',
  dangerBright: '#FFB1C0',
  dangerSurface: '#3E1222',
  accent: '#FF4FA3',
  onAccent: '#2A0014',
  accentSoft: '#401342',
  onAccentSoft: '#FFB3E1',
  tabBar: '#170D33',
  chart: '#5CE1E6',
  chartGrid: '#3D2A6B',
  calendarActive: '#5CE1E6',
  calendarInactive: '#5E4296',
  scrim: 'rgba(7, 2, 18, 0.6)',
  glow: ['#5CE1E6', '#FF4FA3', '#FFB86B', '#A66BFF'],
};

const AURORA: Skin = {
  id: 'aurora',
  free: false,
  name: 'Aurora',
  description: 'Mint light over a deep polar night.',
  isDark: true,
  gradient: ['#071726', '#0C3A36'],
  background: '#081826',
  surface: '#10242C',
  surfaceMuted: '#17313A',
  field: '#0C1E26',
  text: '#E9FBF4',
  textSecondary: '#A3C7C2',
  textTertiary: '#7BA39D',
  textOnInverted: '#E9FBF4',
  border: '#22424B',
  borderStrong: '#35606A',
  inverted: '#06151B',
  onInvertedMuted: 'rgba(233, 251, 244, 0.62)',
  onInvertedFaint: 'rgba(233, 251, 244, 0.42)',
  onInvertedSoft: 'rgba(233, 251, 244, 0.14)',
  danger: '#FF9D8D',
  dangerBright: '#FFB4A8',
  dangerSurface: '#331B1A',
  accent: '#7CF5CF',
  onAccent: '#04221B',
  accentSoft: '#123E37',
  onAccentSoft: '#9FF9DD',
  tabBar: '#0A1B22',
  chart: '#7CF5CF',
  chartGrid: '#22424B',
  calendarActive: '#7CF5CF',
  calendarInactive: '#4A737C',
  scrim: 'rgba(0, 0, 0, 0.55)',
  glow: ['#7CF5CF', '#8FAEFF', '#B78CFF', '#57E3B8'],
};

export const SKINS: Skin[] = [
  MONO,
  CUPERTINO,
  ORCHARD,
  SUNRISE,
  SEIGAIHA,
  CAPPUCCINO,
  SYNTHWAVE,
  AURORA,
];

export const DEFAULT_SKIN_ID: SkinId = 'mono';

export function skinById(id: SkinId): Skin {
  return SKINS.find((skin) => skin.id === id) ?? SKINS[0];
}
