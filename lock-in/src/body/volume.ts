import { addDays, type ISODate } from '@/domain/dates';
import { todayISO } from '@/domain/schedule';
import { ALL_SESSIONS } from '@/program/program';
import type { Session } from '@/program/types';
import type { LockInState, SetLog } from '@/store/store';
import { musclesForExercise } from './exerciseMuscles';
import { MUSCLES, type MuscleKey } from './muscles';

/**
 * Sets that were done. The session screen ticks each set, so ticked sets are the record; numbers typed
 * into a set that was never ticked (or was unticked) don't count. Logs with no ticks at all (older or
 * imported data) fall back to any set with a load, reps or distance written in.
 */
export function doneSets(sets: SetLog[] = []): number {
  if (sets.some((s) => s.done !== undefined)) return sets.filter((s) => s.done === true).length;
  return sets.filter((s) => !!(s.load || s.reps || s.distance)).length;
}

/** Secondary muscles get half a set: the dataset and the rules list them generously. */
export const SECONDARY_WEIGHT = 0.5;

export interface MuscleVolume {
  from: ISODate;
  to: ISODate;
  /** Sets per muscle: a full set where it's a main muscle, half where it helps. */
  sets: Record<MuscleKey, number>;
  /** Last day each muscle was a main muscle in a logged set. */
  lastHit: Partial<Record<MuscleKey, ISODate>>;
  /** Logged strength exercises the map couldn't place, by name. */
  unmapped: string[];
  /** Logged sessions in the window. */
  sessions: number;
}

/** Gym sets logged from `from` to `to` (inclusive), by muscle. Extra activities are not counted. */
export function muscleVolume(state: LockInState, from: ISODate, to: ISODate): MuscleVolume {
  const sets = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<MuscleKey, number>;
  const lastHit: Partial<Record<MuscleKey, ISODate>> = {};
  const unmapped = new Set<string>();
  let sessions = 0;
  for (const { session } of ALL_SESSIONS) {
    const log = state.sessions[session.id];
    const date = log?.date;
    if (!log || !date || date < from || date > to) continue;
    let counted = false;
    for (const sec of session.sections) {
      for (const e of sec.exercises) {
        const n = doneSets(log.exercises[e.id]?.sets);
        if (!n) continue;
        counted = true;
        const hit = musclesForExercise(e);
        if (!hit) {
          if (['lift', 'load', 'reps', 'hold'].includes(e.log)) unmapped.add(e.name);
          continue;
        }
        for (const m of hit.primary) {
          sets[m] += n;
          if (!lastHit[m] || lastHit[m]! < date) lastHit[m] = date;
        }
        for (const m of hit.secondary) sets[m] += n * SECONDARY_WEIGHT;
      }
    }
    if (counted) sessions++;
  }
  return { from, to, sets, lastHit, unmapped: [...unmapped], sessions };
}

/** The last seven days up to today. */
export function weekVolume(state: LockInState, today = todayISO(state)) {
  return muscleVolume(state, addDays(today, -6), today);
}

/**
 * Shade steps for the map. Weekly set counts: 0, under 6, 6 to 11, 12 and up.
 * Rough bands only, so the map says "little / some / a lot", not a target.
 */
export function volumeLevel(sets: number): 0 | 1 | 2 | 3 {
  if (sets <= 0) return 0;
  if (sets < 6) return 1;
  if (sets < 12) return 2;
  return 3;
}

/** Muscles that were a main muscle today or yesterday (by calendar date). */
export function recentlyHit(v: MuscleVolume, today: ISODate): MuscleKey[] {
  const since = addDays(today, -1);
  return MUSCLES.filter((m) => (v.lastHit[m] ?? '') >= since);
}

/** Main and helper muscles a planned session works, from its strength exercises. */
export function sessionMuscles(session: Session): { main: MuscleKey[]; helpers: MuscleKey[] } {
  const main = new Set<MuscleKey>();
  const helpers = new Set<MuscleKey>();
  for (const sec of session.sections) {
    for (const e of sec.exercises) {
      const hit = musclesForExercise(e);
      if (!hit) continue;
      hit.primary.forEach((m) => main.add(m));
      hit.secondary.forEach((m) => helpers.add(m));
    }
  }
  return { main: MUSCLES.filter((m) => main.has(m)), helpers: MUSCLES.filter((m) => helpers.has(m) && !main.has(m)) };
}
