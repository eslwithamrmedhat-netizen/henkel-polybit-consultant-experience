/**
 * Saved coach programs: ids, start dates and the Program each one expands to.
 * Kept free of store imports so the store can use it.
 */
import { addDays, nextMonday, type ISODate } from '@/domain/dates';
import type { Program } from '@/program/types';
import { expandPlan } from './expand';
import type { GeneratedPlan } from './types';

const cache = new Map<string, { plan: GeneratedPlan; program: Program }>();

/** The week-by-week Program for a saved plan (memoised per plan object). */
export function programFor(p: { id: string; plan: GeneratedPlan }): Program {
  const hit = cache.get(p.id);
  if (hit && hit.plan === p.plan) return hit.program;
  const program = expandPlan(p.plan, { idPrefix: p.id });
  cache.set(p.id, { plan: p.plan, program });
  return program;
}

/** Short unique id; session logs are keyed `${id}-w1-MON-am`, so no dashes inside. */
export function newProgramId(now = Date.now()): string {
  return `c${now.toString(36)}${Math.floor(Math.random() * 1296)
    .toString(36)
    .padStart(2, '0')}`;
}

/** Week 1 starts on a Monday: today if it is one, otherwise the next. */
export function firstMonday(today: ISODate): ISODate {
  return nextMonday(today);
}

/** Start choices: today, then the next Mondays (today counts once when it is a Monday). */
export function startOptions(today: ISODate, count = 4): ISODate[] {
  const mondays = mondayOptions(today, count);
  return mondays[0] === today ? mondays : [today, ...mondays.slice(0, count - 1)];
}

/** The Mondays someone can pick as a start: this one (if today is Monday) and the next few. */
export function mondayOptions(today: ISODate, count = 4): ISODate[] {
  const first = firstMonday(today);
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7));
}
