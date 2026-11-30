import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { radius } from '@/constants/theme';
import type { Skin } from '@/skins/skins';

/**
 * The two-stop wash behind a gradient skin.
 *
 * Drawn with the SVG renderer the app already uses for muscle diagrams, so a
 * gradient needs no extra native module. Sits behind the screen content and
 * never takes touches.
 */
export function SkinBackdrop({ skin }: { skin: Skin }) {
  if (!skin.gradient) {
    return null;
  }

  const [from, to] = skin.gradient;
  // One id per skin: the picker draws several gradients at once, and the web
  // resolves `url(#…)` across the whole document.
  const gradientId = `gympal-skin-${skin.id}`;

  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0.7" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
    </Svg>
  );
}

/**
 * A miniature of the themed interface: the canvas wash, a card, its type, the
 * primary action and a chart line. Five surfaces in less than an inch, so the
 * picker shows what the palette actually does instead of one accent dot.
 */
export function SkinPreview({ skin }: { skin: Skin }) {
  return (
    <View
      style={[
        styles.preview,
        {
          borderColor: skin.border,
          backgroundColor: skin.gradient ? skin.gradient[0] : skin.background,
        },
      ]}>
      <SkinBackdrop skin={skin} />
      <View style={[styles.card, { backgroundColor: skin.surface, borderColor: skin.border }]}>
        <View style={[styles.titleLine, { backgroundColor: skin.text }]} />
        <View style={[styles.subLine, { backgroundColor: skin.textTertiary }]} />
        <View style={styles.row}>
          <View style={[styles.pill, { backgroundColor: skin.accent }]} />
          <View style={styles.chart}>
            <View style={[styles.chartDot, { backgroundColor: skin.chart }]} />
            <View style={[styles.chartDot, { backgroundColor: skin.chart }]} />
            <View style={[styles.chartDot, { backgroundColor: skin.chart }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    height: 84,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 8,
  },
  card: {
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 4,
  },
  titleLine: {
    width: '58%',
    height: 4,
    borderRadius: 2,
  },
  subLine: {
    width: '84%',
    height: 3,
    borderRadius: 2,
    opacity: 0.85,
  },
  row: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pill: {
    width: 28,
    height: 8,
    borderRadius: 4,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 10,
  },
  chartDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
