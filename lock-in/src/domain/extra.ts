/**
 * Kickboxing / football on top of the program.
 *
 * What gets calculated:
 *  - Training load (session-RPE: minutes × RPE, in arbitrary units) — program sessions use an estimate.
 *  - Extra energy: the watch's calories when Apple Health has them, otherwise
 *    MET × body mass × hours (net of resting), METs from the Compendium of Physical Activities.
 *  - What that means for fuel in a maintenance block ("eat more, not less").
 *  - How it sits against the program's own recovery rules — guidance only; the prescription never changes.
 *
 * Extra sport earns no XP and doesn't touch consistency or the streak.
 */
import { ALL_SESSIONS, getWeek } from '@/program/program';
import type { ExtraActivity, LockInState, Sport } from '@/store/store';
import { addDays, type ISODate } from './dates';
import { num } from './metrics';
import { plannedDate, sessionsOn, weekOf, type SessionRef } from './schedule';

export interface SportKind {
  id: string;
  label: string;
  met: number;
  rpe: number;
  /** high-intensity / contact — counted in tomorrow's readiness */
  hard?: boolean;
}

export const SPORTS: Record<Sport, { label: string; kinds: SportKind[]; legs: boolean; shoulders: boolean }> = {
  kickboxing: {
    label: 'KICKBOXING',
    legs: false,
    shoulders: true,
    kinds: [
      { id: 'technique', label: 'Technique / drills', met: 5.3, rpe: 5 },
      { id: 'pads', label: 'Pads / bag', met: 7.8, rpe: 7 },
      { id: 'sparring', label: 'Sparring', met: 10.3, rpe: 8, hard: true },
    ],
  },
  football: {
    label: 'FOOTBALL',
    legs: true,
    shoulders: false,
    kinds: [
      { id: 'casual', label: 'Casual / 5-a-side', met: 7.0, rpe: 6 },
      { id: 'training', label: 'Team training', met: 8.0, rpe: 7 },
      { id: 'match', label: 'Match', met: 10.0, rpe: 8, hard: true },
    ],
  },
};

export const kindOf = (a: Pick<ExtraActivity, 'sport' | 'kind'>) => SPORTS[a.sport].kinds.find((k) => k.id === a.kind) ?? SPORTS[a.sport].kinds[0];

/** Most recent bodyweight on record (check-in, physique log or Apple Health). */
export function latestBodyweight(state: LockInState, date: ISODate): { kg: number; assumed: boolean } {
  const cands: [ISODate, number][] = [];
  for (const r of Object.values(state.readiness)) if (r.date <= date && num(r.bodyweight)) cands.push([r.date, num(r.bodyweight)!]);
  for (const p of state.physique) if (p.date <= date && num(p.bodyweight)) cands.push([p.date, num(p.bodyweight)!]);
  for (const d of Object.values(state.devices ?? {})) if (d.date <= date && d.health?.bodyMassKg) cands.push([d.date, d.health.bodyMassKg]);
  cands.sort((a, b) => a[0].localeCompare(b[0]));
  const last = cands[cands.length - 1];
  return last ? { kg: last[1], assumed: false } : { kg: 80, assumed: true };
}

export interface ActivityCalc {
  load: number;
  kcal: number;
  kcalSource: 'device' | 'estimate';
  carbsG: number;
  hard: boolean;
}

export function calcActivity(a: ExtraActivity, kg: number): ActivityCalc {
  const k = kindOf(a);
  const estimate = (k.met - 1) * kg * (a.minutes / 60);
  const kcal = a.deviceKcal ?? estimate;
  return {
    load: Math.round(a.minutes * a.rpe),
    kcal: Math.round(kcal / 10) * 10,
    kcalSource: a.deviceKcal ? 'device' : 'estimate',
    // ~60 % of the extra energy from carbohydrate, 4 kcal/g
    carbsG: Math.round((kcal * 0.6) / 4 / 5) * 5,
    hard: !!k.hard || (a.rpe >= 8 && a.minutes >= 45),
  };
}

const FEEL_RPE = { great: 6, normal: 7, hard: 8, bad: 8 } as const;

/** Estimated session-RPE load of a completed program session. */
export function programSessionLoad(ref: SessionRef, state: LockInState): number {
  const log = state.sessions[ref.session.id];
  if (log?.status !== 'complete') return 0;
  const minutes = log.elapsedSec ? Math.min(log.elapsedSec / 60, 120) : ref.session.durationMin;
  const rpe = ref.session.deload ? 5 : log.feel ? FEEL_RPE[log.feel] : ref.session.kind === 'lift' ? 7 : 8;
  return Math.round(minutes * rpe);
}

export interface DayLoad {
  program: number;
  extra: number;
  total: number;
  extraKcal: number;
}

export function dayLoad(state: LockInState, date: ISODate): DayLoad {
  const program = ALL_SESSIONS.filter((r) => state.sessions[r.session.id]?.date === date).reduce((a, r) => a + programSessionLoad(r, state), 0);
  const kg = latestBodyweight(state, date).kg;
  const calcs = (state.extras?.[date] ?? []).map((a) => calcActivity(a, kg));
  const extra = calcs.reduce((a, c) => a + c.load, 0);
  return { program, extra, total: program + extra, extraKcal: calcs.reduce((a, c) => a + c.kcal, 0) };
}

/** Average load of training days in the 28 days before `date`. */
export function typicalDayLoad(state: LockInState, date: ISODate): number | undefined {
  const vals: number[] = [];
  for (let i = 1; i <= 28; i++) {
    const l = dayLoad(state, addDays(date, -i)).total;
    if (l > 0) vals.push(l);
  }
  return vals.length >= 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined;
}

export function weekLoad(state: LockInState, weekStart: ISODate) {
  let program = 0;
  let extra = 0;
  for (let i = 0; i < 7; i++) {
    const d = dayLoad(state, addDays(weekStart, i));
    program += d.program;
    extra += d.extra;
  }
  return { program, extra, total: program + extra };
}

/* ───────────── guidance (never changes the prescription) ───────────── */

export interface Guidance {
  level: 'info' | 'caution';
  text: string;
}

const lowerTitle = (r: SessionRef) => `${r.day.focus === 'LOWER' ? 'Lower' : 'Upper'} — ${r.day.pattern ?? ''}`.trim();

export function guidanceFor(state: LockInState, date: ISODate, a: ExtraActivity): Guidance[] {
  const g: Guidance[] = [];
  const sport = SPORTS[a.sport];
  const k = kindOf(a);
  const today = sessionsOn(state, date);
  const tomorrow = sessionsOn(state, addDays(date, 1));
  const week = getWeek(weekOf(state, date));
  const hard = calcActivity(a, 80).hard;

  if (week?.deload)
    g.push({ level: hard ? 'caution' : 'info', text: `Deload week — “sleep is the training this week.” ${hard ? `${k.label} eats into the deload; keep it easy or move it.` : 'Keep it easy.'}` });

  const testToday = today.find((r) => r.session.retest);
  if (testToday)
    g.push({ level: 'caution', text: `${testToday.session.retest!.toUpperCase()} re-test today. Extra hard work before it skews the result — test first, or move ${sport.label.toLowerCase()} to another day.` });
  const testTomorrow = tomorrow.find((r) => r.session.retest);
  if (testTomorrow) g.push({ level: hard ? 'caution' : 'info', text: `Tomorrow is the ${testTomorrow.session.retest!.toUpperCase()} re-test. Keep today’s ${sport.label.toLowerCase()} easy.` });

  const lowerToday = today.find((r) => r.session.kind === 'lift' && r.day.focus === 'LOWER');
  if (sport.legs && lowerToday)
    g.push({
      level: 'caution',
      text: `${lowerTitle(lowerToday)} today — the program gives lower days “a clean night’s recovery”. Football stacks leg load: lift first if you can, keep the session as written${lowerToday.session.stopRules.includes('quad') ? ', and the squat-day stop rule still applies' : ''}.`,
    });
  const lowerTomorrow = tomorrow.find((r) => (r.session.kind === 'lift' && r.day.focus === 'LOWER') || r.session.kind === 'long');
  if (sport.legs && lowerTomorrow && !testTomorrow)
    g.push({ level: 'info', text: `Tomorrow is ${lowerTomorrow.session.kind === 'long' ? `the Saturday event (${lowerTomorrow.session.workout?.name ?? 'long day'})` : lowerTitle(lowerTomorrow)} — your legs carry today’s football into it.` });

  const upperToday = today.find((r) => r.session.kind === 'lift' && r.day.focus === 'UPPER');
  if (sport.shoulders && (upperToday || today.some((r) => r.session.stopRules.includes('hsw')))) {
    const restricted = !!state.hswRestricted;
    g.push({
      level: restricted ? 'caution' : 'info',
      text: restricted
        ? 'Shoulder rule is active (wall-facing holds only). Pads and sparring load the same shoulder — keep it light and note any pain.'
        : 'Upper day + kickboxing = extra shoulder volume. Shoulder rules still apply — note pain above 2/10.',
    });
  }

  const night = today.find((r) => r.session.kind === 'night');
  if (night)
    g.push({ level: 'info', text: `Night session today is your engine work. Count ${sport.label.toLowerCase()} as extra conditioning — run the night piece at its prescribed pace, no chasing.` });

  if (a.timing === 'before' && today.some((r) => r.session.kind !== 'night'))
    g.push({ level: 'info', text: 'Before the lift: expect lower numbers. Log them honestly — no PR chasing today.' });

  if (hard) g.push({ level: 'info', text: 'High-intensity session — it counts in tomorrow’s readiness.' });
  return g;
}

/** Readiness signal from yesterday's load (like device data: can lower GREEN → YELLOW, never RED). */
export function loadSignal(state: LockInState, date: ISODate): { reasons: string[] } | undefined {
  const y = addDays(date, -1);
  const kg = latestBodyweight(state, y).kg;
  const hardOnes = (state.extras?.[y] ?? []).filter((a) => calcActivity(a, kg).hard);
  const total = dayLoad(state, y).total;
  const typical = typicalDayLoad(state, y);
  const reasons: string[] = [];
  for (const a of hardOnes) reasons.push(`Yesterday: ${kindOf(a).label.toLowerCase()} ${SPORTS[a.sport].label.toLowerCase()}, ${a.minutes}′ at RPE ${a.rpe}`);
  if (typical && total >= typical * 1.5 && total >= 600) reasons.push(`Yesterday’s load ${total} AU — ${Math.round((total / typical) * 10) / 10}× your usual training day`);
  return reasons.length ? { reasons } : undefined;
}

/** Is today one of the user's usual days for this sport? */
export function usualSportsOn(state: LockInState, date: ISODate): Sport[] {
  const idx = ((new Date(`${date}T12:00:00`).getDay() + 6) % 7) + 1;
  return (Object.keys(SPORTS) as Sport[]).filter((s) => state.settings.sports?.[s]?.enabled && state.settings.sports[s].days.includes(idx));
}

export function plannedRefsBetween(state: LockInState, from: ISODate, to: ISODate) {
  return ALL_SESSIONS.filter((r) => {
    const d = plannedDate(state, r);
    return d >= from && d <= to;
  });
}
