import { ALL_SESSIONS, findSession, getWeek, lastLoadedWeek } from '@/program/program';
import type { Exercise, KpiId, Session } from '@/program/types';
import type { LockInState, SessionLog, SetLog } from '@/store/store';
import { addDays, diffDays, parseTime, type ISODate } from './dates';
import { readinessScore } from './readiness';
import { plannedDate, startDate, todayISO, weekOf, weekSessions, type SessionRef } from './schedule';

/* ═════════════ session status ═════════════ */

export type SessionState = 'complete' | 'recovery' | 'in_progress' | 'missed' | 'today' | 'upcoming';

export function sessionState(state: LockInState, ref: SessionRef, today = todayISO(state)): SessionState {
  const log = state.sessions[ref.session.id];
  if (log?.status === 'complete') return 'complete';
  if (log?.status === 'recovery') return 'recovery';
  if (log?.status === 'in_progress') return 'in_progress';
  const d = plannedDate(state, ref);
  if (d < today) return 'missed';
  if (d === today) return 'today';
  return 'upcoming';
}

export const isHandled = (log?: SessionLog) => log?.status === 'complete' || log?.status === 'recovery';

/** Warm-up considered done if flagged or all its items are checked. */
export function warmupDone(_ref: SessionRef, log?: SessionLog): boolean {
  if (!log) return false;
  if (log.warmup['__done']) return true;
  return false;
}

/* ═════════════ numbers from logs ═════════════ */

export const num = (v?: string) => {
  if (v === undefined || v === null) return undefined;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};

export function e1rm(load: number, reps: number) {
  return reps <= 1 ? load : load * (1 + reps / 30);
}

export interface TopSet {
  load: number;
  reps: number;
  rpe?: number;
}

export function topSet(sets: SetLog[] = []): TopSet | undefined {
  let best: TopSet | undefined;
  for (const s of sets) {
    const load = num(s.load);
    const reps = num(s.reps);
    if (load === undefined || reps === undefined || reps <= 0) continue;
    if (!best || load > best.load || (load === best.load && reps > best.reps)) {
      best = { load, reps, rpe: num(s.rpe) };
    }
  }
  return best;
}

export function bestDistance(sets: SetLog[] = []): number | undefined {
  const d = sets.map((s) => num(s.distance)).filter((x): x is number => x !== undefined);
  return d.length ? Math.max(...d) : undefined;
}

export function totalReps(sets: SetLog[] = []): number | undefined {
  const r = sets.map((s) => num(s.reps)).filter((x): x is number => x !== undefined);
  return r.length ? r.reduce((a, b) => a + b, 0) : undefined;
}

/* ═════════════ previous performance ═════════════ */

export interface PrevPerf {
  week: number;
  sessionId: string;
  exercise: Exercise;
  sets: SetLog[];
  top?: TopSet;
}

/** Most recent earlier log of the same movement (by key; falls back to KPI). */
export function previousPerformance(state: LockInState, exercise: Exercise, beforeWeek: number): PrevPerf | undefined {
  const candidates = ALL_SESSIONS.filter((r) => r.week.number < beforeWeek).sort((a, b) =>
    b.week.number - a.week.number,
  );
  const pick = (match: (e: Exercise) => boolean) => {
    for (const r of candidates) {
      const log = state.sessions[r.session.id];
      if (!log) continue;
      for (const sec of r.session.sections) {
        for (const e of sec.exercises) {
          if (!match(e)) continue;
          const sets = log.exercises[e.id]?.sets?.filter((s) => s.done || s.load || s.reps || s.distance) ?? [];
          if (sets.length) return { week: r.week.number, sessionId: r.session.id, exercise: e, sets, top: topSet(sets) };
        }
      }
    }
    return undefined;
  };
  return pick((e) => e.key === exercise.key) ?? (exercise.kpi ? pick((e) => e.kpi === exercise.kpi && !e.retest) : undefined);
}

export type Trend = 'up' | 'same' | 'down' | 'none';

export function compareTop(today?: TopSet, prev?: TopSet): Trend {
  if (!today || !prev) return 'none';
  if (today.load > prev.load) return 'up';
  if (today.load < prev.load) return 'down';
  if (today.reps > prev.reps) return 'up';
  if (today.reps < prev.reps) return 'down';
  return 'same';
}

/* ═════════════ suggested loads from % ═════════════ */

const MAX_FOR_KEY: Record<string, keyof LockInState['settings']['maxes']> = {
  deadlift: 'deadlift',
  'clean-pull': 'clean',
  'high-pull': 'clean',
  'hang-power-clean': 'clean',
  'power-clean': 'clean',
  'front-squat': 'frontSquat',
};

export function suggestedLoad(state: LockInState, e: Exercise): string | undefined {
  if (!e.percentage) return undefined;
  const maxKey = MAX_FOR_KEY[e.key];
  if (!maxKey) return undefined;
  const max = num(state.settings.maxes[maxKey]);
  if (!max) return undefined;
  const pcts = (e.percentage.match(/\d+/g) ?? []).map(Number);
  if (!pcts.length) return undefined;
  const r = (p: number) => Math.round((max * p) / 100 / 2.5) * 2.5;
  const [a, b] = [r(pcts[0]), r(pcts[pcts.length - 1])];
  return a === b ? `≈ ${a} kg` : `≈ ${a}–${b} kg`;
}

/* ═════════════ score helpers ═════════════ */

export function slowestRound(parts: string[] = []): number | undefined {
  const t = parts.map(parseTime).filter((x): x is number => x !== undefined);
  return t.length ? Math.max(...t) : undefined;
}

export function sumParts(parts: string[] = []): number | undefined {
  const n = parts.map(num).filter((x): x is number => x !== undefined);
  return n.length ? n.reduce((a, b) => a + b, 0) : undefined;
}

export interface ScoreValue {
  display: string;
  value?: number;
  /** true when lower is better (times). */
  lowerBetter: boolean;
}

export function scoreValue(session: Session, log?: SessionLog): ScoreValue | undefined {
  const w = session.workout;
  if (!w || !log?.score) return undefined;
  const s = log.score;
  switch (w.scoreType) {
    case 'rounds_reps': {
      const r = num(s.rounds);
      if (r === undefined) return undefined;
      const reps = num(s.reps) ?? 0;
      return { display: `${r} + ${reps}`, value: r * 1000 + reps, lowerBetter: false };
    }
    case 'slowest_round': {
      const v = slowestRound(s.parts);
      return v === undefined ? undefined : { display: fmt(v), value: v, lowerBetter: true };
    }
    case 'total_reps': {
      const v = num(s.total) ?? sumParts(s.parts);
      return v === undefined ? undefined : { display: `${v} DU`, value: v, lowerBetter: false };
    }
    case 'total_calories': {
      const v = num(s.total);
      return v === undefined ? undefined : { display: `${v} CAL`, value: v, lowerBetter: false };
    }
    case 'time':
    case 'time_split': {
      const v = parseTime(s.time);
      if (v === undefined) return s.capped ? { display: 'CAPPED', lowerBetter: true } : undefined;
      return { display: fmt(v), value: v, lowerBetter: true };
    }
    default:
      return undefined;
  }
}

const fmt = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

/* ═════════════ KPI series ═════════════ */

export interface KpiPoint {
  week: number;
  date?: ISODate;
  value: number;
  display: string;
  sessionId: string;
  note?: string;
}

export interface KpiDef {
  id: KpiId;
  name: string;
  unit: string;
  lowerBetter?: boolean;
  category: 'STRENGTH' | 'POWER' | 'ENGINE' | 'GYMNASTICS';
}

export const KPI_DEFS: KpiDef[] = [
  { id: 'deadlift', name: 'DEADLIFT', unit: 'kg', category: 'STRENGTH' },
  { id: 'pullup', name: 'WEIGHTED PULL-UP', unit: 'kg', category: 'STRENGTH' },
  { id: 'frontsquat', name: 'FRONT SQUAT', unit: 'kg', category: 'STRENGTH' },
  { id: 'bench', name: 'DB BENCH / INCLINE', unit: 'kg', category: 'STRENGTH' },
  { id: 'clean', name: 'POWER CLEAN', unit: 'kg', category: 'POWER' },
  { id: 'broadjump', name: 'BROAD JUMP', unit: 'm', category: 'POWER' },
  { id: 'row2k', name: '2000M ROW', unit: 'time', lowerBetter: true, category: 'ENGINE' },
  { id: 'rowsplit', name: 'ROW SPLIT', unit: '/500m', lowerBetter: true, category: 'ENGINE' },
  { id: 'ski', name: 'SKI SPLIT', unit: '/500m', lowerBetter: true, category: 'ENGINE' },
  { id: 'hsw', name: 'HANDSTAND WALK', unit: 'm', category: 'GYMNASTICS' },
  { id: 'du', name: 'DOUBLE-UNDERS', unit: 'rung', category: 'GYMNASTICS' },
];

function sortRefs(refs: SessionRef[]) {
  return [...refs].sort((a, b) => a.week.number - b.week.number || a.day.index - b.day.index);
}

export function kpiSeries(state: LockInState, kpi: KpiId): KpiPoint[] {
  const pts: KpiPoint[] = [];
  for (const r of sortRefs(ALL_SESSIONS)) {
    const log = state.sessions[r.session.id];
    if (!log || log.status === 'recovery') continue;
    const base = { week: r.week.number, date: log.date, sessionId: r.session.id };

    // lift-based KPIs
    for (const sec of r.session.sections) {
      for (const e of sec.exercises) {
        if (e.kpi !== kpi) continue;
        const sets = log.exercises[e.id]?.sets;
        if (kpi === 'broadjump') {
          const d = bestDistance(sets);
          if (d !== undefined) pts.push({ ...base, value: d, display: `${d} m` });
          continue;
        }
        const t = topSet(sets);
        if (t) {
          const prefix = kpi === 'pullup' ? '+' : '';
          pts.push({
            ...base,
            value: t.load,
            display: `${prefix}${t.load} KG × ${t.reps}`,
            note: e.retest ? 'RE-TEST' : e.name.startsWith('Incline') ? 'INCLINE' : undefined,
          });
        }
      }
    }

    // skill-based KPIs
    const sk = r.session.skill;
    if (sk?.kpi === kpi && log.skill) {
      if (kpi === 'hsw' || kpi === 'du') {
        const v = num(log.skill.distance ?? log.skill.rung);
        if (v !== undefined) pts.push({ ...base, value: v, display: kpi === 'hsw' ? `${v} m` : `${v} DU` });
      } else if (kpi === 'rowsplit' || kpi === 'ski') {
        const splits = Object.values(log.skill).map(parseTime).filter((x): x is number => x !== undefined);
        if (splits.length) {
          const avg = splits.reduce((a, b) => a + b, 0) / splits.length;
          pts.push({ ...base, value: avg, display: `${fmt(avg)} /500m`, note: splits.length > 1 ? `AVG OF ${splits.length}` : undefined });
        }
      }
    }

    // 2k re-test
    if (r.session.retest === 'engine' && log.score) {
      const t = parseTime(log.score.time);
      if (kpi === 'row2k' && t !== undefined) pts.push({ ...base, value: t, display: fmt(t) });
      const sp = parseTime(log.score.split) ?? (t !== undefined ? t / 4 : undefined);
      if (kpi === 'rowsplit' && sp !== undefined) pts.push({ ...base, value: sp, display: `${fmt(sp)} /500m`, note: '2K AVG' });
    }
  }
  return pts;
}

export interface KpiSummary {
  def: KpiDef;
  points: KpiPoint[];
  start?: KpiPoint;
  current?: KpiPoint;
  change?: number;
  best?: KpiPoint;
}

export function kpiSummary(state: LockInState, def: KpiDef): KpiSummary {
  const points = kpiSeries(state, def.id);
  const start = points[0];
  const current = points[points.length - 1];
  const best = points.reduce<KpiPoint | undefined>(
    (b, p) => (!b || (def.lowerBetter ? p.value < b.value : p.value > b.value) ? p : b),
    undefined,
  );
  return { def, points, start, current, best, change: start && current ? current.value - start.value : undefined };
}

/* ═════════════ benchmarks ═════════════ */

export interface BenchmarkResult {
  ref: SessionRef;
  score?: ScoreValue;
  secondary?: string;
}

export function benchmarks(state: LockInState): BenchmarkResult[] {
  return sortRefs(ALL_SESSIONS)
    .filter((r) => r.session.workout?.benchmark)
    .map((r) => {
      const log = state.sessions[r.session.id];
      return {
        ref: r,
        score: log?.status === 'complete' ? scoreValue(r.session, log) : undefined,
        secondary: log?.score?.secondary,
      };
    });
}

/* ═════════════ PRs ═════════════ */

export interface PrEvent {
  kpi: KpiId;
  name: string;
  week: number;
  date?: ISODate;
  display: string;
  previous?: string;
  category: KpiDef['category'] | 'BENCHMARK WODS';
}

/** A PR is a point that beats every earlier point for that KPI. The first 2k is a PR by definition. */
export function prEvents(state: LockInState): PrEvent[] {
  const out: PrEvent[] = [];
  for (const def of KPI_DEFS) {
    const pts = kpiSeries(state, def.id).filter((p) => p.note !== 'RE-TEST');
    let best: KpiPoint | undefined;
    for (const p of pts) {
      const better = best && (def.lowerBetter ? p.value < best.value : p.value > best.value);
      if (better || (!best && def.id === 'row2k')) {
        out.push({ kpi: def.id, name: def.name, week: p.week, date: p.date, display: p.display, previous: best?.display, category: def.category });
      }
      if (!best || (def.lowerBetter ? p.value < best.value : p.value > best.value)) best = p;
    }
  }
  return out;
}

/** Best result per KPI — for the PR room. */
export function personalRecords(state: LockInState) {
  const events = prEvents(state);
  return KPI_DEFS.map((def) => {
    const s = kpiSummary(state, def);
    const lastEvent = [...events].reverse().find((e) => e.kpi === def.id);
    return { def, best: s.best, isNew: !!lastEvent && lastEvent.display === s.best?.display, lastEvent };
  }).filter((x) => x.best);
}

/* ═════════════ readiness ═════════════ */

export function readinessAverage(state: LockInState, from: ISODate, to: ISODate): number | undefined {
  const vals = Object.values(state.readiness)
    .filter((r) => r.date >= from && r.date <= to)
    .map(readinessScore);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined;
}

/* ═════════════ due sessions, streak, consistency ═════════════ */

export function dueRefs(state: LockInState, today = todayISO(state)): SessionRef[] {
  return ALL_SESSIONS.filter((r) => {
    const d = plannedDate(state, r);
    if (d < today) return true;
    return d === today && isHandled(state.sessions[r.session.id]);
  });
}

export interface Streak {
  current: number;
  best: number;
}

/**
 * PLAN ADHERENCE STREAK — days on plan. Rest days preserve it, recovery chosen on a
 * RED/concern day preserves it, only a missed planned session breaks it.
 */
export function planStreak(state: LockInState, today = todayISO(state)): Streak {
  const start = startDate(state);
  if (today < start) return { current: 0, best: 0 };
  const byDate = new Map<ISODate, SessionRef[]>();
  for (const r of ALL_SESSIONS) {
    const d = plannedDate(state, r);
    byDate.set(d, [...(byDate.get(d) ?? []), r]);
  }
  const lastProgramDay = addDays(start, lastLoadedWeek() * 7 - 1);
  let current = 0;
  let best = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (d > lastProgramDay) break; // locked weeks: nothing planned yet
    const refs = byDate.get(d) ?? [];
    const allDone = refs.every((r) => isHandled(state.sessions[r.session.id]));
    if (d === today && !allDone) break; // today still in play — doesn't break the streak
    if (allDone) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 0;
    }
  }
  return { current, best };
}

export interface Consistency {
  score: number;
  sessions: { done: number; due: number };
  warmups: { done: number; due: number };
  retests: { done: number; due: number };
  recovery: { honored: number; flagged: number };
}

export function retestDone(state: LockInState, id: 'overhead' | 'quad' | 'engine'): boolean {
  const ref = ALL_SESSIONS.find((r) => r.session.retest === id);
  if (!ref) return false;
  const log = state.sessions[ref.session.id];
  if (log?.status !== 'complete') return false;
  if (id === 'overhead') return state.retests.overhead.painDuring !== undefined;
  if (id === 'quad') return state.retests.quad.tightTonight !== undefined;
  return parseTime(log.score?.time) !== undefined;
}

/** Rolling adherence (last 28 days). Unscheduled volume is never counted. */
export function consistency(state: LockInState, today = todayISO(state), windowDays = 28): Consistency {
  const from = addDays(today, -(windowDays - 1));
  const refs = dueRefs(state, today).filter((r) => plannedDate(state, r) >= from);
  const done = refs.filter((r) => isHandled(state.sessions[r.session.id])).length;
  const wuRefs = refs.filter((r) => r.session.kind !== 'night' && state.sessions[r.session.id]?.status !== 'recovery');
  const wuDone = wuRefs.filter((r) => warmupDone(r, state.sessions[r.session.id])).length;
  const retestRefs = refs.filter((r) => r.session.retest);
  const retestsDone = retestRefs.filter((r) => retestDone(state, r.session.retest!)).length;
  const redDays = Object.values(state.readiness).filter((r) => r.date >= from && r.date <= today && r.state === 'RED');
  const flaggedRefs = refs.filter((r) => redDays.some((d) => d.date === plannedDate(state, r)));
  const honored = flaggedRefs.filter((r) => isHandled(state.sessions[r.session.id])).length;

  const parts: [number, number][] = [];
  if (refs.length) parts.push([done / refs.length, 0.6]);
  if (wuRefs.length) parts.push([wuDone / wuRefs.length, 0.2]);
  if (retestRefs.length) parts.push([retestsDone / retestRefs.length, 0.1]);
  if (flaggedRefs.length) parts.push([honored / flaggedRefs.length, 0.1]);
  const wsum = parts.reduce((a, [, w]) => a + w, 0);
  const score = wsum ? Math.round((parts.reduce((a, [v, w]) => a + v * w, 0) / wsum) * 100) : 100;
  return {
    score,
    sessions: { done, due: refs.length },
    warmups: { done: wuDone, due: wuRefs.length },
    retests: { done: retestsDone, due: retestRefs.length },
    recovery: { honored, flagged: flaggedRefs.length },
  };
}

/* ═════════════ XP + levels ═════════════ */

export const XP = { lift: 100, night: 75, long: 125, readiness: 25, mobility: 25, retest: 150 } as const;

export interface XpEvent {
  id: string;
  label: string;
  xp: number;
  date?: ISODate;
}

/** XP is derived from logs — never stored — so it can't drift or double-count. */
export function xpEvents(state: LockInState): XpEvent[] {
  const ev: XpEvent[] = [];
  const start = startDate(state);
  for (const r of ALL_SESSIONS) {
    const log = state.sessions[r.session.id];
    if (log?.status !== 'complete') continue;
    const kind = r.session.kind;
    const label =
      kind === 'lift' ? 'PLANNED LIFT' : kind === 'night' ? 'NIGHT SESSION' : 'SATURDAY LONG DAY';
    ev.push({ id: `${r.session.id}:session`, label, xp: XP[kind], date: log.date });
    if (kind !== 'night' && warmupDone(r, log)) {
      ev.push({ id: `${r.session.id}:warmup`, label: 'MOBILITY / REHAB', xp: XP.mobility, date: log.date });
    }
  }
  for (const r of Object.values(state.readiness)) {
    if (r.date >= start) ev.push({ id: `readiness:${r.date}`, label: 'READINESS CHECK', xp: XP.readiness, date: r.date });
  }
  for (const id of ['overhead', 'quad', 'engine'] as const) {
    if (retestDone(state, id)) ev.push({ id: `retest:${id}`, label: `${id.toUpperCase()} RE-TEST`, xp: XP.retest });
  }
  return ev;
}

export const totalXp = (state: LockInState) => xpEvents(state).reduce((a, e) => a + e.xp, 0);

export const LEVELS = [
  { name: 'ROOKIE', min: 0 },
  { name: 'CONTENDER', min: 600 },
  { name: 'ATHLETE', min: 1800 },
  { name: 'OPERATOR', min: 4000 },
  { name: 'ELITE', min: 8000 },
  { name: 'LOCKED IN', min: 13000 },
] as const;

export function levelFor(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1];
  const progress = next ? (xp - cur.min) / (next.min - cur.min) : 1;
  return { index: i, name: cur.name, next: next?.name, toNext: next ? next.min - xp : 0, progress };
}

/* ═════════════ weeks ═════════════ */

export interface WeekSummary {
  week: number;
  lifts: { done: number; total: number };
  engine: { done: number; total: number };
  long: { done: number; total: number };
  consistency: number;
  prs: number;
  strength: Trend;
  engineTrend: Trend;
  readiness: Trend;
  hours: number;
}

export function weekHandled(state: LockInState, week: number): boolean {
  const refs = weekSessions(week);
  return refs.length > 0 && refs.every((r) => isHandled(state.sessions[r.session.id]));
}

function trendOf(a?: number, b?: number, lowerBetter = false): Trend {
  if (a === undefined || b === undefined) return 'none';
  const d = lowerBetter ? b - a : a - b;
  if (Math.abs(d) < 1e-6) return 'same';
  return d > 0 ? 'up' : 'down';
}

export function weekSummary(state: LockInState, week: number): WeekSummary {
  const refs = weekSessions(week);
  const count = (k: Session['kind']) => {
    const rs = refs.filter((r) => r.session.kind === k);
    return { done: rs.filter((r) => isHandled(state.sessions[r.session.id])).length, total: rs.length };
  };
  const lifts = count('lift');
  const engine = count('night');
  const long = count('long');
  const handled = lifts.done + engine.done + long.done;
  const total = lifts.total + engine.total + long.total;
  const wuRefs = refs.filter((r) => r.session.kind !== 'night');
  const wu = wuRefs.filter((r) => warmupDone(r, state.sessions[r.session.id])).length;
  const consistencyPct = total ? Math.round(((handled / total) * 0.75 + (wu / Math.max(1, wuRefs.length)) * 0.25) * 100) : 0;

  const prs = prEvents(state).filter((p) => p.week === week).length;
  const strengthKpis: KpiId[] = ['deadlift', 'pullup', 'bench', 'frontsquat'];
  const sTrends = strengthKpis.map((k) => {
    const pts = kpiSeries(state, k);
    const cur = pts.find((p) => p.week === week);
    const prev = [...pts].reverse().find((p) => p.week < week);
    return trendOf(cur?.value, prev?.value);
  });
  const strength: Trend = sTrends.includes('up') ? 'up' : sTrends.includes('down') ? 'down' : sTrends.includes('same') ? 'same' : 'none';
  const eTrends = (['rowsplit', 'ski'] as KpiId[]).map((k) => {
    const pts = kpiSeries(state, k);
    const cur = pts.find((p) => p.week === week);
    const prev = [...pts].reverse().find((p) => p.week < week);
    return trendOf(cur?.value, prev?.value, true);
  });
  const engineTrend: Trend = eTrends.includes('up') ? 'up' : eTrends.includes('down') ? 'down' : eTrends.includes('same') ? 'same' : 'none';
  const s = startDate(state);
  const wStart = addDays(s, (week - 1) * 7);
  const pStart = addDays(wStart, -7);
  const readiness = trendOf(
    readinessAverage(state, wStart, addDays(wStart, 6)),
    week > 1 ? readinessAverage(state, pStart, addDays(pStart, 6)) : undefined,
  );
  const hours =
    refs.reduce((a, r) => {
      const l = state.sessions[r.session.id];
      return a + (l?.status === 'complete' ? l.elapsedSec ?? r.session.durationMin * 60 : 0);
    }, 0) / 3600;
  return { week, lifts, engine, long, consistency: consistencyPct, prs, strength, engineTrend, readiness, hours };
}

/** First finished week not yet acknowledged with the end-of-week screen. */
export function pendingWeekReview(state: LockInState, today = todayISO(state)): number | undefined {
  for (let w = 1; w <= lastLoadedWeek(); w++) {
    if (state.weeksAcknowledged.includes(w)) continue;
    const weekEnd = addDays(startDate(state), w * 7 - 1);
    const satRef = weekSessions(w).find((r) => r.session.kind === 'long');
    const satDone = satRef && isHandled(state.sessions[satRef.session.id]);
    if (today > weekEnd || (satDone && weekOf(state, today) === w)) return w;
  }
  return undefined;
}

/* ═════════════ achievements ═════════════ */

export interface Achievement {
  id: string;
  title: string;
  detail: string;
  earned: boolean;
}

export function achievements(state: LockInState): Achievement[] {
  const completed = ALL_SESSIONS.filter((r) => state.sessions[r.session.id]?.status === 'complete').length;
  const perfect = [1, 2, 3, 4].some(
    (w) =>
      weekHandled(state, w) &&
      weekSessions(w)
        .filter((r) => r.session.kind !== 'night')
        .every((r) => warmupDone(r, state.sessions[r.session.id]) || state.sessions[r.session.id]?.status === 'recovery'),
  );
  const prs = prEvents(state);
  const hsw = kpiSeries(state, 'hsw');
  const allRetests = (['overhead', 'quad', 'engine'] as const).every((id) => retestDone(state, id));
  return [
    { id: 'first-week', title: 'FIRST WEEK COMPLETE', detail: 'Every Week 1 session handled.', earned: weekHandled(state, 1) },
    { id: 'perfect-week', title: '100% WEEK', detail: 'All sessions and all warm-ups in one week.', earned: perfect },
    { id: 'first-pr', title: 'FIRST PR', detail: 'Beat a previous best on a tracked KPI.', earned: prs.some((p) => p.kpi !== 'row2k') },
    { id: '2k-pr', title: '2K ROW PR', detail: 'Your Block 1 engine number is on record.', earned: prs.some((p) => p.kpi === 'row2k') },
    { id: 'hsw-10', title: '10M HSW', detail: '10 m unbroken handstand walk logged.', earned: hsw.some((p) => p.value >= 10) },
    { id: 'sessions-20', title: '20 TRAINING SESSIONS', detail: `${Math.min(completed, 20)} / 20 planned sessions complete.`, earned: completed >= 20 },
    { id: 'block-1', title: 'BLOCK 1 COMPLETE', detail: 'Four weeks handled and all three re-tests logged.', earned: [1, 2, 3, 4].every((w) => weekHandled(state, w)) && allRetests },
  ];
}

/* ═════════════ fuel signal ═════════════ */

/** "If loads drop two sessions running, eat more, not less." — deload week excluded. */
export function loadsDroppingTwoSessions(state: LockInState): { kpi: string } | undefined {
  for (const k of ['deadlift', 'pullup', 'bench'] as KpiId[]) {
    const pts = kpiSeries(state, k).filter((p) => !getWeek(p.week)?.deload && !p.note);
    if (pts.length < 3) continue;
    const [a, b, c] = pts.slice(-3);
    if (b.value < a.value && c.value < b.value) return { kpi: KPI_DEFS.find((d) => d.id === k)!.name };
  }
  return undefined;
}

/* ═════════════ misc ═════════════ */

export function daysUntil(state: LockInState, date: ISODate) {
  return diffDays(date, todayISO(state));
}

export function sessionRef(id: string) {
  return findSession(id);
}
