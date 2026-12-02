import { useEffect } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/text';
import { useSkin } from '@/skins/skin-context';

export type TimerRingProps = {
  /** The time to show, already formatted. */
  value: string;
  /** What the clock is measuring, e.g. "SET TIME" or "REST". */
  label: string;
  /** How full the ring is, 0 to 1. */
  progress?: number;
  /**
   * Breathes instead of filling.
   *
   * A set is open ended — it has no target to deplete — so a filling arc would
   * be meaningless. The pulse keeps the clock feeling alive without pretending
   * to show progress. The depleting ring is reserved for the rest countdown,
   * which really does have an end.
   */
  pulse?: boolean;
  /** Light ink for the inverted rest surface. */
  inverted?: boolean;
  /** Overrides the colour of the time. */
  valueColor?: string;
  /** Fades the time, used to flag a rest that has run over. */
  valueOpacity?: Animated.Value;
  size?: number;
};

/**
 * The breathing halo's clock, shared by every ring on screen.
 *
 * A swipe keeps two pages mounted — the phase being left and the phase arriving
 * — and each ring used to own its loop. Handing over from the previewed ring to
 * the real one then jumped the halo to a different point in its breath, a
 * flicker at the exact moment the swipe landed. One value and one loop mean the
 * two rings are always at the same point, so there is nothing to see.
 */
const breathing = {
  value: new Animated.Value(0),
  loop: null as Animated.CompositeAnimation | null,
  rings: 0,
};

function startBreathing() {
  if (breathing.loop) {
    return;
  }
  breathing.loop = Animated.loop(
    Animated.sequence([
      Animated.timing(breathing.value, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(breathing.value, {
        toValue: 0,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    ])
  );
  breathing.loop.start();
}

function stopBreathing() {
  breathing.loop?.stop();
  breathing.loop = null;
  breathing.value.setValue(0);
}

/**
 * The clock.
 *
 * A ring around the time. While resting it depletes with the countdown; while
 * working it breathes, because a set has no fixed end time. It is the largest
 * thing on the active workout screen, because it is the one thing the user
 * looks at between sets.
 */
export function TimerRing({
  value,
  label,
  progress = 0,
  pulse = false,
  inverted = false,
  valueColor,
  valueOpacity,
  size = 190,
}: TimerRingProps) {
  const { skin } = useSkin();
  const strokeWidth = Math.round(size * 0.035);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(1, Math.max(0, progress));

  const track = inverted ? skin.onInvertedFaint : skin.border;
  const arc = inverted ? skin.textOnInverted : skin.chart;
  const text = inverted ? skin.textOnInverted : skin.text;
  const muted = inverted ? skin.onInvertedMuted : skin.textTertiary;

  useEffect(() => {
    if (!pulse) {
      return;
    }
    breathing.rings += 1;
    if (breathing.rings === 1) {
      startBreathing();
    }
    return () => {
      breathing.rings -= 1;
      if (breathing.rings === 0) {
        stopBreathing();
      }
    };
  }, [pulse]);

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={track}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {!pulse && clamped > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={arc}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - clamped)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>

      {pulse ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulse,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: strokeWidth,
              borderColor: arc,
              opacity: breathing.value.interpolate({
                inputRange: [0, 1],
                outputRange: [0.08, 0.3],
              }),
              transform: [
                {
                  scale: breathing.value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.045],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      <View style={styles.centre} pointerEvents="none">
        <Animated.View
          style={valueOpacity ? { opacity: valueOpacity } : undefined}
          pointerEvents="none">
          <Text variant="timer" color={valueColor ?? text}>
            {value}
          </Text>
        </Animated.View>
        <Text variant="label" color={muted} style={styles.label}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulse: {
    position: 'absolute',
  },
  centre: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    letterSpacing: 1.6,
  },
});
