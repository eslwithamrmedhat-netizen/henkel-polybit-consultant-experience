/**
 * One muscle vocabulary for the whole app: the exercise library, the name rules and the body map
 * all speak in these keys. `MUSCLE_SLUGS` says which outline shapes light up for each key.
 */
export const MUSCLES = [
  'chest',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'traps',
  'upper-back',
  'lower-back',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
  'neck',
] as const;

export type MuscleKey = (typeof MUSCLES)[number];

export const MUSCLE_LABEL: Record<MuscleKey, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms and grip',
  abs: 'Abs',
  obliques: 'Obliques',
  traps: 'Traps',
  'upper-back': 'Upper back and lats',
  'lower-back': 'Lower back',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  adductors: 'Adductors',
  calves: 'Calves',
  neck: 'Neck',
};

/** Outline shapes (see src/body/outlines.ts) drawn for each muscle. */
export const MUSCLE_SLUGS: Record<MuscleKey, string[]> = {
  chest: ['chest'],
  shoulders: ['deltoids'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  abs: ['abs'],
  obliques: ['obliques'],
  traps: ['trapezius'],
  // MuscleMap carves the rotator cuff out of the upper back and lights it with the upper back.
  'upper-back': ['upper-back', 'rotator-cuff'],
  'lower-back': ['lower-back'],
  glutes: ['gluteal'],
  quads: ['quadriceps'],
  hamstrings: ['hamstring'],
  adductors: ['adductors'],
  calves: ['calves'],
  neck: ['neck'],
};

/** Shapes that are part of the figure but not a muscle we count: always drawn plain. */
export const NOT_COUNTED = ['hair', 'head', 'hands', 'feet', 'knees', 'ankles', 'tibialis'];

const BY_SLUG: Record<string, MuscleKey> = Object.fromEntries(
  MUSCLES.flatMap((m) => MUSCLE_SLUGS[m].map((s) => [s, m] as const)),
);

export const muscleForSlug = (slug: string): MuscleKey | undefined => BY_SLUG[slug];

export const isMuscle = (k: string): k is MuscleKey => (MUSCLES as readonly string[]).includes(k);
