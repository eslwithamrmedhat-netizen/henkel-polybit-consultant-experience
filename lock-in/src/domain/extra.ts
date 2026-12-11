/**
 * Any other activity on top of the program: padel, football, Muay Thai, running, yoga, or one the user adds.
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
import type { CustomActivity, DeviceDay, ExtraActivity, LockInState, Sport } from '@/store/store';
import { WORKOUT_TYPES } from '@/native/health';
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

export interface ActivityDef {
  id: string;
  /** Written as it should read mid-sentence's first word (“Padel”, “Muay Thai”, “BJJ”). */
  label: string;
  kinds: SportKind[];
  /** Loads the legs (warn on lower days). */
  legs: boolean;
  /** Loads the shoulders (warn on upper days / the shoulder rule). */
  shoulders: boolean;
  /** Keeps its capitals inside a sentence (proper nouns, acronyms). */
  keepCase?: boolean;
  /** Apple Health workout types (HKWorkoutActivityType raw values) that are this activity. */
  health?: number[];
  /** Kind used when nothing else is known (index into kinds). */
  usual?: number;
}

const k = (id: string, label: string, met: number, rpe: number, hard?: boolean): SportKind => ({ id, label, met, rpe, ...(hard ? { hard } : {}) });

/**
 * Built-in activities. METs from the 2024 Adult Compendium of Physical Activities (closest entry);
 * RPE is a typical session, which the user changes when logging.
 * Ids are stable: kickboxing and football were the first two and saved data uses them.
 */
const CATALOG: ActivityDef[] = [
  { id: 'kickboxing', label: 'Kickboxing', legs: false, shoulders: true, health: [65], kinds: [k('technique', 'Technique / drills', 5.3, 5), k('pads', 'Pads / bag', 7.8, 7), k('sparring', 'Sparring', 10.3, 8, true)] },
  { id: 'football', label: 'Football', legs: true, shoulders: false, health: [41], kinds: [k('casual', 'Casual / 5-a-side', 7.0, 6), k('training', 'Team training', 8.0, 7), k('match', 'Match', 10.0, 8, true)] },
  { id: 'padel', label: 'Padel', legs: true, shoulders: true, health: [31], kinds: [k('social', 'Social', 5.5, 5), k('match', 'Match', 7.3, 7), k('competitive', 'Competitive', 8.0, 8, true)] },
  { id: 'tennis', label: 'Tennis', legs: true, shoulders: true, health: [48], kinds: [k('doubles', 'Doubles', 6.0, 5), k('singles', 'Singles', 8.0, 7), k('match', 'Competitive match', 8.0, 8, true)] },
  { id: 'running', label: 'Running', legs: true, shoulders: false, health: [37, 49], kinds: [k('easy', 'Easy', 8.3, 5), k('steady', 'Steady', 9.8, 6), k('hard', 'Intervals / race', 11.5, 8, true)] },
  { id: 'cycling', label: 'Cycling', legs: true, shoulders: false, health: [13], kinds: [k('easy', 'Easy ride', 6.8, 4), k('steady', 'Steady / spin class', 8.5, 6), k('hard', 'Hard / race', 10.0, 8, true)] },
  { id: 'swimming', label: 'Swimming', legs: false, shoulders: true, health: [46], kinds: [k('easy', 'Easy', 6.0, 5), k('laps', 'Laps', 8.3, 6), k('hard', 'Hard sets', 9.8, 8, true)] },
  { id: 'boxing', label: 'Boxing', legs: false, shoulders: true, health: [8], kinds: [k('technique', 'Technique / drills', 5.5, 5), k('pads', 'Pads / bag', 7.8, 7), k('sparring', 'Sparring', 10.3, 8, true)] },
  { id: 'muay_thai', label: 'Muay Thai', keepCase: true, legs: true, shoulders: true, kinds: [k('technique', 'Technique / drills', 5.3, 5), k('pads', 'Pads / bag', 7.8, 7), k('sparring', 'Sparring', 10.3, 8, true)] },
  { id: 'bjj', label: 'BJJ', keepCase: true, legs: false, shoulders: true, health: [56], kinds: [k('drills', 'Drilling', 5.3, 5), k('class', 'Class', 7.0, 7), k('rolling', 'Hard rolling', 10.3, 8, true)] },
  { id: 'martial_arts', label: 'Martial arts', legs: true, shoulders: true, health: [28], kinds: [k('technique', 'Technique / kata', 5.3, 5), k('class', 'Class', 7.0, 7), k('sparring', 'Sparring', 10.3, 8, true)] },
  { id: 'basketball', label: 'Basketball', legs: true, shoulders: false, health: [6], kinds: [k('shooting', 'Shooting around', 4.5, 4), k('casual', 'Pick-up game', 6.5, 6), k('match', 'Match', 8.0, 8, true)] },
  { id: 'volleyball', label: 'Volleyball', legs: true, shoulders: true, health: [51], kinds: [k('casual', 'Casual', 4.0, 5), k('beach', 'Beach', 8.0, 7), k('match', 'Match', 8.0, 8, true)] },
  { id: 'squash', label: 'Squash', legs: true, shoulders: false, health: [43, 34], kinds: [k('casual', 'Casual', 7.3, 6), k('match', 'Match', 12.0, 8, true)], usual: 0 },
  { id: 'badminton', label: 'Badminton', legs: true, shoulders: true, health: [4], kinds: [k('social', 'Social', 5.5, 5), k('match', 'Competitive', 7.0, 7)], usual: 0 },
  { id: 'pickleball', label: 'Pickleball', legs: true, shoulders: false, health: [79], kinds: [k('social', 'Social', 4.5, 4), k('match', 'Match', 6.0, 6)], usual: 0 },
  { id: 'climbing', label: 'Climbing', legs: false, shoulders: true, health: [9], kinds: [k('easy', 'Easy routes', 5.8, 5), k('bouldering', 'Bouldering', 7.5, 7), k('hard', 'Hard projects', 8.0, 8, true)] },
  { id: 'hiking', label: 'Hiking', legs: true, shoulders: false, health: [24], kinds: [k('easy', 'Easy trail', 5.3, 4), k('hilly', 'Hilly / with a pack', 7.8, 6)], usual: 0 },
  { id: 'hiit', label: 'HIIT class', keepCase: true, legs: true, shoulders: true, health: [63, 73], kinds: [k('circuit', 'Circuit', 6.0, 6), k('class', 'HIIT class', 8.0, 7), k('hard', 'All-out', 9.0, 8, true)] },
  { id: 'yoga', label: 'Yoga', legs: false, shoulders: false, health: [57, 62], kinds: [k('gentle', 'Gentle / yin', 2.5, 3), k('flow', 'Flow', 4.0, 4), k('power', 'Power / hot', 5.5, 6)] },
  { id: 'pilates', label: 'Pilates', legs: false, shoulders: false, health: [66, 58], kinds: [k('mat', 'Mat', 3.0, 4), k('reformer', 'Reformer', 3.5, 5)], usual: 1 },
  { id: 'dance', label: 'Dance', legs: true, shoulders: false, health: [77, 78, 14], kinds: [k('social', 'Social', 4.5, 4), k('cardio', 'Cardio dance', 7.3, 6)], usual: 1 },
  { id: 'rowing', label: 'Rowing', legs: true, shoulders: true, health: [35], kinds: [k('easy', 'Easy', 4.8, 4), k('steady', 'Steady', 7.0, 6), k('hard', 'Hard pieces', 8.5, 8, true)] },
  { id: 'surfing', label: 'Surfing', legs: false, shoulders: true, health: [45], kinds: [k('casual', 'Casual', 3.5, 5), k('big', 'Big session', 5.0, 6)], usual: 0 },
  { id: 'golf', label: 'Golf', legs: false, shoulders: false, health: [21], kinds: [k('cart', 'With a cart', 3.5, 2), k('walking', 'Walking the course', 4.8, 3)], usual: 1 },
  { id: 'rugby', label: 'Rugby', legs: true, shoulders: true, health: [36], kinds: [k('touch', 'Touch', 6.3, 6), k('training', 'Team training', 7.0, 7), k('match', 'Match', 8.3, 8, true)] },
  { id: 'cricket', label: 'Cricket', legs: false, shoulders: true, health: [10], kinds: [k('nets', 'Nets', 4.8, 5), k('match', 'Match', 4.8, 5)], usual: 0 },
  { id: 'table_tennis', label: 'Table tennis', legs: false, shoulders: false, health: [47], kinds: [k('social', 'Social', 4.0, 4), k('match', 'Match', 5.5, 6)], usual: 0 },
  { id: 'skiing', label: 'Skiing / snowboarding', legs: true, shoulders: false, health: [61, 67, 60, 40], kinds: [k('easy', 'Easy runs', 4.3, 4), k('hard', 'Hard day', 6.3, 7)], usual: 0 },
];

/** Built-in activities by id. */
export const ACTIVITY_CATALOG: Record<string, ActivityDef> = Object.fromEntries(CATALOG.map((d) => [d.id, d]));
/** Order to show the catalogue in. */
export const ACTIVITY_IDS = CATALOG.map((d) => d.id);
/** @deprecated name kept for older imports; same object as ACTIVITY_CATALOG. */
export const SPORTS = ACTIVITY_CATALOG;

/** How hard an activity the user added is, in words instead of METs. */
export const CUSTOM_INTENSITY = { light: 4, moderate: 6, vigorous: 8 } as const;
export type CustomIntensity = keyof typeof CUSTOM_INTENSITY;

export const customDef = (c: CustomActivity): ActivityDef => {
  const met = CUSTOM_INTENSITY[c.intensity] ?? 6;
  return {
    id: c.id,
    label: c.label,
    keepCase: true,
    legs: !!c.legs,
    shoulders: !!c.shoulders,
    kinds: [k('easy', 'Easy', Math.max(2, met * 0.75), 4), k('normal', 'Normal', met, 6), k('hard', 'Hard', met * 1.25, 8, met >= 6)],
  };
};

/** Definition for any saved activity id. Unknown ids (a deleted custom one) still work. */
export function activityDef(id: string, customs?: CustomActivity[], label?: string): ActivityDef {
  const built = ACTIVITY_CATALOG[id];
  if (built) return built;
  const c = customs?.find((x) => x.id === id);
  if (c) return customDef(c);
  return customDef({ id, label: label || 'Activity', intensity: 'moderate' });
}

/** Activity for one logged session, using the user's own activities from state. */
export const defOf = (a: Pick<ExtraActivity, 'sport' | 'label'>, state?: Pick<LockInState, 'settings'>) => activityDef(a.sport, state?.settings.customActivities, a.label);

/** The label inside a sentence: “move padel to another day”, but “move Muay Thai…”. */
export const inSentence = (d: ActivityDef) => (d.keepCase ? d.label : d.label.toLowerCase());

/** The kind to pre-select for a new session. */
export const usualKind = (d: ActivityDef) => d.kinds[d.usual ?? Math.min(1, d.kinds.length - 1)];

export const kindOf = (a: Pick<ExtraActivity, 'sport' | 'kind' | 'label'>, state?: Pick<LockInState, 'settings'>) => {
  const d = defOf(a, state);
  return d.kinds.find((x) => x.id === a.kind) ?? usualKind(d);
};

/** The activity an Apple Health workout type is, if any. Strength types are the program itself and never match. */
export function activityForWorkout(type: number): string | undefined {
  if (STRENGTH_WORKOUTS.has(type)) return undefined;
  return CATALOG.find((d) => d.health?.includes(type))?.id;
}
/** Apple Health workout types that are lifting — logged by the program, not as an extra activity. */
export const STRENGTH_WORKOUTS = new Set([20, 50, 59, 11]);
/** Workout types never offered at all: walking is everyday movement, cooldown / rest / pauses aren't sessions. */
export const IGNORED_WORKOUTS = new Set([52, 70, 80, 33, 2998, 2999]);

/**
 * The user's activities: the ones switched on in settings. Before anyone has set that up,
 * the ones they've logged before (so older saves keep showing kickboxing / football).
 */
export function myActivities(state: Pick<LockInState, 'settings' | 'extras'>): string[] {
  const s = state.settings.sports;
  if (s) return Object.keys(s).filter((id) => s[id]?.enabled);
  const seen = new Set<string>();
  for (const list of Object.values(state.extras ?? {})) for (const a of list) seen.add(a.sport);
  return [...seen];
}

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

export function calcActivity(a: ExtraActivity, kg: number, state?: Pick<LockInState, 'settings'>): ActivityCalc {
  const k = kindOf(a, state);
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
  const calcs = (state.extras?.[date] ?? []).map((a) => calcActivity(a, kg, state));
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
  const sport = defOf(a, state);
  const name = inSentence(sport);
  const k = kindOf(a, state);
  const today = sessionsOn(state, date);
  const tomorrow = sessionsOn(state, addDays(date, 1));
  const week = getWeek(weekOf(state, date));
  const hard = calcActivity(a, 80, state).hard;

  if (week?.deload)
    g.push({ level: hard ? 'caution' : 'info', text: `Deload week — “sleep is the training this week.” ${hard ? `${k.label} eats into the deload; keep it easy or move it.` : 'Keep it easy.'}` });

  const testToday = today.find((r) => r.session.retest);
  if (testToday)
    g.push({ level: 'caution', text: `${testToday.session.retest!.toUpperCase()} re-test today. Extra hard work before it skews the result — test first, or move ${name} to another day.` });
  const testTomorrow = tomorrow.find((r) => r.session.retest);
  if (testTomorrow) g.push({ level: hard ? 'caution' : 'info', text: `Tomorrow is the ${testTomorrow.session.retest!.toUpperCase()} re-test. Keep today’s ${name} easy.` });

  const lowerToday = today.find((r) => r.session.kind === 'lift' && r.day.focus === 'LOWER');
  if (sport.legs && lowerToday)
    g.push({
      level: 'caution',
      text: `${lowerTitle(lowerToday)} today — the program gives lower days “a clean night’s recovery”. ${sport.label} stacks leg load on top: lift first if you can, keep the session as written${lowerToday.session.stopRules.includes('quad') ? ', and the squat-day stop rule still applies' : ''}.`,
    });
  const lowerTomorrow = tomorrow.find((r) => (r.session.kind === 'lift' && r.day.focus === 'LOWER') || r.session.kind === 'long');
  if (sport.legs && lowerTomorrow && !testTomorrow)
    g.push({ level: 'info', text: `Tomorrow is ${lowerTomorrow.session.kind === 'long' ? `the Saturday event (${lowerTomorrow.session.workout?.name ?? 'long day'})` : lowerTitle(lowerTomorrow)} — your legs carry today’s ${name} into it.` });

  const upperToday = today.find((r) => r.session.kind === 'lift' && r.day.focus === 'UPPER');
  if (sport.shoulders && (upperToday || today.some((r) => r.session.stopRules.includes('hsw')))) {
    const restricted = !!state.hswRestricted;
    g.push({
      level: restricted ? 'caution' : 'info',
      text: restricted
        ? `Shoulder rule is active (wall-facing holds only). ${sport.label} loads the same shoulder — keep it light and note any pain.`
        : `Upper day + ${name} = extra shoulder volume. Shoulder rules still apply — note pain above 2/10.`,
    });
  }

  const night = today.find((r) => r.session.kind === 'night');
  if (night)
    g.push({ level: 'info', text: `Night session today is your engine work. Count ${name} as extra conditioning — run the night piece at its prescribed pace, no chasing.` });

  if (a.timing === 'before' && today.some((r) => r.session.kind !== 'night'))
    g.push({ level: 'info', text: 'Before the lift: expect lower numbers. Log them honestly — no PR chasing today.' });

  if (hard) g.push({ level: 'info', text: 'High-intensity session — it counts in tomorrow’s readiness.' });
  return g;
}

/** Readiness signal from yesterday's load (like device data: can lower GREEN → YELLOW, never RED). */
export function loadSignal(state: LockInState, date: ISODate): { reasons: string[] } | undefined {
  const y = addDays(date, -1);
  const kg = latestBodyweight(state, y).kg;
  const hardOnes = (state.extras?.[y] ?? []).filter((a) => calcActivity(a, kg, state).hard);
  const total = dayLoad(state, y).total;
  const typical = typicalDayLoad(state, y);
  const reasons: string[] = [];
  for (const a of hardOnes) reasons.push(`Yesterday: ${inSentence(defOf(a, state))} (${kindOf(a, state).label.toLowerCase()}), ${a.minutes}′ at RPE ${a.rpe}`);
  if (typical && total >= typical * 1.5 && total >= 600) reasons.push(`Yesterday’s load ${total} AU — ${Math.round((total / typical) * 10) / 10}× your usual training day`);
  return reasons.length ? { reasons } : undefined;
}

/** The activities setting to build on: the saved one, or the activities implied by past logs. */
export function sportsBase(state: Pick<LockInState, 'settings' | 'extras'>): NonNullable<LockInState['settings']['sports']> {
  return state.settings.sports ?? Object.fromEntries(myActivities(state).map((id) => [id, { enabled: true, days: [] }]));
}

/** Is today one of the user's usual days for this sport? */
export function usualSportsOn(state: LockInState, date: ISODate): Sport[] {
  const idx = ((new Date(`${date}T12:00:00`).getDay() + 6) % 7) + 1;
  const s = state.settings.sports ?? {};
  return Object.keys(s).filter((id) => s[id]?.enabled && s[id].days.includes(idx));
}

export function plannedRefsBetween(state: LockInState, from: ISODate, to: ISODate) {
  return ALL_SESSIONS.filter((r) => {
    const d = plannedDate(state, r);
    return d >= from && d <= to;
  });
}

/** WHOOP sport names (as the API writes them, any case, hyphens or spaces) → activity ids. */
const WHOOP_SPORTS: Record<string, string> = {
  soccer: 'football', football: 'football', futsal: 'football',
  kickboxing: 'kickboxing', boxing: 'boxing', 'box fitness': 'boxing', 'muay thai': 'muay_thai',
  'jiu jitsu': 'bjj', 'brazilian jiu jitsu': 'bjj', wrestling: 'bjj', judo: 'martial_arts', 'martial arts': 'martial_arts', mma: 'martial_arts',
  padel: 'padel', tennis: 'tennis', squash: 'squash', badminton: 'badminton', pickleball: 'pickleball', 'table tennis': 'table_tennis', racquetball: 'squash',
  running: 'running', 'track and field': 'running', 'obstacle course racing': 'running', cycling: 'cycling', spin: 'cycling', 'mountain biking': 'cycling',
  swimming: 'swimming', basketball: 'basketball', volleyball: 'volleyball', 'beach volleyball': 'volleyball',
  'rock climbing': 'climbing', climbing: 'climbing', bouldering: 'climbing', hiking: 'hiking', 'hiking rucking': 'hiking', rucking: 'hiking',
  hiit: 'hiit', f45: 'hiit', 'f45 training': 'hiit', 'barrys': 'hiit', hyrox: 'hiit', crossfit: 'hiit',
  yoga: 'yoga', 'hot yoga': 'yoga', pilates: 'pilates', barre: 'pilates', dance: 'dance', 'barre3': 'pilates',
  rowing: 'rowing', kayaking: 'rowing', paddleboarding: 'surfing', surfing: 'surfing', golf: 'golf', rugby: 'rugby', cricket: 'cricket',
  skiing: 'skiing', snowboarding: 'skiing', 'cross country skiing': 'skiing',
};
/** WHOOP sports that are lifting (the program's own sessions). */
const WHOOP_STRENGTH = new Set(['weightlifting', 'powerlifting', 'functional fitness', 'strength trainer', 'strength training', 'bodybuilding', 'calisthenics']);
/** WHOOP activities that aren't sessions: everyday movement, recovery, rest. */
const WHOOP_IGNORED = new Set(['walking', 'meditation', 'sauna', 'ice bath', 'stretching', 'massage therapy', 'breathwork', 'commuting', 'dog walking', 'stroller walking', 'caddying', 'manual labor', 'yard work', 'housework', 'sex', 'cooldown']);

export const whoopKey = (name: string) => name.toLowerCase().replace(/[-_’']/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

/** The activity a WHOOP sport name stands for, or undefined. Custom activities match by name too. */
export function activityForWhoopSport(name: string, customs?: CustomActivity[]): string | undefined {
  const k = whoopKey(name);
  if (WHOOP_STRENGTH.has(k) || WHOOP_IGNORED.has(k)) return undefined;
  if (WHOOP_SPORTS[k]) return WHOOP_SPORTS[k];
  const byLabel = CATALOG.find((d) => whoopKey(d.label) === k)?.id;
  return byLabel ?? customs?.find((c) => whoopKey(c.label) === k)?.id;
}

/** A session a device recorded that isn't logged yet. */
export interface DetectedWorkout {
  /** Start time (ISO): the key that stops it being offered twice. */
  start: string;
  minutes: number;
  /** The device or app that recorded it, as shown to the user ("Garmin Connect", "WHOOP"). */
  source: string;
  from: 'health' | 'whoop';
  /** The device's own name for it ("Kickboxing", "Functional fitness"). */
  name: string;
  activityId?: string;
  kcal?: number;
  strain?: number;
  avgHR?: number;
  maxHR?: number;
}

/** Workout types the program itself prescribes: offered only when the user does that activity on purpose. */
const PROGRAM_LIKE = new Set(['running', 'cycling', 'rowing', 'hiit']);
const prettyWhoop = (n: string) => {
  const k = whoopKey(n);
  return k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Activity';
};

/**
 * Sessions recorded on a day by Apple Health (Garmin, Strava, the Workout app…) and the WHOOP strap,
 * merged: the same session seen by both (starts within 10 minutes, similar length) is offered once,
 * with WHOOP's strain and heart rate kept. Lifting, walking and recovery are left out, as are
 * sessions under 10 minutes and ones already logged.
 */
export function detectedWorkouts(day: DeviceDay | undefined, logged: Pick<ExtraActivity, 'healthStart'>[], mine: string[], customs?: CustomActivity[]): DetectedWorkout[] {
  if (!day) return [];
  const out: DetectedWorkout[] = [];
  for (const w of day.health?.workouts ?? []) {
    if (STRENGTH_WORKOUTS.has(w.activityType) || IGNORED_WORKOUTS.has(w.activityType)) continue;
    out.push({ start: w.start, minutes: w.minutes, source: w.source, from: 'health', name: WORKOUT_TYPES[w.activityType] ?? 'Workout', activityId: activityForWorkout(w.activityType), kcal: w.kcal });
  }
  for (const w of day.whoop?.workouts ?? []) {
    const k = whoopKey(w.sport);
    if (WHOOP_STRENGTH.has(k) || WHOOP_IGNORED.has(k)) continue;
    const mine1: DetectedWorkout = { start: w.start, minutes: w.minutes, source: 'WHOOP', from: 'whoop', name: prettyWhoop(w.sport), activityId: activityForWhoopSport(w.sport, customs), kcal: w.kcal, strain: w.strain, avgHR: w.avgHR, maxHR: w.maxHR };
    const twin = out.find((h) => h.from === 'health' && Math.abs(Date.parse(h.start) - Date.parse(w.start)) <= 10 * 60_000 && Math.abs(h.minutes - w.minutes) <= Math.max(15, 0.3 * w.minutes));
    if (twin) {
      twin.strain = w.strain;
      twin.avgHR = w.avgHR;
      twin.maxHR = w.maxHR;
      twin.activityId ??= mine1.activityId;
      twin.source = twin.source === 'WHOOP' ? 'WHOOP' : `${twin.source} + WHOOP`;
      continue;
    }
    out.push(mine1);
  }
  const done = new Set(logged.map((a) => a.healthStart).filter(Boolean));
  return out
    .filter((w) => w.minutes >= 10 && !done.has(w.start) && !(w.activityId && PROGRAM_LIKE.has(w.activityId) && !mine.includes(w.activityId)))
    .sort((a, b) => a.start.localeCompare(b.start));
}
