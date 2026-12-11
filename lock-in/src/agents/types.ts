/**
 * What an AI agent can read from LOCK IN. Built on the device from an allowlist of fields
 * (see share.ts): no name, email, journal text, photos, notes, keys or links.
 */
export interface AgentSnapshot {
  v: 1;
  updatedAt: string;
  /** The person's date when the snapshot was made. */
  today: string;
  program: { name: string; week?: number; totalWeeks: number } | null;
  todayPlan: PlannedSession[];
  /** Today and the next six days. */
  week: { date: string; sessions: { title: string; status: string }[] }[];
  /** Sessions done in the last 14 days, newest first. */
  recent: DoneSession[];
  /** Morning check-ins, last 14 days (scores 1–5). */
  readiness: { date: string; state?: string; sleep: number; energy: number; stress: number; soreness: number; motivation: number }[];
  /** Watch and strap numbers, last 14 days. */
  recovery: { date: string; recovery?: number; hrv?: number; restingHR?: number; sleepHours?: number; strain?: number }[];
  /** Journal mood 1–5 by day, only when the person turned mood sharing on. Never the writing. */
  mood?: { date: string; mood: number }[];
}

export interface PlannedSession {
  title: string;
  kind: string;
  durationMin: number;
  status: string;
  exercises: { name: string; sets?: number; reps?: string; load?: string; rest?: string }[];
}

export interface DoneSession {
  date: string;
  title: string;
  status: string;
  minutes?: number;
  topSets: { exercise: string; load: number; reps: number; rpe?: number }[];
}

export const SNAPSHOT_MAX_BYTES = 200_000;
