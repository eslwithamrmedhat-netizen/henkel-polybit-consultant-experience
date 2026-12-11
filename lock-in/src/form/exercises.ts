import type { ExerciseId, View } from './types';

export interface ExerciseSpec {
  id: ExerciseId;
  name: string;
  /** Point tracked as "the bar" (or the body, for bodyweight moves). */
  bar: 'shoulders' | 'wrists';
  /** Lifts that start at the top (squat, bench, push-up) lower first. */
  startsWith: 'eccentric' | 'concentric';
  /** Mean concentric velocity at a 1-rep max (minimum velocity threshold), m/s. */
  mvt: number;
  /** Camera angle that shows this lift best. */
  bestView: View;
  /** Smallest believable range of motion for one rep, metres. */
  minRom: number;
  /** Limbs that set the metre scale: ones square to the camera and level with the bar point. */
  scale?: 'legs' | 'arms';
  /** Main muscles, shown on the replay. */
  muscles: string;
  tips: string[];
}

/** Lifts whose rep counting, bar speed and checks have been tested against simulated sets. */
export const TESTED: ReadonlySet<ExerciseId> = new Set<ExerciseId>(['back_squat', 'front_squat', 'deadlift', 'pushup', 'ohp']);

/** Filming advice for every lift. */
export const FILMING_TIPS = [
  'Record at normal speed: slow-motion or time-lapse clips throw off the bar speed.',
  'Prop the phone up so it doesn’t move, at about hip height.',
  'Keep your whole body and the bar in frame for the whole set.',
  'Start just before the first rep and stop after the last one: under 60 seconds.',
  'Good light, and nobody walking between you and the camera.',
];

const SIDE_TIPS = [
  'Film from the side, about 3–4 m away, phone at hip height.',
  'Whole body in frame for the whole set, feet included.',
  'Landscape or portrait both work. Keep the phone still.',
];

export const EXERCISES: Record<ExerciseId, ExerciseSpec> = {
  back_squat: { id: 'back_squat', name: 'Back squat', muscles: 'quads · glutes', bar: 'shoulders', startsWith: 'eccentric', mvt: 0.3, bestView: 'side', minRom: 0.2, tips: [...SIDE_TIPS, 'A second clip from the front shows knees caving and shifting.'] },
  front_squat: { id: 'front_squat', name: 'Front squat', muscles: 'quads · upper back', bar: 'shoulders', startsWith: 'eccentric', mvt: 0.3, bestView: 'side', minRom: 0.2, tips: [...SIDE_TIPS, 'A second clip from the front shows knees caving and shifting.'] },
  deadlift: { id: 'deadlift', name: 'Deadlift', muscles: 'glutes · hamstrings · back', bar: 'wrists', startsWith: 'concentric', mvt: 0.15, bestView: 'side', minRom: 0.2, tips: SIDE_TIPS },
  rdl: { id: 'rdl', name: 'Romanian deadlift', muscles: 'hamstrings · glutes', bar: 'wrists', startsWith: 'eccentric', mvt: 0.3, bestView: 'side', minRom: 0.15, tips: SIDE_TIPS },
  bench: { id: 'bench', name: 'Bench press', muscles: 'chest · triceps', bar: 'wrists', startsWith: 'eccentric', mvt: 0.17, bestView: 'side', minRom: 0.12, tips: ['Film from the side at bench height, about 2–3 m away.', 'Bar, shoulders and elbows in frame all set.', 'Film from behind your head to check an uneven press.'] },
  ohp: { id: 'ohp', name: 'Overhead press', muscles: 'shoulders · triceps', bar: 'wrists', startsWith: 'concentric', mvt: 0.19, bestView: 'side', minRom: 0.2, tips: [...SIDE_TIPS, 'Leave room above your head for the lockout.'] },
  pullup: { id: 'pullup', name: 'Pull-up', muscles: 'lats · biceps', bar: 'shoulders', startsWith: 'concentric', mvt: 0.23, bestView: 'front', minRom: 0.2, tips: ['Film from the front or behind, bar and feet in frame.', 'Start the clip from a dead hang.'] },
  pushup: { id: 'pushup', name: 'Push-up', muscles: 'chest · triceps', bar: 'shoulders', startsWith: 'eccentric', mvt: 0.3, bestView: 'side', minRom: 0.1, scale: 'arms', tips: ['Film from the side at floor level, about 2 m away.', 'Head to heels in frame.'] },
  other: { id: 'other', name: 'Other lift', muscles: '', bar: 'wrists', startsWith: 'eccentric', mvt: 0.2, bestView: 'side', minRom: 0.12, tips: ['Film from the side, whole body in frame.', 'Reps and bar speed are measured; technique checks need one of the listed lifts.'] },
};

export const EXERCISE_LIST: ExerciseId[] = ['back_squat', 'front_squat', 'deadlift', 'rdl', 'bench', 'ohp', 'pullup', 'pushup', 'other'];

/** Best guess of the lift from a program exercise name (for "check form" links). */
export function exerciseFromName(name: string): ExerciseId | null {
  const n = name.toLowerCase();
  if (/front squat/.test(n)) return 'front_squat';
  if (/(back |box |pause |tempo )?squat/.test(n) && !/split|goblet|cossack|sissy|jump|hack|pistol|bulgarian/.test(n)) return 'back_squat';
  if (/romanian|rdl|stiff/.test(n)) return 'rdl';
  if (/deadlift/.test(n) && !/single|kettlebell/.test(n)) return 'deadlift';
  if (/bench/.test(n) && !/dip|row|jump|step/.test(n)) return 'bench';
  if (/overhead press|military|strict press|ohp/.test(n)) return 'ohp';
  if (/pull-?up|chin-?up/.test(n)) return 'pullup';
  if (/push-?up/.test(n)) return 'pushup';
  return null;
}
