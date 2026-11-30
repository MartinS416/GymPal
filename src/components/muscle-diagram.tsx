import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Body from 'react-native-body-highlighter';
import type { ExtendedBodyPart, Slug } from 'react-native-body-highlighter';

import { Text } from '@/components/text';
import { radius, spacing } from '@/constants/theme';
import { useSkin } from '@/skins/skin-context';
import type { SkinPalette } from '@/skins/skins';
import type { Muscle, MuscleRegion, MuscleRole } from '@/workouts/muscles';

type DiagramColors = {
  primary: string;
  secondary: string;
  body: string;
  outline: string;
};

function diagramColors(skin: SkinPalette): DiagramColors {
  return {
    primary: skin.chart,
    secondary: skin.textTertiary,
    body: skin.surface,
    outline: skin.borderStrong,
  };
}

/**
 * The body-highlighter's slugs are coarser than our muscle regions: it has one
 * deltoid slug and no separate lat slug. Map the regions to the nearest
 * printable part.
 */
const SLUG_BY_REGION: Record<MuscleRegion, Slug> = {
  chest: 'chest',
  shoulders: 'deltoids',
  biceps: 'biceps',
  forearms: 'forearm',
  abs: 'abs',
  quads: 'quadriceps',
  calves: 'calves',
  traps: 'trapezius',
  lats: 'upper-back',
  upperBack: 'upper-back',
  rearDelts: 'deltoids',
  triceps: 'triceps',
  lowerBack: 'lower-back',
  glutes: 'gluteal',
  hamstrings: 'hamstring',
};

const FRONT_REGIONS = new Set<MuscleRegion>([
  'chest',
  'shoulders',
  'biceps',
  'forearms',
  'abs',
  'quads',
  'calves',
]);

const BACK_REGIONS = new Set<MuscleRegion>([
  'forearms',
  'calves',
  'traps',
  'lats',
  'upperBack',
  'rearDelts',
  'triceps',
  'lowerBack',
  'glutes',
  'hamstrings',
]);

function sideData(
  muscles: Muscle[],
  side: 'front' | 'back',
  palette: DiagramColors
): ExtendedBodyPart[] {
  const allowed = side === 'front' ? FRONT_REGIONS : BACK_REGIONS;
  const roles = new Map<Slug, MuscleRole>();

  for (const muscle of muscles) {
    if (!allowed.has(muscle.region)) continue;
    const slug = SLUG_BY_REGION[muscle.region];
    if (roles.get(slug) === 'primary') continue;
    roles.set(slug, muscle.role);
  }

  return [...roles.entries()].map(([slug, role]) => {
    const fill = role === 'primary' ? palette.primary : palette.secondary;
    return {
      slug,
      styles: { fill, stroke: fill, strokeWidth: 0.5 },
    };
  });
}

type FigureProps = {
  side: 'front' | 'back';
  muscles: Muscle[];
  scale: number;
  palette: DiagramColors;
};

function Figure({ side, muscles, scale, palette }: FigureProps) {
  return (
    <View style={styles.figure}>
      <Body
        data={sideData(muscles, side, palette)}
        side={side}
        gender="male"
        scale={scale}
        border={palette.outline}
        defaultFill={palette.body}
        defaultStroke={palette.outline}
        // The library's viewBox is 1448 units tall; 0.6 would disappear at
        // the scale the diagram is drawn at. Six units is a hairline.
        defaultStrokeWidth={6}
      />
      <Text variant="eyebrow" align="center" style={styles.figureLabel}>
        {side === 'front' ? 'Front' : 'Back'}
      </Text>
    </View>
  );
}

function Legend({ color, outline, label }: { color: string; outline: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color, borderColor: outline }]} />
      <Text tone="textSecondary" style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

export type MuscleDiagramProps = {
  muscles: Muscle[];
  testID?: string;
};

/**
 * A clean front/back body map.
 *
 * Primary muscles take the skin's chart ink, supporting muscles its secondary
 * type, and the body uses the card surface, so the diagram belongs to the
 * active palette and still reads at a glance.
 */
export function MuscleDiagram({ muscles, testID = 'muscle-diagram' }: MuscleDiagramProps) {
  const { skin } = useSkin();
  const palette = diagramColors(skin);
  // The body-highlighter is fixed at 200pt wide per figure. Measure the card
  // and scale both figures to fit it, rather than hard-coding one phone width.
  const [frameWidth, setFrameWidth] = useState(320);
  const scale = Math.max(0.55, Math.min(0.82, (frameWidth - spacing.sm) / 400));

  const primary = muscles.filter((muscle) => muscle.role === 'primary').map((m) => m.label);
  const secondary = muscles
    .filter((muscle) => muscle.role === 'secondary')
    .map((m) => m.label);
  const label = [
    primary.length > 0 ? `Primary: ${primary.join(', ')}.` : null,
    secondary.length > 0 ? `Secondary: ${secondary.join(', ')}.` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <View
      testID={testID}
      style={styles.root}
      accessible
      accessibilityLabel={label || 'Body map'}>
      <View
        style={styles.figures}
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (width > 0 && width !== frameWidth) {
            setFrameWidth(width);
          }
        }}>
        <Figure side="front" muscles={muscles} scale={scale} palette={palette} />
        <Figure side="back" muscles={muscles} scale={scale} palette={palette} />
      </View>

      <View style={styles.legend}>
        <Legend color={palette.primary} outline={palette.primary} label="Primary" />
        <Legend color={palette.secondary} outline={palette.secondary} label="Secondary" />
        <Legend color={palette.body} outline={palette.outline} label="Not trained" />
      </View>
    </View>
  );
}

export type MuscleChipsProps = {
  muscles: Muscle[];
  testID?: string;
};

/** Compact role-aware tags for the muscles a workout or exercise uses. */
export function MuscleChips({ muscles, testID = 'muscle-chips' }: MuscleChipsProps) {
  const { skin } = useSkin();
  if (muscles.length === 0) {
    return null;
  }

  return (
    <View
      testID={testID}
      style={styles.chips}
      accessible
      accessibilityLabel={muscles
        .map((muscle) => `${muscle.label}, ${muscle.role}`)
        .join('. ')}>
      {muscles.map((muscle) => {
        const isPrimary = muscle.role === 'primary';
        return (
          <View
            key={muscle.region}
            style={[
              styles.chip,
              {
                backgroundColor: isPrimary ? skin.accent : skin.surface,
                borderColor: isPrimary ? skin.accent : skin.borderStrong,
              },
            ]}>
            <Text
              color={isPrimary ? skin.onAccent : skin.textSecondary}
              style={styles.chipLabel}>
              {muscle.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.sm,
  },
  figures: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  figure: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  figureLabel: {
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.2,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.base,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendSwatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  legendLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '500',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
