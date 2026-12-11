import type { LogType } from '@/program/types';
import type { MuscleKey } from './muscles';

export interface MuscleHit {
  primary: MuscleKey[];
  secondary: MuscleKey[];
}

/** Only these log types are strength sets; conditioning, distance, drills and checklists are not counted. */
export const COUNTED_LOGS: LogType[] = ['lift', 'load', 'reps', 'hold'];

type Rule = [RegExp, MuscleKey[], MuscleKey[]];

/**
 * Ordered: the first rule that matches wins, so specific names sit above general ones
 * ("rear-delt fly" before "fly", "leg curl" before "curl", "romanian deadlift" before "deadlift").
 * A name no rule matches is left out of the map instead of guessed.
 */
/**
 * Conditioning and names that mean different things in different gyms. These are never counted,
 * whatever log type they come with: "Row 500 m" is not a barbell row, a bare "kickback" can be
 * glutes or triceps.
 */
const NEVER: RegExp[] = [
  /\b(jump rope|skipping|double unders?|single unders?|rowing|easy row|row erg|ski ?erg|ski|bike|cycling|run|running|sprint|swim|burpee|stretch|stretching|mobility|foam roll)\b/,
  /\brow \d/,
  /^(cable |band )?kickbacks?$/,
];

const RULES: Rule[] = [
  // named before anything that shares a word with them ("Copenhagen plank", "muscle-up … high pull-up")
  [/\babductor\b/, ['glutes'], []],
  [/\b(adductor|copenhagen)\b/, ['adductors'], []],
  [/\bmuscle up\b/, ['upper-back'], ['biceps', 'triceps']],
  [/\b(wrist curl|wrist roller|grip trainer|gripper)\b/, ['forearms'], []],
  [/\blower back curl\b/, ['lower-back'], ['glutes']],
  [/\bcurl up\b/, ['abs'], ['obliques']],
  [/\bbiceps? curl\b/, ['biceps'], ['forearms']],
  [/\bchest dip\b/, ['chest', 'triceps'], ['shoulders']],
  [/\bcalf\b/, ['calves'], []],
  [/\bupright row\b/, ['shoulders', 'traps'], ['biceps']],
  [/\bstraight arm (pull|push)down\b|\bpushdown straight arm\b/, ['upper-back'], ['triceps']],
  [/\bhanging pike\b/, ['abs'], ['forearms']],
  // shoulders and upper back, small lifts
  [/\b(rear delt|rear fly|reverse fly|revers fly|reverse pec deck|face pull|pull apart)\b/, ['shoulders', 'upper-back'], ['traps']],
  [/\by( t)? raise\b/, ['shoulders', 'upper-back'], ['traps']],
  [/\blateral raise\b/, ['shoulders'], ['traps']],
  [/\b(pike|handstand)\b/, ['shoulders', 'triceps'], ['traps']],
  [/\bplanche\b/, ['shoulders', 'chest'], ['abs']],
  [/\bsupport hold\b/, ['triceps', 'shoulders'], ['chest']],
  // trunk
  [/\b(pallof|woodchop|rotational throw|oblique|side plank|suitcase)\b/, ['obliques'], ['abs']],
  [/\b(crunch|ab wheel|dead bug|hollow|plank|knee raise|leg raise|l sit|sit up|slam)\b/, ['abs'], ['obliques']],
  // hips and legs, small lifts
  [/\b(leg curl|hamstring curl|nordic)\b/, ['hamstrings'], ['calves']],
  [/\b(leg extension|sissy squat|spanish squat)\b/, ['quads'], []],
  [/\b(hip thrust|glute bridge|hip bridge|frog pump|glute kickback|donkey kickback)\b/, ['glutes'], ['hamstrings']],
  [/\bback extension\b/, ['lower-back', 'glutes'], ['hamstrings']],
  [/\b(good morning|hip hinge)\b/, ['hamstrings', 'lower-back'], ['glutes']],
  // hinges and Olympic lifts
  [/\b(romanian|rdl|stiff leg)/, ['hamstrings', 'glutes'], ['lower-back']],
  [/\b(clean|snatch|high pull)\b/, ['glutes', 'hamstrings', 'traps'], ['quads', 'shoulders']],
  [/\bswing\b/, ['glutes', 'hamstrings'], ['lower-back']],
  [/\bdeadlift\b/, ['glutes', 'hamstrings', 'lower-back'], ['quads', 'traps', 'forearms']],
  // jumps (when logged as reps)
  [/\bjump\b/, ['quads', 'glutes'], ['calves']],
  // squats and single-leg work
  [/\b(split squat|lunge|step up|pistol|cossack)\b/, ['quads', 'glutes'], ['adductors', 'hamstrings']],
  [/\b(squat|leg press|wall sit)\b/, ['quads', 'glutes'], ['adductors']],
  // pulling
  [/\bdead hang\b/, ['forearms'], ['upper-back']],
  [/\bpullover\b/, ['upper-back', 'chest'], ['triceps']],
  [/\b(pull up|chin up|pulldown|front lever|muscle up|scapular pull)\b/, ['upper-back'], ['biceps', 'forearms']],
  [/\brow\b/, ['upper-back'], ['biceps', 'shoulders']],
  // arms
  [/\bcurl\b/, ['biceps'], ['forearms']],
  [/\b(pushdown|skull crusher|triceps extension|overhead (dumbbell |cable )?extension|kickback|bench dip)\b/, ['triceps'], []],
  [/\bclose grip push up\b/, ['triceps', 'chest'], ['shoulders']],
  // pressing
  [/\b(push press|push jerk|split jerk)\b/, ['shoulders', 'triceps'], ['quads', 'glutes', 'traps']],
  [/\b(overhead press|shoulder press|arnold press|landmine press|single arm press|neutral grip (db |dumbbell )?press)\b/, ['shoulders', 'triceps'], ['chest', 'traps']],
  [/\b(fly|pec deck|chest pass)\b/, ['chest'], ['shoulders']],
  [/\b(bench press|chest press|floor press|incline (db |dumbbell )?(bench )?press|push up|dip)\b/, ['chest', 'triceps'], ['shoulders']],
];

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[‐-―\-_/]/g, ' ')
    .replace(/\bdb\b/g, 'dumbbell')
    .replace(/\bkb\b/g, 'kettlebell')
    .replace(/\bsa\b/g, 'single arm')
    .replace(/\bpushup\b/g, 'push up')
    .replace(/\bpullup\b/g, 'pull up')
    .replace(/\bchinup\b/g, 'chin up')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Muscles a named exercise trains, or undefined when the name isn't one we can place with confidence. */
export function musclesForName(name: string): MuscleHit | undefined {
  const n = normaliseName(name);
  if (NEVER.some((re) => re.test(n))) return undefined;
  for (const [re, primary, secondary] of RULES) {
    if (re.test(n)) return { primary, secondary: secondary.filter((m) => !primary.includes(m)) };
  }
  return undefined;
}

export function musclesForExercise(e: { name: string; log: LogType }): MuscleHit | undefined {
  if (!COUNTED_LOGS.includes(e.log)) return undefined;
  return musclesForName(e.name);
}
