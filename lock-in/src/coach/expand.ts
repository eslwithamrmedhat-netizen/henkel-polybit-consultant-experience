/**
 * Turns a generated plan (blueprint + one PhasePlan per phase) into an app Program.
 * Model output is treated as untrusted: every number is clamped, every list is bounded,
 * and anything malformed is dropped or replaced with a safe default, so a plan can
 * never break the session player.
 */
import type {
  Block,
  ClockSpec,
  Day,
  DayCode,
  Exercise,
  LogType,
  Program,
  ScoreType,
  Section,
  SectionType,
  Session,
  Week,
  Workout,
} from '@/program/types';
import type { Blueprint, GeneratedPlan, PhasePlan, PlanBlock, PlanDay, PlanExercise, PlanPiece, SplitDay, WeekTweak } from './types';

export const DAY_CODES: DayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const clamp = (n: unknown, lo: number, hi: number, dflt: number) => {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : dflt;
  return Math.max(lo, Math.min(hi, v));
};
const text = (s: unknown, max = 400): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const opt = (s: unknown, max = 200): string | undefined => text(s, max) || undefined;

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'exercise';

/* ───────────── sanitising model output ───────────── */

const FOCI = ['UPPER', 'LOWER', 'FULL', 'PUSH', 'PULL', 'LEGS', 'CONDITIONING', 'SKILL', 'RUN', 'RECOVERY', 'OFF'] as const;

/** Exactly 7 split days MON→SUN with `days` training days. Fixes counts the model got wrong. */
export function normaliseSplit(split: SplitDay[] | undefined, days: number): SplitDay[] {
  const byDay = new Map<DayCode, SplitDay>();
  for (const d of split ?? []) if (DAY_CODES.includes(d?.day) && !byDay.has(d.day)) byDay.set(d.day, d);
  const out: SplitDay[] = DAY_CODES.map((code) => {
    const d = byDay.get(code);
    const focus = d && (FOCI as readonly string[]).includes(d.focus) ? d.focus : 'OFF';
    return { day: code, title: focus === 'OFF' ? 'Rest' : text(d?.title, 40) || 'Training', focus };
  });
  const want = clamp(days, 1, 7, 3);
  let training = out.filter((d) => d.focus !== 'OFF');
  // too many: drop from the end of the week
  while (training.length > want) {
    const last = training[training.length - 1];
    last.focus = 'OFF';
    last.title = 'Rest';
    training = out.filter((d) => d.focus !== 'OFF');
  }
  // too few: fill rest days, spreading them out (prefer days whose neighbours are off)
  while (training.length < want) {
    const free = out.filter((d) => d.focus === 'OFF');
    const score = (d: SplitDay) => {
      const i = DAY_CODES.indexOf(d.day);
      return (out[(i + 6) % 7].focus === 'OFF' ? 1 : 0) + (out[(i + 1) % 7].focus === 'OFF' ? 1 : 0);
    };
    const pick = free.sort((a, b) => score(b) - score(a))[0];
    pick.focus = 'FULL';
    pick.title = 'Full body';
    training = out.filter((d) => d.focus !== 'OFF');
  }
  return out;
}

/** Phase lengths that add up to exactly `weeks`. */
export function normalisePhases(b: Blueprint, weeks: number): Blueprint['phases'] {
  const total = clamp(weeks, 1, 24, 8);
  let phases = (b.phases ?? []).slice(0, 4).map((p) => ({
    name: text(p?.name, 40) || 'Phase',
    weeks: clamp(p?.weeks, 1, total, 4),
    goal: text(p?.goal, 240),
    progression: text(p?.progression, 300),
    deloadLastWeek: !!p?.deloadLastWeek,
  }));
  if (!phases.length) phases = [{ name: 'Build', weeks: total, goal: '', progression: '', deloadLastWeek: total >= 4 }];
  let sum = phases.reduce((a, p) => a + p.weeks, 0);
  while (sum > total) {
    const big = phases.reduce((m, p) => (p.weeks > m.weeks ? p : m), phases[0]);
    if (big.weeks > 1) big.weeks--;
    else phases.pop();
    sum = phases.reduce((a, p) => a + p.weeks, 0);
  }
  if (sum < total) phases[phases.length - 1].weeks += total - sum;
  return phases;
}

export function sanitiseBlueprint(b: Blueprint, days: number, weeks: number): Blueprint {
  return {
    name: text(b?.name, 40) || 'Your Program',
    tagline: text(b?.tagline, 120),
    rationale: text(b?.rationale, 900),
    split: normaliseSplit(b?.split, days),
    phases: normalisePhases(b, weeks),
    principles: (b?.principles ?? [])
      .slice(0, 6)
      .map((p) => ({ title: text(p?.title, 60), body: text(p?.body, 400) }))
      .filter((p) => p.title),
    weeklyCheck: text(b?.weeklyCheck, 300),
    assessment: (b?.assessment ?? [])
      .slice(0, 8)
      .map((x) => ({ file: text(x?.file, 80), findings: text(x?.findings, 900), changes: text(x?.changes, 600) }))
      .filter((x) => x.findings),
  };
}

const LOGS: PlanExercise['log'][] = ['lift', 'reps', 'hold', 'distance', 'check'];

function cleanExercise(e: PlanExercise): PlanExercise | null {
  const name = text(e?.name, 80);
  if (!name) return null;
  return {
    name,
    sets: clamp(e.sets, 1, 10, 3),
    reps: text(e.reps, 30) || '8–12',
    tempo: opt(e.tempo, 20) ?? null,
    rpe: opt(e.rpe, 20) ?? null,
    rest: opt(e.rest, 30) ?? null,
    load: opt(e.load, 80) ?? null,
    notes: opt(e.notes, 240) ?? null,
    log: LOGS.includes(e.log) ? e.log : 'check',
  };
}

function cleanBlock(b: PlanBlock, i: number): PlanBlock | null {
  const exercises = (b?.exercises ?? []).map(cleanExercise).filter((x): x is PlanExercise => !!x).slice(0, 6);
  if (!exercises.length) return null;
  return {
    label: text(b.label, 3) || String.fromCharCode(65 + i),
    title: text(b.title, 60) || 'Main work',
    kind: b.kind ?? 'strength',
    superset: !!b.superset && exercises.length > 1,
    restSec: clamp(b.restSec, 0, 600, 90),
    exercises,
  };
}

function cleanPiece(p: PlanPiece | null): PlanPiece | null {
  if (!p || !text(p.name)) return null;
  const lines = (p.lines ?? []).map((l) => text(l, 160)).filter(Boolean).slice(0, 14);
  if (!lines.length) return null;
  return {
    name: text(p.name, 40),
    format: text(p.format, 60) || 'Conditioning',
    lines,
    score: (['rounds_reps', 'time', 'total_reps', 'total_calories', 'none'] as const).includes(p.score) ? p.score : 'none',
    capMin: p.capMin == null ? null : clamp(p.capMin, 1, 90, 20),
    clock: (['countdown', 'fortime', 'intervals', 'stopwatch'] as const).includes(p.clock) ? p.clock : 'stopwatch',
    seconds: p.seconds == null ? null : clamp(p.seconds, 10, 5400, 600),
    rounds: p.rounds == null ? null : clamp(p.rounds, 1, 60, 5),
    workSec: p.workSec == null ? null : clamp(p.workSec, 5, 1800, 60),
    restSec: p.restSec == null ? null : clamp(p.restSec, 0, 900, 60),
  };
}

export function sanitisePhase(p: PhasePlan, split: SplitDay[], weeks: number): PhasePlan {
  const training = split.filter((d) => d.focus !== 'OFF');
  const byDay = new Map<DayCode, PlanDay>();
  for (const d of p?.days ?? []) if (d && DAY_CODES.includes(d.day) && !byDay.has(d.day)) byDay.set(d.day, d);
  const leftovers = (p?.days ?? []).filter((d) => d && !training.some((t) => t.day === d.day));
  const days: PlanDay[] = training.map((t) => {
    const d = byDay.get(t.day) ?? leftovers.shift();
    const blocks = (d?.blocks ?? []).map(cleanBlock).filter((x): x is PlanBlock => !!x).slice(0, 6);
    const piece = cleanPiece(d?.piece ?? null);
    return {
      day: t.day,
      sessionName: text(d?.sessionName, 40) || t.title,
      durationMin: clamp(d?.durationMin, 10, 180, 60),
      warmup: (d?.warmup ?? [])
        .map((w) => ({ name: text(w?.name, 60), dose: text(w?.dose, 40) }))
        .filter((w) => w.name)
        .slice(0, 8),
      blocks: blocks.length || piece ? blocks : [fallbackBlock(t)],
      piece,
      coachNote: opt(d?.coachNote, 400) ?? null,
    };
  });
  const n = clamp(weeks, 1, 24, 4);
  const tweaks = new Map<number, WeekTweak>();
  for (const w of p?.weeks ?? []) if (w && !tweaks.has(w.week)) tweaks.set(w.week, w);
  const out: WeekTweak[] = Array.from({ length: n }, (_, i) => {
    const w = tweaks.get(i + 1);
    return {
      week: i + 1,
      name: text(w?.name, 40) || `Week ${i + 1}`,
      intro: text(w?.intro, 300),
      setsDelta: i === 0 ? 0 : clamp(w?.setsDelta, -4, 3, 0),
      rpe: opt(w?.rpe, 20) ?? null,
      loadCue: opt(w?.loadCue, 80) ?? null,
      deload: !!w?.deload,
    };
  });
  return { days, weeks: out };
}

function fallbackBlock(t: SplitDay): PlanBlock {
  return {
    label: 'A',
    title: t.title,
    kind: 'conditioning',
    superset: false,
    restSec: 60,
    exercises: [{ name: `${t.title} — as prescribed by your coach`, sets: 1, reps: '30 min', tempo: null, rpe: null, rest: null, load: null, notes: null, log: 'check' }],
  };
}

/* ───────────── plan → app Program ───────────── */

const LOG_MAP: Record<PlanExercise['log'], LogType> = { lift: 'lift', reps: 'reps', hold: 'hold', distance: 'distance', check: 'check' };
const LETTERS: SectionType[] = ['A', 'B', 'C', 'D', 'E', 'F'];
const SCORE: Record<PlanPiece['score'], ScoreType> = {
  rounds_reps: 'rounds_reps',
  time: 'time',
  total_reps: 'total_reps',
  total_calories: 'total_calories',
  none: 'none',
};
const SCORE_LABEL: Record<PlanPiece['score'], string> = {
  rounds_reps: 'SCORE: rounds + reps',
  time: 'SCORE: time',
  total_reps: 'SCORE: total reps',
  total_calories: 'SCORE: total calories',
  none: 'No score — just get it done',
};

function dayFocus(f: SplitDay['focus']): Pick<Day, 'focus' | 'pattern'> {
  switch (f) {
    case 'PUSH':
      return { focus: 'UPPER', pattern: 'Push' };
    case 'PULL':
      return { focus: 'UPPER', pattern: 'Pull' };
    case 'LEGS':
      return { focus: 'LOWER' };
    default:
      return { focus: f };
  }
}

function clockOf(p: PlanPiece): ClockSpec {
  if (p.clock === 'intervals' && p.rounds && p.workSec) return { type: 'intervals', rounds: p.rounds, workSec: p.workSec, restSec: p.restSec ?? 0 };
  if (p.clock === 'countdown') return { type: 'countdown', seconds: p.seconds ?? (p.capMin ?? 12) * 60 };
  if (p.clock === 'fortime') return { type: 'fortime', capSec: p.seconds ?? (p.capMin ? p.capMin * 60 : undefined) };
  return { type: 'stopwatch' };
}

function exercise(e: PlanExercise, tweak: WeekTweak, id: string, label: string): Exercise {
  let sets = e.sets;
  if (tweak.deload) sets = Math.max(1, Math.min(sets + Math.min(0, tweak.setsDelta), Math.ceil(e.sets * 0.6)));
  else sets = Math.max(1, Math.min(10, sets + tweak.setsDelta));
  const loaded = e.log === 'lift';
  const load = [e.load, loaded && tweak.loadCue ? tweak.loadCue : null].filter(Boolean).join(' · ') || undefined;
  const rpe = e.rpe ? (tweak.rpe ?? e.rpe) : undefined;
  const reps = e.reps;
  return {
    id,
    label,
    name: e.name,
    key: slug(e.name),
    sets,
    reps,
    tempo: e.tempo ?? undefined,
    rpe,
    rest: e.rest ?? undefined,
    load,
    notes: e.notes ?? undefined,
    log: LOG_MAP[e.log],
    source: `${e.name} — ${sets} × ${reps}${rpe ? ` @ RPE ${rpe}` : ''}`,
  };
}

function session(d: PlanDay, split: SplitDay, tweak: WeekTweak, sid: string): Session {
  const sections: Section[] = d.blocks.map((b, bi) => {
    const type: SectionType = b.kind === 'power' ? 'power' : LETTERS[Math.min(bi, LETTERS.length - 1)];
    const secId = `${sid}-${type}${bi}`;
    return {
      id: secId,
      type,
      title: `${b.label} — ${b.title}`,
      superset: b.superset,
      restSec: b.restSec || undefined,
      restNote: b.restSec ? `${b.restSec}s rest${b.superset ? ' after each round' : ''}` : undefined,
      exercises: b.exercises.map((e, ei) => exercise(e, tweak, `${secId}-${ei}`, b.superset ? `${b.label}${ei + 1}` : b.label)),
      source: b.title,
    };
  });
  const p = d.piece;
  const workout: Workout | undefined = p
    ? {
        id: `${sid}-piece`,
        name: p.name.toUpperCase(),
        format: p.format,
        scoreType: SCORE[p.score],
        scoreLabel: SCORE_LABEL[p.score],
        capMin: p.capMin ?? undefined,
        lines: p.lines,
        clock: clockOf(p),
        benchmark: true,
        source: p.format,
      }
    : undefined;
  return {
    id: sid,
    kind: 'lift',
    slot: 'AM',
    header: `${d.sessionName.toUpperCase()} · ${d.durationMin} MIN`,
    shortName: split.title.toUpperCase(),
    durationMin: d.durationMin,
    warmup: {
      tracks: [],
      extras: d.warmup.map((w, i) => ({ id: `wu${i}`, name: w.name, dose: w.dose })),
      source: d.warmup.length ? 'Warm-up: work down the list, then start the first block.' : 'Warm-up: 5–8 minutes of easy movement.',
    },
    sections,
    workout,
    coachNote: [tweak.deload ? 'Deload week — leave plenty in the tank.' : '', d.coachNote ?? ''].filter(Boolean).join(' ') || undefined,
    stopRules: [],
    deload: tweak.deload || undefined,
  };
}

export interface ExpandOptions {
  /** Prefix for every id, so logs of different programs never collide. */
  idPrefix: string;
}

export function expandPlan(plan: GeneratedPlan, opts: ExpandOptions): Program {
  const bp = plan.blueprint;
  const blocks: Block[] = [];
  let weekNo = 0;
  bp.phases.forEach((ph, pi) => {
    const phase = plan.phases[pi];
    const weeks: Week[] = [];
    for (let w = 0; w < ph.weeks; w++) {
      weekNo++;
      const tweak = phase.weeks[w] ?? { week: w + 1, name: `Week ${w + 1}`, intro: '', setsDelta: 0, rpe: null, loadCue: null, deload: false };
      const deload = tweak.deload || (ph.deloadLastWeek && w === ph.weeks - 1 && ph.weeks >= 3);
      const t: WeekTweak = deload && !tweak.deload ? { ...tweak, deload: true, setsDelta: Math.min(tweak.setsDelta, -1) } : tweak;
      const days: Day[] = bp.split.map((sd, di) => {
        const dayId = `${opts.idPrefix}-w${weekNo}-${sd.day.toLowerCase()}`;
        const pd = phase.days.find((d) => d.day === sd.day);
        return {
          id: dayId,
          code: sd.day,
          index: di + 1,
          title: sd.focus === 'OFF' ? 'OFF' : sd.title,
          ...dayFocus(sd.focus),
          sessions: sd.focus === 'OFF' || !pd ? [] : [session(pd, sd, t, `${dayId}-am`)],
        };
      });
      weeks.push({ number: weekNo, name: t.name.toUpperCase(), deload: t.deload || undefined, intro: t.intro || undefined, days });
    }
    blocks.push({
      number: pi + 1,
      name: ph.name.toUpperCase(),
      subtitle: ph.goal,
      weekNumbers: weeks.map((x) => x.number),
      status: 'loaded',
      weekNames: Object.fromEntries(weeks.map((x) => [x.number, x.name])),
      principles: pi === 0 ? bp.principles.map((p, i) => ({ id: `p${i}`, title: p.title, body: p.body })) : [],
      warmupTracks: [],
      stopRules: [],
      atAGlance: bp.split
        .filter((d) => d.focus !== 'OFF')
        .map((d) => {
          const pd = phase.days.find((x) => x.day === d.day);
          return { day: d.day, aLift: pd?.blocks[0]?.exercises[0]?.name ?? d.title, power: pd?.blocks[1]?.exercises[0]?.name ?? '', engine: pd?.piece?.name ?? '' };
        }),
      decisionRules: [],
      weeks,
    });
  });
  return { id: opts.idPrefix, name: bp.name.toUpperCase(), totalWeeks: weekNo, blocks };
}

/** Sanitise everything and expand. */
export function buildProgram(plan: GeneratedPlan, days: number, weeks: number, idPrefix: string) {
  const blueprint = sanitiseBlueprint(plan.blueprint, days, weeks);
  const phases = blueprint.phases.map((ph, i) => sanitisePhase(plan.phases[i] ?? { days: [], weeks: [] }, blueprint.split, ph.weeks));
  const clean: GeneratedPlan = { blueprint, phases, source: plan.source };
  return { plan: clean, program: expandPlan(clean, { idPrefix }) };
}
