/**
 * Program data model.
 *
 * Program → Block → Week → Day → Session → Section → Exercise
 *
 * Every prescription-bearing record carries `source`: the verbatim line(s)
 * from the source PDF. Structured fields (sets, reps, tempo, %…) are checked
 * against `source` by `validation.ts` (tests + the in-app Validation screen),
 * so the app can never silently drift from the program.
 */

export type DayCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

/** How an exercise is logged in the session player. */
export type LogType =
  | 'lift' // load + reps + RPE per set
  | 'load' // load + reps (power cleans, pulls)
  | 'reps' // reps per set (push-ups, pull-ups)
  | 'distance' // optional distance per set (broad jump)
  | 'hold' // timed hold — done per set
  | 'check'; // done per set only

export type KpiId =
  | 'deadlift'
  | 'pullup'
  | 'frontsquat'
  | 'bench'
  | 'clean'
  | 'row2k'
  | 'hsw'
  | 'rowsplit'
  | 'ski'
  | 'broadjump'
  | 'du';

export type ScoreType =
  | 'rounds_reps'
  | 'slowest_round'
  | 'total_reps'
  | 'total_calories'
  | 'time'
  | 'time_split' // 2k row: time + average split
  | 'none';

export type SectionType = 'warmup' | 'power' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'skill' | 'piece';

export type RetestId = 'overhead' | 'quad' | 'engine';

export interface Exercise {
  id: string;
  /** "A1", "B2", "C", "★" — as printed. */
  label?: string;
  name: string;
  /** Stable key for comparing performance across weeks (same movement). */
  key: string;
  sets?: number;
  /** Rep prescription as printed: "10–12", "8/arm", "20s/side", "AMRAP-2", "6/4/2 × 2". */
  reps?: string;
  /** Per-set reps when the line prescribes a wave ("6/4/2 × 2" → 6,4,2,6,4,2). */
  repScheme?: string[];
  tempo?: string;
  percentage?: string;
  rpe?: string;
  rest?: string;
  /** Load cue as printed: "+ load vs W1", "light", "bodyweight". */
  load?: string;
  notes?: string;
  log: LogType;
  power?: boolean;
  kpi?: KpiId;
  retest?: RetestId;
  substitution?: string;
  stopRule?: string;
  /** Verbatim PDF line this record was built from. */
  source: string;
}

export interface Section {
  id: string;
  type: SectionType;
  /** Heading as printed, e.g. "A — Main lift + helper superset (15 min)". */
  title: string;
  durationMin?: number;
  superset?: boolean;
  /** Rest between pairs/rounds as printed ("60s between pairs"). */
  restNote?: string;
  /** Rest the in-app timer uses after a full pass of the superset, seconds. */
  restSec?: number;
  /** "→" chained finisher movements (C). */
  chained?: boolean;
  exercises: Exercise[];
  /** Free text when the section has no exercises ("None this block — …"). */
  text?: string;
  source: string;
}

export interface WarmupItem {
  id: string;
  name: string;
  dose: string;
}

export interface WarmupTrack {
  id: 'overhead' | 'quad' | 'glute' | 'glute-short';
  name: string;
  minutes?: number;
  days: string;
  items: WarmupItem[];
  source: string;
}

export interface Warmup {
  /** Tracks referenced (in order). */
  tracks: WarmupTrack['id'][];
  /** Extra items the session adds (e.g. "10 easy push-ups"). */
  extras: WarmupItem[];
  source: string;
}

export type ClockSpec =
  | { type: 'countdown'; seconds: number }
  | { type: 'fortime'; capSec?: number }
  | { type: 'intervals'; rounds: number; workSec: number; restSec: number; restLabel?: string }
  | { type: 'stopwatch' };

export interface Workout {
  id: string;
  /** Workout name as printed (without quotes), e.g. "FOUR-WAY". */
  name: string;
  /** Format as printed, e.g. "20-min AMRAP". */
  format: string;
  scoreType: ScoreType;
  /** Score label as printed, e.g. "SCORE: rounds + reps". */
  scoreLabel: string;
  capMin?: number;
  lines: string[];
  substitution?: string;
  note?: string;
  /** Target from the PDF only (e.g. "Should land 42–48 min"). */
  target?: string;
  /** Additional split-out score the PDF asks for ("log Jerry alone too"). */
  secondaryScore?: { id: string; label: string; scoreType: ScoreType };
  /** Number of windows/rounds used when entering the score. */
  scoreParts?: number;
  clock: ClockSpec;
  benchmark: boolean;
  source: string;
}

export interface Skill {
  id: string;
  name: string;
  minutes?: number;
  description: string;
  /** What the PDF says to log, e.g. "Log your best unbroken distance." */
  logPrompt?: string;
  /** How the skill result is entered. */
  logFields?: { id: string; label: string; unit?: string; kind: 'number' | 'split' | 'text' }[];
  kpi?: KpiId;
  hsw?: boolean;
  source: string;
}

export type SessionKind = 'lift' | 'night' | 'long';

export interface Session {
  id: string;
  kind: SessionKind;
  slot: 'AM' | 'PM';
  /** Header as printed ("LIFT · 40 MIN", "NIGHT SESSION · GYMNASTICS-LED · ~30 MIN (8 skill + 20 piece)"). */
  header: string;
  /** Short display name ("UPPER · PUSH", "GYMNASTICS", "THE YARD"). */
  shortName: string;
  durationMin: number;
  /** Long-day flavor as printed ("Sled & carry flavor · no running"). */
  flavor?: string;
  warmup: Warmup;
  sections: Section[];
  skill?: Skill;
  workout?: Workout;
  /** Coach notes printed beneath the session (italic in the PDF). */
  coachNote?: string;
  /** Stop rules that apply in this session. */
  stopRules: StopRuleId[];
  retest?: RetestId;
  deload?: boolean;
}

export type StopRuleId = 'quad' | 'hsw';

export interface StopRule {
  id: StopRuleId;
  title: string;
  /** Pain threshold — above this value the rule fires. */
  threshold: number;
  area: string;
  action: string;
  source: string;
}

export interface Day {
  id: string;
  code: DayCode;
  /** 1–7, Monday = 1. */
  index: number;
  /** "UPPER · Push", "LOWER · Hinge", "LONG DAY", "OFF". */
  title: string;
  /** Block 1 uses UPPER/LOWER/LONG/OFF; coach-generated programs use the rest too. */
  focus: 'UPPER' | 'LOWER' | 'LONG' | 'OFF' | 'FULL' | 'CONDITIONING' | 'SKILL' | 'RUN' | 'RECOVERY';
  pattern?: 'Push' | 'Pull' | 'Hinge' | 'Squat';
  sessions: Session[];
}

export interface Week {
  number: number;
  name: string;
  deload?: boolean;
  intro?: string;
  days: Day[];
}

export interface Rule {
  id: string;
  title: string;
  body: string;
}

export interface DecisionRule {
  id: 'overhead' | 'quad' | 'engine' | 'running' | 'preview';
  title: string;
  body: string;
}

export interface Block {
  number: number;
  name: string;
  subtitle?: string;
  weekNumbers: number[];
  status: 'loaded' | 'locked';
  weekNames?: Record<number, string>;
  principles: Rule[];
  warmupTracks: WarmupTrack[];
  stopRules: StopRule[];
  atAGlance: { day: string; aLift: string; power: string; engine: string }[];
  decisionRules: DecisionRule[];
  weeks: Week[];
}

export interface Program {
  id: string;
  name: string;
  totalWeeks: number;
  blocks: Block[];
}
