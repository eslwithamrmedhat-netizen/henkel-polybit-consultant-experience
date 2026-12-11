/**
 * JSON schemas for structured outputs (output_config.format). Every object lists all its
 * properties as required with additionalProperties: false; optional values are nullable.
 * Numeric ranges are not expressible here, so `expand.ts` clamps them.
 */
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const str = { type: 'string' } as const;
const int = { type: 'integer' } as const;
const bool = { type: 'boolean' } as const;
const nstr = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;
const nint = { anyOf: [{ type: 'integer' }, { type: 'null' }] } as const;

function obj(properties: Record<string, unknown>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}
const arr = (items: unknown) => ({ type: 'array', items });

export const BLUEPRINT_SCHEMA = obj({
  name: str,
  tagline: str,
  rationale: str,
  split: arr(
    obj({
      day: { type: 'string', enum: DAYS },
      title: str,
      focus: {
        type: 'string',
        enum: ['UPPER', 'LOWER', 'FULL', 'PUSH', 'PULL', 'LEGS', 'CONDITIONING', 'SKILL', 'RUN', 'RECOVERY', 'OFF'],
      },
    }),
  ),
  phases: arr(obj({ name: str, weeks: int, goal: str, progression: str, deloadLastWeek: bool })),
  principles: arr(obj({ title: str, body: str })),
  weeklyCheck: str,
  assessment: arr(obj({ file: str, findings: str, changes: str })),
});

const EXERCISE = obj({
  name: str,
  sets: int,
  reps: str,
  tempo: nstr,
  rpe: nstr,
  rest: nstr,
  load: nstr,
  notes: nstr,
  log: { type: 'string', enum: ['lift', 'reps', 'hold', 'distance', 'check'] },
});

const BLOCK = obj({
  label: str,
  title: str,
  kind: { type: 'string', enum: ['power', 'strength', 'hypertrophy', 'skill', 'accessory', 'core', 'conditioning', 'mobility'] },
  superset: bool,
  restSec: int,
  exercises: arr(EXERCISE),
});

const PIECE = obj({
  name: str,
  format: str,
  lines: arr(str),
  score: { type: 'string', enum: ['rounds_reps', 'time', 'total_reps', 'total_calories', 'none'] },
  capMin: nint,
  clock: { type: 'string', enum: ['countdown', 'fortime', 'intervals', 'stopwatch'] },
  seconds: nint,
  rounds: nint,
  workSec: nint,
  restSec: nint,
});

export const PHASE_SCHEMA = obj({
  days: arr(
    obj({
      day: { type: 'string', enum: DAYS },
      sessionName: str,
      durationMin: int,
      warmup: arr(obj({ name: str, dose: str })),
      blocks: arr(BLOCK),
      piece: { anyOf: [PIECE, { type: 'null' }] },
      coachNote: nstr,
    }),
  ),
  weeks: arr(obj({ week: int, name: str, intro: str, setsDelta: int, rpe: nstr, loadCue: nstr, deload: bool })),
});

/** Coaching notes on a measured form check (stills + numbers from the on-device pose model). */
export const FORM_NOTES_SCHEMA = obj({
  headline: str,
  assessment: str,
  keep: str,
  priorities: arr(obj({ title: str, evidence: str, cue: str, drill: str })),
  proTips: arr(obj({ title: str, body: str })),
  fromStills: arr(obj({ still: str, note: str })),
  load: str,
  caveats: str,
});

/** Technique notes for any sport: like the form notes, but "nextTime" in place of "load". */
export const TECHNIQUE_NOTES_SCHEMA = obj({
  headline: str,
  assessment: str,
  keep: str,
  priorities: arr(obj({ title: str, evidence: str, cue: str, drill: str })),
  proTips: arr(obj({ title: str, body: str })),
  fromStills: arr(obj({ still: str, note: str })),
  nextTime: str,
  caveats: str,
});

/** The Studio's AI grade: the final value of every slider, plus two short sentences. */
const num = { type: 'number' } as const;
export const GRADE_SCHEMA = obj({
  scene: str,
  exposure: num,
  contrast: num,
  highlights: num,
  shadows: num,
  whites: num,
  blacks: num,
  temp: num,
  tint: num,
  vibrance: num,
  saturation: num,
  sky: num,
  skin: num,
  sharpen: num,
  why: str,
});
