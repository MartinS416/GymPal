/**
 * Injury-aware exercise warnings.
 *
 * The profile stores which common areas the user has injured. This module is
 * the single place that decides which movements may put extra strain on those
 * areas, so every list in the app labels an exercise the same way.
 *
 * The flags are deliberately conservative and educational: they point out
 * movements worth thinking about, not movements a clinician has forbidden.
 */

export const INJURY_AREAS = [
  'shoulders',
  'lowerBack',
  'knees',
  'hips',
  'wrists',
  'elbows',
] as const;

export type InjuryArea = (typeof INJURY_AREAS)[number];

export type InjuryDefinition = {
  id: InjuryArea;
  /** Shown in the onboarding picker. */
  label: string;
  /** Lower-case noun used in a sentence: "may strain your shoulders". */
  phrase: string;
  /** What the area usually affects, shown under the label. */
  hint: string;
};

export const INJURY_DEFINITIONS: readonly InjuryDefinition[] = [
  {
    id: 'shoulders',
    label: 'Shoulders',
    phrase: 'shoulders',
    hint: 'Overhead pressing and raises',
  },
  {
    id: 'lowerBack',
    label: 'Lower back',
    phrase: 'lower back',
    hint: 'Heavy hinges and bent-over rows',
  },
  {
    id: 'knees',
    label: 'Knees',
    phrase: 'knees',
    hint: 'Squats, lunges and leg press',
  },
  {
    id: 'hips',
    label: 'Hips',
    phrase: 'hips',
    hint: 'Hinging and deep squatting',
  },
  {
    id: 'wrists',
    label: 'Wrists',
    phrase: 'wrists',
    hint: 'Pressing and front-rack holds',
  },
  {
    id: 'elbows',
    label: 'Elbows',
    phrase: 'elbows',
    hint: 'Curls, extensions and close-grip pressing',
  },
];

const DEFINITION_BY_ID = new Map<InjuryArea, InjuryDefinition>(
  INJURY_DEFINITIONS.map((definition) => [definition.id, definition])
);

export function isInjuryArea(value: unknown): value is InjuryArea {
  return typeof value === 'string' && INJURY_AREAS.includes(value as InjuryArea);
}

/**
 * Deduplicates and orders stored values.
 *
 * Anything unknown is dropped, so a profile written by a newer app version
 * cannot break an older one.
 */
export function normalizeInjuries(values: readonly unknown[]): InjuryArea[] {
  const selected = new Set(values.filter(isInjuryArea));
  return INJURY_AREAS.filter((area) => selected.has(area));
}

export function injuryDefinition(area: InjuryArea): InjuryDefinition {
  return DEFINITION_BY_ID.get(area) ?? INJURY_DEFINITIONS[0];
}

/**
 * A short, human summary of the selected areas for Settings, e.g.
 * "Shoulders and knees" or "None selected".
 */
export function injurySelectionLabel(areas: readonly InjuryArea[]): string {
  const labels = normalizeInjuries(areas).map(
    (area) => injuryDefinition(area).label
  );
  if (labels.length === 0) {
    return 'None selected';
  }
  const [first, ...rest] = labels;
  const tail = rest.map((label) => label.toLowerCase());
  if (tail.length === 0) {
    return first;
  }
  if (tail.length === 1) {
    return `${first} and ${tail[0]}`;
  }
  return `${first}, ${tail.slice(0, -1).join(', ')} and ${tail[tail.length - 1]}`;
}

/** Reads the JSON column, tolerating anything malformed. */
export function injuriesFromJson(value: string | null | undefined): InjuryArea[] {
  if (!value) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? normalizeInjuries(parsed) : [];
  } catch {
    return [];
  }
}

/** The profile fields that decide whether injury messages appear. */
export type InjuryPreferences = {
  injuries: readonly InjuryArea[];
  /** When false the areas are kept, but no messages are shown. */
  injuryWarnings: boolean;
};

/**
 * The areas whose messages should be shown.
 *
 * Turning injury messages off does not clear the selection: the profile keeps
 * the areas, so turning them back on restores every warning.
 */
export function enabledInjuries(
  profile: InjuryPreferences | null | undefined
): InjuryArea[] {
  // Only an explicit off hides the messages. A profile written before the
  // preference existed falls back to the database default, which is on.
  if (!profile || profile.injuryWarnings === false) {
    return [];
  }
  return normalizeInjuries(profile.injuries);
}

type RiskMap = Partial<Record<InjuryArea, string>>;

/**
 * Risks for the built-in library, by normalised exercise name.
 *
 * Each reason is shown to assistive technology, and gives the visual warning
 * a concrete explanation instead of a generic "may hurt" label.
 */
const EXERCISE_RISKS: Record<string, RiskMap> = {
  'back squat': {
    lowerBack: 'A loaded bar compresses the lower back.',
    knees: 'The squat bends the knees under load.',
    hips: 'Deep squatting puts load through the hips.',
  },
  deadlift: {
    lowerBack: 'Heavy hinging loads the lower back.',
    hips: 'A heavy hip hinge puts load through the hips.',
  },
  'front squat': {
    lowerBack: 'Front-loaded squats still load the trunk.',
    knees: 'The squat bends the knees under load.',
    hips: 'Deep squatting puts load through the hips.',
    wrists: 'The front rack bends the wrists back.',
  },
  'leg press': {
    knees: 'A deep knee bend under load.',
    hips: 'Deep hip flexion under load.',
  },
  'romanian deadlift': {
    lowerBack: 'The hinge under load stresses the lower back.',
    hips: 'Hip hinging under load.',
  },
  'lying leg curl': {
    knees: 'The pad pulls from behind the knee.',
  },
  'walking lunge': {
    knees: 'The front knee takes the load.',
    hips: 'Lunging loads the hip.',
  },
  'hip thrust': {
    hips: 'The hips drive the load.',
    lowerBack: 'The lower back braces while the hips drive.',
  },
  'goblet squat': {
    knees: 'Squatting under load bends the knees.',
    hips: 'Deep squatting loads the hips.',
  },
  'bench press': {
    shoulders: 'The shoulder is loaded in a stretched position.',
    wrists: 'The bar sits in a bent-back wrist.',
  },
  'incline bench press': {
    shoulders: 'The incline loads the front of the shoulder.',
    wrists: 'The bar sits in a bent-back wrist.',
  },
  'dumbbell bench press': {
    shoulders: 'Dumbbells allow a deeper shoulder stretch.',
    wrists: 'Pressing loads the wrists.',
  },
  'push-up': {
    shoulders: 'The bottom position stretches the shoulder.',
    wrists: 'The wrist is bent back under body weight.',
  },
  'cable fly': {
    shoulders: 'The stretched position loads the shoulder.',
  },
  'overhead press': {
    shoulders: 'Pressing overhead loads the shoulder.',
    wrists: 'The bar sits in a bent-back wrist.',
  },
  'seated dumbbell press': {
    shoulders: 'Pressing overhead loads the shoulder.',
    wrists: 'Pressing loads the wrists.',
  },
  'lateral raise': {
    shoulders: 'Raising the arm out to the side can pinch the shoulder.',
  },
  'upright row': {
    shoulders: 'The internal rotation can aggravate the shoulder.',
    elbows: 'Pulling high bends the elbow under load.',
  },
  'pull-up': {
    shoulders: 'A dead hang stretches the shoulder.',
    elbows: 'Pulling bends the elbow under load.',
  },
  'lat pulldown': {
    shoulders: 'Pulling from overhead loads the shoulder.',
  },
  'barbell row': {
    lowerBack: 'The bent-over position loads the lower back.',
  },
  'dumbbell row': {
    lowerBack: 'Bracing in the bent-over position loads the lower back.',
  },
  'straight-arm pulldown': {
    shoulders: 'A straight arm under load stresses the shoulder.',
  },
  'barbell curl': {
    wrists: 'The bar fixes the wrists in place.',
    elbows: 'Curls bend the elbow under load.',
  },
  'dumbbell hammer curl': {
    elbows: 'Curls bend the elbow under load.',
  },
  'preacher curl': {
    elbows: 'The pad isolates the elbow under load.',
  },
  'triceps pushdown': {
    elbows: 'Extending the elbow under load.',
  },
  'skull crusher': {
    elbows: 'The elbow extends under load.',
    wrists: 'The weight is held over the wrists.',
  },
  'close-grip bench press': {
    shoulders: 'The shoulder is loaded even with a close grip.',
    wrists: 'The narrow grip loads the wrists.',
    elbows: 'The close grip loads the elbow.',
  },
  plank: {
    shoulders: 'Holding the plank loads the shoulder.',
    lowerBack: 'Bracing in the plank loads the lower back.',
  },
  'hanging leg raise': {
    shoulders: 'Hanging stretches the shoulder.',
  },
  'dumbbell shrug': {
    shoulders: 'Shrugging loads the shoulder girdle.',
  },
  dip: {
    shoulders: 'The bottom position stretches the shoulder.',
    elbows: 'Dips bend the elbow deeply under load.',
  },
};

/**
 * Coarser risks for movements the user has written themselves, based on the
 * muscle group they chose.
 */
const GROUP_RISKS: Record<string, RiskMap> = {
  chest: {
    shoulders: 'Chest pressing loads the shoulder.',
    wrists: 'Pressing loads the wrists.',
  },
  shoulders: {
    shoulders: 'Shoulder work loads the injured area.',
  },
  'rear delts': {
    shoulders: 'Rear-delt work loads the shoulder.',
  },
  back: {
    lowerBack: 'Bracing and rowing load the lower back.',
    shoulders: 'Pulling can load the shoulder.',
  },
  'lower back': {
    lowerBack: 'Lower-back work loads the injured area.',
  },
  'upper back': {
    lowerBack: 'Bracing and rowing load the lower back.',
    shoulders: 'Pulling can load the shoulder.',
  },
  'lower body': {
    knees: 'Lower-body work bends the knees under load.',
    hips: 'Lower-body work loads the hips.',
    lowerBack: 'Lower-body work can load the lower back.',
  },
  'full body': {
    shoulders: 'Full-body work can load the shoulder.',
    lowerBack: 'Full-body work can load the lower back.',
    knees: 'Full-body work bends the knees under load.',
    hips: 'Full-body work loads the hips.',
  },
  'upper body': {
    shoulders: 'Upper-body work can load the shoulder.',
    lowerBack: 'Bracing upper-body work can load the lower back.',
    wrists: 'Pressing and curling load the wrists.',
    elbows: 'Upper-body work bends the elbows under load.',
  },
  arms: {
    wrists: 'Arm work loads the wrists.',
    elbows: 'Arm work bends the elbows under load.',
  },
  push: {
    shoulders: 'Pushing loads the shoulder.',
    wrists: 'Pressing loads the wrists.',
    elbows: 'Pressing bends the elbows under load.',
  },
  pull: {
    shoulders: 'Pulling can load the shoulder.',
    lowerBack: 'Bracing a pull can load the lower back.',
    elbows: 'Pulling bends the elbows under load.',
  },
  lats: {
    shoulders: 'Pulling from overhead can load the shoulder.',
  },
  biceps: {
    elbows: 'Curls bend the elbow under load.',
    wrists: 'Curls load the wrists.',
  },
  triceps: {
    elbows: 'Extensions bend the elbow under load.',
    wrists: 'Extensions load the wrists.',
  },
  forearms: {
    wrists: 'Grip work loads the wrists.',
    elbows: 'Grip work can load the elbow.',
  },
  quads: {
    knees: 'Knee extension under load.',
    hips: 'Deep knee bends also load the hips.',
  },
  hamstrings: {
    lowerBack: 'Hinging loads the lower back.',
    hips: 'Hinging loads the hips.',
  },
  glutes: {
    hips: 'Hip extension under load.',
  },
  posterior: {
    lowerBack: 'Hinging loads the lower back.',
    hips: 'Hinging loads the hips.',
  },
  core: {
    lowerBack: 'Bracing can load the lower back.',
  },
  traps: {
    shoulders: 'Shrugging loads the shoulder girdle.',
  },
  legs: {
    knees: 'Leg work bends the knees under load.',
    hips: 'Leg work loads the hips.',
  },
};

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Matches names and groups regardless of spaces, hyphens or underscores.
 * Custom exercises are free text, so "Lower back", "lower-back" and
 * "lower_back" all need the same rules.
 */
function normalizeKey(value: string): string {
  return normalize(value).replace(/[\s_-]+/g, '');
}

const EXERCISE_RISKS_BY_KEY = new Map(
  Object.entries(EXERCISE_RISKS).map(([name, risks]) => [normalizeKey(name), risks])
);

const GROUP_RISKS_BY_KEY = new Map(
  Object.entries(GROUP_RISKS).map(([group, risks]) => [normalizeKey(group), risks])
);

export type StrainRisk = {
  area: InjuryArea;
  /** A one-line explanation for assistive technology. */
  reason: string;
};

/**
 * The selected injuries an exercise may strain, in the picker's order.
 *
 * Built-in movements use their specific rules. A custom movement falls back to
 * the broader muscle-group rules.
 */
export function strainRisksForExercise(
  exercise: { name: string; muscleGroup: string },
  injuries: readonly InjuryArea[]
): StrainRisk[] {
  const selected = normalizeInjuries(injuries);
  if (selected.length === 0) {
    return [];
  }

  const risks =
    EXERCISE_RISKS_BY_KEY.get(normalizeKey(exercise.name)) ??
    GROUP_RISKS_BY_KEY.get(normalizeKey(exercise.muscleGroup)) ??
    {};

  return selected.flatMap((area) => {
    const reason = risks[area];
    return reason ? [{ area, reason }] : [];
  });
}

export function strainAreasForExercise(
  exercise: { name: string; muscleGroup: string },
  injuries: readonly InjuryArea[]
): InjuryArea[] {
  return strainRisksForExercise(exercise, injuries).map((risk) => risk.area);
}

export type StrainSummary = {
  areas: InjuryArea[];
  /** How many exercises in the list carry at least one warning. */
  exerciseCount: number;
};

/** The combined warning for a workout: unique areas plus affected exercises. */
export function strainSummaryForExercises(
  exercises: readonly { name: string; muscleGroup: string }[],
  injuries: readonly InjuryArea[]
): StrainSummary {
  const selected = normalizeInjuries(injuries);
  if (selected.length === 0) {
    return { areas: [], exerciseCount: 0 };
  }

  const areas = new Set<InjuryArea>();
  let exerciseCount = 0;

  for (const exercise of exercises) {
    const risks = strainRisksForExercise(exercise, selected);
    if (risks.length > 0) {
      exerciseCount += 1;
      risks.forEach((risk) => areas.add(risk.area));
    }
  }

  return {
    areas: INJURY_AREAS.filter((area) => areas.has(area)),
    exerciseCount,
  };
}

function joinPhrases(
  areas: readonly InjuryArea[],
  conjunction: 'and' | 'or'
): string {
  const phrases = normalizeInjuries(areas).map(
    (area) => injuryDefinition(area).phrase
  );
  if (phrases.length <= 1) {
    return phrases[0] ?? '';
  }
  return `${phrases.slice(0, -1).join(', ')} ${conjunction} ${phrases[phrases.length - 1]}`;
}

/**
 * "May strain shoulders" for one exercise, or
 * "2 exercises may strain shoulders or knees" for a workout.
 *
 * A workout summary counts exercises, not area pairings: two exercises could
 * strain one area each, so joining their areas with "and" would wrongly imply
 * both exercises strain both areas. A single exercise can strain more than one
 * area at once, so its warnings keep "and" (and so does a one-exercise
 * summary, where there is no ambiguity).
 */
export function strainWarningText(
  areas: readonly InjuryArea[],
  exerciseCount?: number
): string {
  const conjunction = exerciseCount === undefined || exerciseCount === 1 ? 'and' : 'or';
  const phrase = joinPhrases(areas, conjunction);
  if (!phrase) {
    return '';
  }
  if (exerciseCount === undefined) {
    return `May strain ${phrase}`;
  }
  return `${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'} may strain ${phrase}`;
}
