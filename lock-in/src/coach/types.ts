/**
 * AI coach — program generator.
 *
 * Flow: the athlete answers a short intake (CoachAnswers) and writes a free prompt.
 * Generation happens in two steps so every request stays small and fast:
 *   1. Blueprint — the split (Mon–Sun), the phases and the coaching principles.
 *   2. PhasePlan — one per phase, generated in parallel: the training week for that
 *      phase plus how each week of the phase progresses (sets, effort, deload).
 * `expand.ts` turns Blueprint + PhasePlans into a normal app Program, so the session
 * player, calendar, logging and XP all work on it unchanged.
 */
import type { DayCode } from '@/program/types';

export type Style = 'hypertrophy' | 'strength' | 'calisthenics' | 'crossfit' | 'hybrid' | 'running' | 'combat' | 'sport' | 'fatloss' | 'mobility';

export type Level = 'beginner' | 'intermediate' | 'advanced';

export type Equipment = 'full_gym' | 'home_gym' | 'dumbbells' | 'bodyweight' | 'park' | 'box';

export type Limit = 'shoulder' | 'lower_back' | 'knee' | 'wrist' | 'hip' | 'elbow' | 'ankle';

export interface CoachAnswers {
  style: Style;
  goal: string;
  level: Level;
  /** Training days per week, 2–6. */
  days: number;
  /** Minutes per session. */
  minutes: number;
  /** Days the athlete prefers to train (may be empty = coach decides). */
  preferredDays: DayCode[];
  equipment: Equipment;
  /** Program length in weeks. */
  weeks: number;
  limits: Limit[];
  /** Extra detail about injuries or limitations. */
  limitNote: string;
  /** Other sport done during the week, e.g. "padel Wed + Sat". */
  otherSports: string;
  /** Free prompt to the coach. */
  prompt: string;
  /** 'upload': the attached file IS the program; the coach transcribes it instead of designing one. */
  from?: 'upload';
}

/**
 * A photo or document the athlete gives the coach to assess (physique photos, body scans,
 * blood work, physio reports, an old program). Kept on the device; sent to Claude only
 * with the blueprint request.
 */
export interface CoachFile {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'text';
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'application/pdf' | 'text/plain';
  /** Base64 for images and PDFs, plain text for text files. */
  data: string;
  /** What the athlete says it is, e.g. "front photo, today" or "blood test, May". */
  note: string;
  /** Size of `data` in bytes as sent. */
  bytes: number;
}

/** What the coach took from one attached file. */
export interface FileAssessment {
  file: string;
  /** What the coach sees or reads in it. */
  findings: string;
  /** How the program changed because of it. */
  changes: string;
}

/* ───────────── model output: step 1 ───────────── */

export type Focus = 'UPPER' | 'LOWER' | 'FULL' | 'PUSH' | 'PULL' | 'LEGS' | 'CONDITIONING' | 'SKILL' | 'RUN' | 'RECOVERY' | 'OFF';

export interface SplitDay {
  day: DayCode;
  /** "Upper — Push", "Engine", "Long run", "Rest". */
  title: string;
  focus: Focus;
}

export interface PhaseOutline {
  name: string;
  weeks: number;
  goal: string;
  /** How load / volume moves week to week in this phase. */
  progression: string;
  /** Last week of the phase is a deload. */
  deloadLastWeek: boolean;
}

export interface Blueprint {
  name: string;
  /** One line under the name. */
  tagline: string;
  /** Why this program, in the coach's voice (2–4 sentences). */
  rationale: string;
  split: SplitDay[];
  phases: PhaseOutline[];
  principles: { title: string; body: string }[];
  /** What to check each week to know it is working. */
  weeklyCheck: string;
  /** One entry per attached file. Missing on programs made before files existed. */
  assessment?: FileAssessment[];
}

/* ───────────── model output: step 2 ───────────── */

export type LogKind = 'lift' | 'reps' | 'hold' | 'distance' | 'check';

export interface PlanExercise {
  name: string;
  sets: number;
  /** "8–10", "5", "AMRAP", "30s", "400m", "10/side". */
  reps: string;
  tempo: string | null;
  rpe: string | null;
  rest: string | null;
  /** Load cue: "70% 1RM", "bodyweight", "+2.5kg vs last week". */
  load: string | null;
  notes: string | null;
  log: LogKind;
}

export type BlockKind = 'power' | 'strength' | 'hypertrophy' | 'skill' | 'accessory' | 'core' | 'conditioning' | 'mobility';

export interface PlanBlock {
  /** "A", "B", "C" … */
  label: string;
  title: string;
  kind: BlockKind;
  superset: boolean;
  /** Rest after a set (or a full pass of a superset), seconds. */
  restSec: number;
  exercises: PlanExercise[];
}

export type PieceScore = 'rounds_reps' | 'time' | 'total_reps' | 'total_calories' | 'none';

export interface PlanPiece {
  name: string;
  /** "12-min AMRAP", "For time", "EMOM 10", "5 × 3 min / 1 min". */
  format: string;
  lines: string[];
  score: PieceScore;
  capMin: number | null;
  clock: 'countdown' | 'fortime' | 'intervals' | 'stopwatch';
  /** Countdown length / time cap, seconds (countdown, fortime). */
  seconds: number | null;
  /** Intervals only. */
  rounds: number | null;
  workSec: number | null;
  restSec: number | null;
}

export interface PlanDay {
  day: DayCode;
  sessionName: string;
  durationMin: number;
  warmup: { name: string; dose: string }[];
  blocks: PlanBlock[];
  piece: PlanPiece | null;
  coachNote: string | null;
}

export interface WeekTweak {
  /** 1-based week inside the phase. */
  week: number;
  name: string;
  intro: string;
  /** Sets added to (or removed from) every working exercise. */
  setsDelta: number;
  /** Overrides the RPE of exercises that carry one. */
  rpe: string | null;
  /** Appended to the load cue of loaded lifts ("+2.5–5% vs last week"). */
  loadCue: string | null;
  deload: boolean;
}

export interface PhasePlan {
  days: PlanDay[];
  weeks: WeekTweak[];
}

/* ───────────── saved program ───────────── */

export type CoachSource = 'ai' | 'engine';

export interface GeneratedPlan {
  blueprint: Blueprint;
  phases: PhasePlan[];
  source: CoachSource;
}
