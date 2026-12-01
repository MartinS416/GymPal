import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { radius } from '@/constants/theme';
import { SEIGAIHA_PATTERN, type Skin } from '@/skins/skins';

/**
 * The fan centres and concentric rings of the seigaiha pattern.
 *
 * The five fans form one seamless 100 × 60 tile: the fans that run off an edge
 * meet their other half in the next tile. Each fan is drawn over the one before
 * it, so the bottom of every scale is tucked under the scale below.
 */
const WAVE_FANS = [
  { x: 0, y: 27 },
  { x: 100, y: 27 },
  { x: 50, y: 57 },
  { x: 0, y: 87 },
  { x: 100, y: 87 },
] as const;

const WAVE_RINGS = [57, 43, 29, 15] as const;

/** Larger scales read as calm water rather than a busy texture. */
const WAVE_SCALE = 1.3;
const WAVE_TILE_WIDTH = 100 * WAVE_SCALE;
const WAVE_TILE_HEIGHT = 60 * WAVE_SCALE;
const WAVE_HIGHLIGHT = '#FFFDF7';

function SeigaihaPattern({ skin, patternId }: { skin: Skin; patternId: string }) {
  const fanFillId = `${patternId}-fan`;

  return (
    <Pattern
      id={patternId}
      width={WAVE_TILE_WIDTH}
      height={WAVE_TILE_HEIGHT}
      patternUnits="userSpaceOnUse">
      <RadialGradient id={fanFillId} cx={0.34} cy={0.22} r={0.86}>
        <Stop offset="0" stopColor={skin.surface} />
        <Stop offset="0.5" stopColor={skin.background} />
        <Stop offset="1" stopColor={skin.surfaceMuted} />
      </RadialGradient>

      <G transform={`scale(${WAVE_SCALE})`}>
        {WAVE_FANS.map((fan) => (
          <G key={`${fan.x}-${fan.y}`}>
            {/* A sliver of lower shadow lifts each scale off the one behind it. */}
            <Circle
              cx={fan.x}
              cy={fan.y + 3}
              r={WAVE_RINGS[0]}
              fill={skin.text}
              fillOpacity={SEIGAIHA_PATTERN.shadowOpacity}
            />
            <Circle
              cx={fan.x}
              cy={fan.y}
              r={WAVE_RINGS[0]}
              fill={`url(#${fanFillId})`}
            />

            {WAVE_RINGS.map((waveRadius) => {
              const outer = waveRadius === WAVE_RINGS[0];
              return (
                <G key={waveRadius}>
                  {/* Top light and lower shade make the rings read as embossed. */}
                  <Circle
                    cx={fan.x}
                    cy={fan.y - 1.2}
                    r={waveRadius}
                    fill="none"
                    stroke={WAVE_HIGHLIGHT}
                    strokeOpacity={outer ? 0.95 : 0.75}
                    strokeWidth={outer ? 1.7 : 1.3}
                  />
                  <Circle
                    cx={fan.x}
                    cy={fan.y + 1.2}
                    r={waveRadius}
                    fill="none"
                    stroke={skin.text}
                    strokeOpacity={outer ? 0.18 : 0.12}
                    strokeWidth={outer ? 1.7 : 1.3}
                  />
                  <Circle
                    cx={fan.x}
                    cy={fan.y}
                    r={waveRadius}
                    fill="none"
                    stroke={skin.chart}
                    strokeOpacity={
                      outer
                        ? SEIGAIHA_PATTERN.outerRingOpacity
                        : SEIGAIHA_PATTERN.innerRingOpacity
                    }
                    strokeWidth={outer ? 1.3 : 1.05}
                  />
                </G>
              );
            })}
          </G>
        ))}
      </G>
    </Pattern>
  );
}

/**
 * The painted layers behind a skin.
 *
 * A gradient is a two-stop wash; a pattern is a repeating motif drawn over it.
 * Both are SVG, so a skin needs no extra native module. The layer sits behind
 * the screen content and never takes touches.
 */
export function SkinBackdrop({ skin }: { skin: Skin }) {
  const hasGradient = skin.gradient !== null;
  const hasPattern = skin.pattern === 'seigaiha';
  // The picker and the active screen can render the same skin at once. React's
  // useId keeps each backdrop's paint servers separate in the document.
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  if (!hasGradient && !hasPattern) {
    return null;
  }

  const gradientId = `gympal-skin-${skin.id}-${instanceId}`;
  const patternId = `gympal-skin-wave-${skin.id}-${instanceId}`;

  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        {skin.gradient ? (
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0.7" y2="1">
            <Stop offset="0" stopColor={skin.gradient[0]} />
            <Stop offset="1" stopColor={skin.gradient[1]} />
          </LinearGradient>
        ) : null}
        {hasPattern ? (
          <SeigaihaPattern skin={skin} patternId={patternId} />
        ) : null}
      </Defs>

      <Rect
        width="100%"
        height="100%"
        fill={skin.gradient ? `url(#${gradientId})` : skin.background}
      />
      {hasPattern ? (
        <Rect
          width="100%" height="100%"
          fill={`url(#${patternId})`}
          opacity={SEIGAIHA_PATTERN.layerOpacity}
        />
      ) : null}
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
