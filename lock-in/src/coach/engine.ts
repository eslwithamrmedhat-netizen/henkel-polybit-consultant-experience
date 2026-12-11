/**
 * On-device program engine — the coach's offline fallback.
 *
 * Builds the same Blueprint + PhasePlans the AI returns, from the intake alone, using a
 * curated exercise library, style-specific session templates and standard progression
 * (accumulate → intensify → deload). Used when there's no network or no AI configured,
 * and as a safety net if an AI request fails. Deterministic: same answers, same program.
 */
import type { DayCode } from '@/program/types';
import type {
  Blueprint,
  CoachAnswers,
  Equipment,
  Focus,
  GeneratedPlan,
  Limit,
  PhasePlan,
  PlanBlock,
  PlanDay,
  PlanExercise,
  PlanPiece,
  SplitDay,
  Style,
  WeekTweak,
} from './types';
import { DAY_CODES } from './expand';

/* ───────────── exercise library ───────────── */

type Kit = 'gym' | 'db' | 'bw';
type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'quad' | 'ham' | 'glute' | 'calf'
  | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'fly' | 'side' | 'rear' | 'bi' | 'tri'
  | 'core' | 'rotate' | 'carry' | 'jump' | 'throw' | 'olympic';

interface Move { name: string; log: PlanExercise['log']; avoid?: Limit[] }
const m = (name: string, log: PlanExercise['log'] = 'lift', avoid: Limit[] = []): Move => ({ name, log, avoid });

const LIB: Record<Pattern, Record<Kit, Move[]>> = {
  squat: {
    gym: [m('Back squat', 'lift', ['lower_back', 'knee']), m('Front squat', 'lift', ['wrist', 'knee']), m('Hack squat', 'lift', ['knee']), m('Leg press'), m('Box squat')],
    db: [m('Goblet squat'), m('Dumbbell front squat', 'lift', ['wrist']), m('Heels-elevated goblet squat', 'lift', ['knee'])],
    bw: [m('Tempo air squat', 'reps'), m('Pistol squat progression (to box)', 'reps', ['knee']), m('Cossack squat', 'reps')],
  },
  hinge: {
    gym: [m('Conventional deadlift', 'lift', ['lower_back']), m('Romanian deadlift', 'lift', ['lower_back']), m('Trap-bar deadlift'), m('Hip thrust')],
    db: [m('Dumbbell Romanian deadlift', 'lift', ['lower_back']), m('Dumbbell hip thrust'), m('Single-leg dumbbell RDL')],
    bw: [m('Single-leg hip bridge', 'reps'), m('Nordic curl negative', 'reps', ['knee']), m('Hip hinge to good morning', 'reps')],
  },
  lunge: {
    gym: [m('Bulgarian split squat', 'lift', ['knee']), m('Walking lunge', 'lift', ['knee']), m('Step-up'), m('Reverse lunge')],
    db: [m('Dumbbell Bulgarian split squat', 'lift', ['knee']), m('Dumbbell reverse lunge'), m('Dumbbell step-up')],
    bw: [m('Bulgarian split squat', 'reps', ['knee']), m('Reverse lunge', 'reps'), m('Step-up (bench)', 'reps')],
  },
  quad: {
    gym: [m('Leg extension', 'lift', ['knee']), m('Sissy squat (assisted)', 'reps', ['knee'])],
    db: [m('Spanish squat (band)', 'reps'), m('Split squat iso hold', 'hold')],
    bw: [m('Spanish squat (band)', 'reps'), m('Wall sit', 'hold')],
  },
  ham: {
    gym: [m('Seated leg curl'), m('Lying leg curl')],
    db: [m('Dumbbell leg curl (bench)'), m('Slider hamstring curl', 'reps')],
    bw: [m('Slider hamstring curl', 'reps'), m('Nordic curl negative', 'reps', ['knee'])],
  },
  glute: {
    gym: [m('Hip thrust'), m('Cable glute kickback'), m('45° back extension (glute bias)', 'lift', ['lower_back'])],
    db: [m('Dumbbell hip thrust'), m('Frog pump', 'reps')],
    bw: [m('Single-leg hip thrust', 'reps'), m('Frog pump', 'reps')],
  },
  calf: {
    gym: [m('Standing calf raise'), m('Seated calf raise')],
    db: [m('Single-leg dumbbell calf raise')],
    bw: [m('Single-leg calf raise (step)', 'reps')],
  },
  hpush: {
    gym: [m('Barbell bench press', 'lift', ['shoulder']), m('Incline dumbbell press'), m('Machine chest press'), m('Weighted dip', 'lift', ['shoulder', 'elbow'])],
    db: [m('Dumbbell bench press'), m('Incline dumbbell press'), m('Dumbbell floor press')],
    bw: [m('Push-up', 'reps', ['wrist']), m('Deficit push-up', 'reps', ['wrist', 'shoulder']), m('Parallel bar dip', 'reps', ['shoulder', 'elbow']), m('Pseudo planche push-up', 'reps', ['wrist'])],
  },
  vpush: {
    gym: [m('Standing overhead press', 'lift', ['shoulder', 'lower_back']), m('Seated dumbbell shoulder press', 'lift', ['shoulder']), m('Landmine press')],
    db: [m('Seated dumbbell shoulder press', 'lift', ['shoulder']), m('Half-kneeling single-arm press'), m('Arnold press', 'lift', ['shoulder'])],
    bw: [m('Pike push-up', 'reps', ['wrist', 'shoulder']), m('Wall handstand hold', 'hold', ['wrist', 'shoulder']), m('Elevated pike push-up', 'reps', ['wrist', 'shoulder'])],
  },
  hpull: {
    gym: [m('Chest-supported row'), m('Barbell row', 'lift', ['lower_back']), m('Seated cable row'), m('Single-arm dumbbell row')],
    db: [m('Single-arm dumbbell row'), m('Chest-supported dumbbell row'), m('Dumbbell seal row')],
    bw: [m('Inverted row', 'reps'), m('Ring row', 'reps'), m('Tuck front lever row', 'reps')],
  },
  vpull: {
    gym: [m('Weighted pull-up'), m('Lat pulldown'), m('Neutral-grip pulldown'), m('Chin-up', 'reps', ['elbow'])],
    db: [m('Pull-up', 'reps'), m('Band-assisted pull-up', 'reps'), m('Dumbbell pullover', 'lift', ['shoulder'])],
    bw: [m('Pull-up', 'reps'), m('Chin-up', 'reps', ['elbow']), m('Negative pull-up (5s)', 'reps'), m('Scapular pull-up', 'reps')],
  },
  fly: {
    gym: [m('Cable fly'), m('Pec deck')],
    db: [m('Dumbbell fly', 'lift', ['shoulder']), m('Low-to-high dumbbell fly')],
    bw: [m('Ring fly (high rings)', 'reps', ['shoulder']), m('Wide push-up', 'reps', ['wrist'])],
  },
  side: {
    gym: [m('Cable lateral raise'), m('Dumbbell lateral raise')],
    db: [m('Dumbbell lateral raise'), m('Lean-away lateral raise')],
    bw: [m('Band lateral raise'), m('Side-lying Y-raise', 'reps')],
  },
  rear: {
    gym: [m('Face pull'), m('Reverse pec deck')],
    db: [m('Rear-delt dumbbell fly'), m('Prone Y-T raise', 'reps')],
    bw: [m('Band pull-apart', 'reps'), m('Prone Y-T raise', 'reps')],
  },
  bi: {
    gym: [m('EZ-bar curl', 'lift', ['elbow', 'wrist']), m('Incline dumbbell curl'), m('Cable curl')],
    db: [m('Incline dumbbell curl'), m('Hammer curl')],
    bw: [m('Chin-up hold (top)', 'hold'), m('Band curl')],
  },
  tri: {
    gym: [m('Cable rope pushdown'), m('Overhead cable extension', 'lift', ['elbow']), m('EZ-bar skull crusher', 'lift', ['elbow'])],
    db: [m('Overhead dumbbell extension', 'lift', ['elbow', 'shoulder']), m('Dumbbell kickback')],
    bw: [m('Close-grip push-up', 'reps', ['wrist']), m('Bench dip', 'reps', ['shoulder', 'elbow']), m('Bodyweight triceps extension (bar)', 'reps', ['elbow'])],
  },
  core: {
    gym: [m('Cable crunch'), m('Hanging knee raise', 'reps'), m('Ab wheel rollout', 'reps', ['lower_back'])],
    db: [m('Dead bug', 'reps'), m('Weighted plank', 'hold'), m('Hollow body hold', 'hold')],
    bw: [m('Hollow body hold', 'hold'), m('Hanging knee raise', 'reps'), m('L-sit (tuck) hold', 'hold', ['wrist'])],
  },
  rotate: {
    gym: [m('Pallof press'), m('Cable woodchop')],
    db: [m('Side plank', 'hold'), m('Suitcase hold', 'hold')],
    bw: [m('Side plank', 'hold'), m('Hanging oblique raise', 'reps')],
  },
  carry: {
    gym: [m("Farmer's carry", 'distance'), m('Sled push', 'distance', ['knee'])],
    db: [m("Farmer's carry", 'distance'), m('Suitcase carry', 'distance')],
    bw: [m('Bear crawl', 'distance', ['wrist']), m('Dead hang', 'hold')],
  },
  jump: {
    gym: [m('Box jump', 'reps', ['knee', 'ankle']), m('Broad jump', 'distance', ['knee']), m('Trap-bar jump')],
    db: [m('Box jump', 'reps', ['knee', 'ankle']), m('Broad jump', 'distance', ['knee'])],
    bw: [m('Squat jump', 'reps', ['knee']), m('Broad jump', 'distance', ['knee'])],
  },
  throw: {
    gym: [m('Med-ball rotational throw', 'reps'), m('Med-ball chest pass', 'reps')],
    db: [m('Plyo push-up', 'reps', ['wrist']), m('Med-ball slam', 'reps')],
    bw: [m('Plyo push-up', 'reps', ['wrist']), m('Clap push-up (to box)', 'reps', ['wrist'])],
  },
  olympic: {
    gym: [m('Hang power clean', 'lift', ['wrist', 'lower_back']), m('Power snatch', 'lift', ['shoulder', 'wrist']), m('Kettlebell swing')],
    db: [m('Dumbbell snatch'), m('Dumbbell hang clean')],
    bw: [m('Burpee broad jump', 'reps'), m('Squat jump', 'reps', ['knee'])],
  },
};

/** Picks variations without repeating an exercise inside one session. */
function picker(a: CoachAnswers, offset: number, taken = new Set<string>()) {
  const used = new Map<Pattern, number>();
  return (p: Pattern): Move => {
    let n = used.get(p) ?? 0;
    let mv = pick(p, a, n + offset);
    for (let tries = 0; taken.has(mv.name) && tries < 4; tries++) mv = pick(p, a, ++n + offset);
    used.set(p, n + 1);
    taken.add(mv.name);
    return mv;
  };
}

const kitOf = (e: Equipment): Kit => (e === 'full_gym' || e === 'home_gym' || e === 'box' ? 'gym' : e === 'dumbbells' ? 'db' : 'bw');

/** Deterministic pick: the `n`-th variation that's safe for the athlete's limits. */
function pick(p: Pattern, a: CoachAnswers, n = 0): Move {
  const kit = kitOf(a.equipment);
  let list = LIB[p][kit];
  // home gym has no machines/cables → fall back to free-weight names
  if (a.equipment === 'home_gym') list = list.filter((x) => !/machine|cable|pec deck|leg press|hack|pulldown|leg curl|leg extension/i.test(x.name)).concat(LIB[p].db);
  const safe = list.filter((x) => !x.avoid?.some((l) => a.limits.includes(l)));
  const pool = safe.length ? safe : list;
  return pool[n % pool.length];
}

/* ───────────── rep schemes ───────────── */

type Role = 'main' | 'second' | 'acc' | 'iso' | 'core' | 'power' | 'skill';

interface Scheme { sets: number; reps: string; rpe: string | null; rest: number; load: string | null; tempo: string | null }

function scheme(style: Style, role: Role, phase: number, level: CoachAnswers['level']): Scheme {
  const beg = level === 'beginner';
  const S = (sets: number, reps: string, rpe: string | null, rest: number, load: string | null = null, tempo: string | null = null): Scheme => ({
    sets: beg ? Math.max(2, sets - 1) : sets,
    reps,
    rpe,
    rest,
    load,
    tempo,
  });
  const p = Math.min(phase, 2);
  switch (style) {
    case 'strength':
      if (role === 'main') return [S(5, '5', '7', 180, '72–75% 1RM'), S(5, '3', '8', 210, '80–85% 1RM'), S(4, '2', '8–9', 240, '87–90% 1RM')][p];
      if (role === 'second') return [S(4, '6', '7', 150, '65–70% 1RM'), S(4, '5', '8', 150, '70–75% 1RM'), S(3, '4', '8', 180, '75–80% 1RM')][p];
      if (role === 'power') return S(4, '3', null, 90, 'explosive');
      if (role === 'core') return S(3, '10–12', null, 60);
      return S(3, p === 0 ? '10' : '8', '8', 90);
    case 'hypertrophy':
    case 'fatloss':
      if (role === 'main') return [S(4, '8–10', '8', 150, null, '3-1-1'), S(4, '6–8', '8–9', 150, null, '3-0-1'), S(4, '6–8', '9', 180)][p];
      if (role === 'second') return [S(3, '10–12', '8', 120), S(3, '8–10', '8–9', 120), S(3, '8–10', '9', 120)][p];
      if (role === 'iso') return S(3, p === 0 ? '12–15' : '10–12', '9', 60, null, '2-1-2');
      if (role === 'core') return S(3, '12–15', null, 45);
      return S(3, '10–12', '8–9', 90);
    case 'calisthenics':
      if (role === 'skill') return S(5, p === 0 ? '5–8s' : '8–12s', null, 120, null, null);
      if (role === 'main') return [S(4, '5–8', '8', 150), S(5, '4–6', '8–9', 180, 'add load or harder progression'), S(4, '3–5', '9', 180, 'hardest clean progression')][p];
      if (role === 'core') return S(3, '20–30s', null, 60);
      return S(3, '8–12', '8', 90);
    case 'running':
    case 'hybrid':
    case 'combat':
    case 'sport':
    case 'crossfit':
      if (role === 'main') return [S(4, '6', '7', 150), S(4, '4–5', '8', 180), S(5, '3', '8', 180)][p];
      if (role === 'power') return S(4, '3–5', null, 90, 'max intent');
      if (role === 'second') return S(3, '8', '7–8', 120);
      if (role === 'core') return S(3, '30–40s', null, 45);
      return S(3, '10–12', '8', 75);
    case 'mobility':
      return role === 'core' ? S(2, '30s', null, 30) : S(2, '8–10', '6', 60, 'controlled', '3-1-3');
  }
}

function ex(mv: Move, sc: Scheme, notes: string | null = null): PlanExercise {
  const timed = /s$/.test(sc.reps);
  const reps =
    mv.log === 'hold' ? (timed ? sc.reps : '20–30s')
    : mv.log === 'distance' ? (/carry|crawl|sled/i.test(mv.name) ? '20–30m' : '3')
    : timed ? (/skill|progression|drill/i.test(mv.name) ? '3–5' : '8–12')
    : sc.reps;
  return {
    name: mv.name,
    sets: sc.sets,
    reps,
    tempo: mv.log === 'lift' ? sc.tempo : null,
    rpe: mv.log === 'lift' || mv.log === 'reps' ? sc.rpe : null,
    rest: `${sc.rest}s`,
    load: mv.log === 'lift' ? sc.load : mv.log === 'reps' && !/throw|jump|sprint|bound|slam/i.test(mv.name) ? 'bodyweight' : null,
    notes,
    log: mv.log,
  };
}

/* ───────────── splits ───────────── */

const DAY_PATTERNS: Record<number, DayCode[]> = {
  1: ['WED'],
  2: ['MON', 'THU'],
  3: ['MON', 'WED', 'FRI'],
  4: ['MON', 'TUE', 'THU', 'FRI'],
  5: ['MON', 'TUE', 'WED', 'FRI', 'SAT'],
  6: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  7: [...DAY_CODES],
};

function trainingDays(a: CoachAnswers): DayCode[] {
  const n = Math.max(2, Math.min(6, a.days));
  const pref = DAY_CODES.filter((d) => a.preferredDays.includes(d));
  if (pref.length >= n) return pref.slice(0, n);
  const base = DAY_PATTERNS[n].filter((d) => !pref.includes(d));
  return DAY_CODES.filter((d) => pref.includes(d) || base.slice(0, n - pref.length).includes(d));
}

type Template = { title: string; focus: Focus };

function templates(a: CoachAnswers): Template[] {
  const n = Math.max(2, Math.min(6, a.days));
  const T = (title: string, focus: Focus): Template => ({ title, focus });
  switch (a.style) {
    case 'hypertrophy':
      return (
        {
          2: [T('Full body A', 'FULL'), T('Full body B', 'FULL')],
          3: a.level === 'beginner' ? [T('Full body A', 'FULL'), T('Full body B', 'FULL'), T('Full body C', 'FULL')] : [T('Upper', 'UPPER'), T('Lower', 'LOWER'), T('Full body', 'FULL')],
          4: [T('Upper A', 'UPPER'), T('Lower A', 'LOWER'), T('Upper B', 'UPPER'), T('Lower B', 'LOWER')],
          5: [T('Upper', 'UPPER'), T('Lower', 'LOWER'), T('Push', 'PUSH'), T('Pull', 'PULL'), T('Legs', 'LEGS')],
          6: [T('Push A', 'PUSH'), T('Pull A', 'PULL'), T('Legs A', 'LEGS'), T('Push B', 'PUSH'), T('Pull B', 'PULL'), T('Legs B', 'LEGS')],
        } as Record<number, Template[]>
      )[n];
    case 'strength':
      return (
        {
          2: [T('Squat + Bench', 'FULL'), T('Deadlift + Press', 'FULL')],
          3: [T('Squat day', 'LOWER'), T('Bench day', 'UPPER'), T('Deadlift day', 'LOWER')],
          4: [T('Squat day', 'LOWER'), T('Bench day', 'UPPER'), T('Deadlift day', 'LOWER'), T('Press day', 'UPPER')],
          5: [T('Squat day', 'LOWER'), T('Bench day', 'UPPER'), T('Deadlift day', 'LOWER'), T('Press day', 'UPPER'), T('Volume — full body', 'FULL')],
          6: [T('Squat day', 'LOWER'), T('Bench day', 'UPPER'), T('Deadlift day', 'LOWER'), T('Press day', 'UPPER'), T('Squat volume', 'LOWER'), T('Upper volume', 'UPPER')],
        } as Record<number, Template[]>
      )[n];
    case 'calisthenics': {
      const cyc = [T('Pull + skill', 'PULL'), T('Push + skill', 'PUSH'), T('Legs + core', 'LEGS')];
      return n === 2 ? [T('Full body skill A', 'FULL'), T('Full body skill B', 'FULL')] : Array.from({ length: n }, (_, i) => cyc[i % 3]);
    }
    case 'crossfit': {
      const cyc = [T('Squat + metcon', 'FULL'), T('Gymnastics + engine', 'CONDITIONING'), T('Pull + metcon', 'FULL'), T('Press + metcon', 'FULL'), T('Olympic + metcon', 'FULL'), T('Long engine', 'CONDITIONING')];
      return cyc.slice(0, n);
    }
    case 'hybrid': {
      const cyc = [T('Lower strength', 'LOWER'), T('Intervals', 'RUN'), T('Upper strength', 'UPPER'), T('Easy run', 'RUN'), T('Full body + engine', 'FULL'), T('Long run', 'RUN')];
      return cyc.slice(0, n);
    }
    case 'running': {
      const all = [T('Easy run + strides', 'RUN'), T('Strength', 'FULL'), T('Intervals', 'RUN'), T('Easy run', 'RUN'), T('Tempo run', 'RUN'), T('Long run', 'RUN')];
      const order: Record<number, number[]> = { 2: [2, 5], 3: [2, 1, 5], 4: [0, 2, 1, 5], 5: [0, 2, 1, 4, 5], 6: [0, 2, 1, 3, 4, 5] };
      return order[n].map((i) => all[i]);
    }
    case 'combat':
    case 'sport': {
      const cyc = [T('Power + lower strength', 'LOWER'), T('Conditioning', 'CONDITIONING'), T('Power + upper strength', 'UPPER'), T('Speed + robustness', 'FULL'), T('Conditioning', 'CONDITIONING'), T('Mobility + recovery', 'RECOVERY')];
      return n === 2 ? [T('Full body power', 'FULL'), T('Full body strength + engine', 'FULL')] : cyc.slice(0, n);
    }
    case 'fatloss': {
      const cyc = [T('Full body strength A', 'FULL'), T('Conditioning', 'CONDITIONING'), T('Full body strength B', 'FULL'), T('Zone 2 + core', 'CONDITIONING'), T('Full body strength C', 'FULL'), T('Long walk / easy cardio', 'RECOVERY')];
      return cyc.slice(0, n);
    }
    case 'mobility': {
      const cyc = [T('Hips + spine', 'RECOVERY'), T('Strength — full range', 'FULL'), T('Shoulders + thoracic', 'RECOVERY'), T('Strength — full range', 'FULL'), T('Flow + breathing', 'RECOVERY'), T('Easy movement', 'RECOVERY')];
      return cyc.slice(0, n);
    }
  }
}

/* ───────────── sessions ───────────── */

const has = (a: CoachAnswers, re: RegExp) => re.test(`${a.goal} ${a.prompt}`.toLowerCase());

/** How many main-work exercises fit the time (warm-up excluded). */
const slotsFor = (min: number) => Math.max(3, Math.min(8, Math.round((min - 12) / 8)));

function warmupFor(focus: Focus, a: CoachAnswers): PlanDay['warmup'] {
  const run = focus === 'RUN';
  const lower = focus === 'LOWER' || focus === 'LEGS';
  const upper = focus === 'UPPER' || focus === 'PUSH' || focus === 'PULL';
  const list: PlanDay['warmup'] = [];
  if (run) list.push({ name: 'Brisk walk into easy jog', dose: '5 min' }, { name: 'Leg swings (front + side)', dose: '10/side' }, { name: 'A-skips + butt kicks', dose: '2 × 20m' });
  else list.push({ name: kitOf(a.equipment) === 'bw' ? 'Jumping jacks / easy jog' : 'Bike, row or ski — easy', dose: '4–5 min' });
  if (lower) list.push({ name: "World's greatest stretch", dose: '4/side' }, { name: 'Glute bridge', dose: '15' }, { name: 'Bodyweight squat to depth', dose: '10' });
  if (upper) list.push({ name: 'Band pull-apart', dose: '20' }, { name: 'Scapular push-up', dose: '10' }, { name: 'Arm circles + wall slides', dose: '10 each' });
  if (!lower && !upper && !run) list.push({ name: 'Inchworm to push-up', dose: '5' }, { name: 'Cossack squat', dose: '5/side' }, { name: 'Band pull-apart', dose: '15' });
  if (a.limits.includes('shoulder') && !run) list.push({ name: 'Band external rotation', dose: '2 × 12/side' });
  if (a.limits.includes('knee') && !run) list.push({ name: 'Spanish squat iso (band)', dose: '2 × 30s' });
  if (a.limits.includes('lower_back')) list.push({ name: 'Bird dog', dose: '8/side' });
  if (!run && focus !== 'RECOVERY') list.push(kitOf(a.equipment) === 'bw' ? { name: 'Easy practice sets of your first skill', dose: '2–3 sets' } : { name: 'Ramp-up sets of your first lift', dose: '2–3 light sets' });
  return list.slice(0, 6);
}

function block(label: string, title: string, kind: PlanBlock['kind'], exercises: PlanExercise[], superset = false): PlanBlock {
  const rest = exercises.length ? Number(exercises[0].rest?.replace('s', '')) || 90 : 90;
  return { label, title, kind, superset: superset && exercises.length > 1, restSec: superset ? Math.max(60, rest) : rest, exercises };
}

/** Pattern list for a strength/hypertrophy style day, in order of priority. */
function patternsFor(t: Template, a: CoachAnswers, variant: number): { p: Pattern; role: Role }[] {
  const R = (p: Pattern, role: Role) => ({ p, role });
  const arms = has(a, /\barms?\b|bicep|tricep/);
  const glutes = has(a, /glute|booty|butt/);
  const back = has(a, /\bback\b|lats|v-?taper|wider/);
  const strength = a.style === 'strength';
  const t1 = t.title.toLowerCase();
  if (strength) {
    if (t1.includes('squat')) return [R('squat', 'main'), R('hinge', 'second'), R('lunge', 'acc'), R('ham', 'acc'), R('core', 'core'), R('calf', 'acc')];
    if (t1.includes('bench')) return [R('hpush', 'main'), R('hpull', 'second'), R('vpush', 'acc'), R('vpull', 'acc'), R('tri', 'iso'), R('rear', 'iso')];
    if (t1.includes('deadlift')) return [R('hinge', 'main'), R('squat', 'second'), R('hpull', 'acc'), R('glute', 'acc'), R('carry', 'acc'), R('core', 'core')];
    if (t1.includes('press')) return [R('vpush', 'main'), R('hpush', 'second'), R('vpull', 'acc'), R('side', 'iso'), R('bi', 'iso'), R('tri', 'iso')];
  }
  if (a.style === 'crossfit') {
    if (t1.includes('squat')) return [R('squat', 'main'), R('hpush', 'second'), R('hpull', 'acc')];
    if (t1.includes('pull')) return [R('hinge', 'main'), R('vpull', 'second'), R('hpull', 'acc')];
    if (t1.includes('press')) return [R('vpush', 'main'), R('vpull', 'second'), R('hpush', 'acc')];
    if (t1.includes('olympic')) return [R('olympic', 'main'), R('squat', 'second'), R('vpull', 'acc')];
  }
  switch (t.focus) {
    case 'UPPER':
      return variant % 2 === 0
        ? [R('hpush', 'main'), R('vpull', 'second'), R('vpush', 'acc'), R('hpull', 'acc'), R('side', 'iso'), R(arms ? 'bi' : 'rear', 'iso'), R('tri', 'iso')]
        : [R('vpull', 'main'), R('hpush', 'second'), R('hpull', 'acc'), R('fly', 'acc'), R('rear', 'iso'), R('bi', 'iso'), R('tri', 'iso')];
    case 'LOWER':
    case 'LEGS':
      return variant % 2 === 0
        ? [R('squat', 'main'), R('hinge', 'second'), R('lunge', 'acc'), R(glutes ? 'glute' : 'quad', 'iso'), R('ham', 'iso'), R('calf', 'iso'), R('core', 'core')]
        : [R('hinge', 'main'), R('lunge', 'second'), R(glutes ? 'glute' : 'squat', 'acc'), R('ham', 'iso'), R('quad', 'iso'), R('calf', 'iso'), R('core', 'core')];
    case 'PUSH':
      return [R('hpush', 'main'), R('vpush', 'second'), R('hpush', 'acc'), R('fly', 'iso'), R('side', 'iso'), R('tri', 'iso'), R('tri', 'iso')];
    case 'PULL':
      return [R('vpull', 'main'), R('hpull', 'second'), R(back ? 'vpull' : 'hpull', 'acc'), R('rear', 'iso'), R('bi', 'iso'), R('bi', 'iso'), R('core', 'core')];
    default:
      return [
        R(variant % 2 ? 'hinge' : 'squat', 'main'),
        R(variant % 2 ? 'vpull' : 'hpush', 'second'),
        R(variant % 2 ? 'hpush' : 'hpull', 'acc'),
        R(variant % 2 ? 'squat' : 'lunge', 'acc'),
        R(variant % 2 ? 'side' : 'rear', 'iso'),
        R(arms ? 'bi' : 'core', arms ? 'iso' : 'core'),
        R('tri', 'iso'),
      ];
  }
}

function liftDay(t: Template, a: CoachAnswers, phase: number, variant: number): PlanBlock[] {
  const slots = slotsFor(a.minutes);
  const pats = patternsFor(t, a, variant).slice(0, slots);
  const next = picker(a, variant + phase);
  const exs = pats.map(({ p, role }) => ex(next(p), scheme(a.style, role, phase, a.level)));
  const lowerOnly = (t.focus === 'LOWER' || t.focus === 'LEGS') && !/squat \+ bench/i.test(t.title);
  const blocks: PlanBlock[] = [];
  blocks.push(block('A', 'Main lift', 'strength', [exs[0]]));
  if (exs[1]) blocks.push(block('B', 'Secondary', 'strength', exs.slice(1, 3), exs.length > 2 && !lowerOnly));
  const rest = exs.slice(3);
  if (rest.length) blocks.push(block('C', a.style === 'hypertrophy' || a.style === 'fatloss' ? 'Pump superset' : 'Accessories', 'hypertrophy', rest.slice(0, 2), rest.length > 1));
  if (rest.length > 2) blocks.push(block('D', 'Finisher', 'accessory', rest.slice(2, 4), rest.length > 3));
  return blocks;
}

function skillMoves(a: CoachAnswers, t: Template): Move[] {
  const mu = has(a, /muscle[- ]?up/);
  const hs = has(a, /handstand|hspu/);
  const lever = has(a, /lever|planche/);
  if (t.focus === 'PULL') return [mu ? m('Muscle-up progression: high pull-up + transition drill', 'reps') : lever ? m('Tuck front lever hold', 'hold') : m('Pull-up — strict, full range', 'reps'), m('Scapular pull-up', 'reps')];
  if (t.focus === 'PUSH') return [hs ? m('Handstand — wall, chest to wall', 'hold', ['wrist']) : lever ? m('Planche lean', 'hold', ['wrist']) : m('Wall handstand hold', 'hold', ['wrist']), m('Support hold (dip bars)', 'hold')];
  if (t.focus === 'LEGS') return [m('L-sit (tuck) hold', 'hold', ['wrist']), m('Hollow body hold', 'hold')];
  return [mu ? m('Muscle-up transition drill (low bar)', 'reps') : m('Hollow body hold', 'hold'), hs ? m('Wall handstand hold', 'hold', ['wrist']) : m('Support hold (dip bars)', 'hold')];
}

function calisthenicsDay(t: Template, a: CoachAnswers, phase: number, variant: number): PlanBlock[] {
  const skill = skillMoves(a, t)
    .filter((x) => !x.avoid?.some((l) => a.limits.includes(l)))
    .map((mv) => ex(mv, scheme('calisthenics', 'skill', phase, a.level), 'Quality only — stop the set when form breaks.'));
  const taken = new Set(skill.map((x) => x.name));
  const next = picker({ ...a, equipment: 'bodyweight' }, phase + variant, taken);
  const p = (pat: Pattern, role: Role, n = 0) => {
    void n;
    return ex(next(pat), scheme('calisthenics', role, phase, a.level));
  };
  let strength: PlanExercise[];
  if (t.focus === 'PULL') strength = [p('vpull', 'main'), p('hpull', 'acc', 1), p('bi', 'acc')];
  else if (t.focus === 'PUSH') strength = [p('hpush', 'main', 2), p('vpush', 'acc'), p('tri', 'acc')];
  else if (t.focus === 'LEGS') strength = [p('squat', 'main', 1), p('lunge', 'acc'), p('hinge', 'acc'), p('calf', 'acc')];
  else strength = [p('vpull', 'main'), p('hpush', 'main', 2), p('squat', 'acc', 1)];
  const blocks = [block('A', 'Skill — fresh', 'skill', skill.slice(0, a.minutes >= 45 ? 2 : 1))];
  blocks.push(block('B', 'Strength', 'strength', strength.slice(0, 2), true));
  if (a.minutes >= 45 && strength.length > 2) blocks.push(block('C', 'Volume', 'hypertrophy', strength.slice(2), strength.length > 3));
  blocks.push(block(String.fromCharCode(65 + blocks.length), 'Core', 'core', [p('core', 'core'), p('rotate', 'core')], true));
  return blocks;
}

/* ───────────── conditioning ───────────── */

const METCONS: Record<Kit, PlanPiece[]> = {
  gym: [
    piece('Engine 12', '12-min AMRAP', ['10 cal row', '10 kettlebell swings', '10 box step-ups'], 'rounds_reps', 'countdown', 720),
    piece('21-15-9', 'For time', ['Thrusters (light)', 'Pull-ups'], 'time', 'fortime', 900, 15),
    piece('EMOM 14', 'EMOM 14 — alternate', ['Odd: 12 cal bike', 'Even: 10 burpees'], 'none', 'intervals', null, null, 14, 50, 10),
    piece('Chipper', 'For time — cap 20', ['40 wall balls', '30 kettlebell swings', '20 box jumps', '10 burpees over bar', '500m row'], 'time', 'fortime', 1200, 20),
    piece('Intervals', '5 × 3 min / 1 min', ['250m row', '8 dumbbell snatches', 'Max double-unders in time left'], 'total_reps', 'intervals', null, null, 5, 180, 60),
  ],
  db: [
    piece('DB Engine', '12-min AMRAP', ['8 dumbbell thrusters', '10 alternating lunges', '12 mountain climbers/side'], 'rounds_reps', 'countdown', 720),
    piece('Ladder', 'For time — cap 15', ['10-8-6-4-2: dumbbell snatch (alt)', '10-8-6-4-2: burpees'], 'time', 'fortime', 900, 15),
    piece('EMOM 12', 'EMOM 12 — alternate', ['Odd: 12 dumbbell swings', 'Even: 10 push-ups'], 'none', 'intervals', null, null, 12, 45, 15),
  ],
  bw: [
    piece('Bodyweight Engine', '15-min AMRAP', ['10 burpees', '15 air squats', '20 mountain climbers'], 'rounds_reps', 'countdown', 900),
    piece('Tabata Pairs', '8 rounds × 20s / 10s, 2 moves', ['Squat jumps', 'Push-ups'], 'total_reps', 'intervals', null, null, 16, 20, 10),
    piece('Hill sprints', '8 × 15s hard / walk back', ['Sprint up a hill or ramp', 'Walk back down = rest'], 'none', 'intervals', null, null, 8, 15, 75),
  ],
};

function piece(
  name: string, format: string, lines: string[], score: PlanPiece['score'], clock: PlanPiece['clock'],
  seconds: number | null = null, capMin: number | null = null, rounds: number | null = null, workSec: number | null = null, restSec: number | null = null,
): PlanPiece {
  return { name, format, lines, score, capMin, clock, seconds, rounds, workSec, restSec };
}

function runDay(t: Template, a: CoachAnswers, phase: number): { blocks: PlanBlock[]; piece: PlanPiece | null } {
  const title = t.title.toLowerCase();
  const beg = a.level === 'beginner';
  const run = (name: string, reps: string, notes: string): PlanExercise => ({ name, sets: 1, reps, tempo: null, rpe: null, rest: null, load: null, notes, log: 'check' });
  const easyMin = Math.max(20, Math.min(a.minutes - 10, beg ? 30 : 45));
  if (title.includes('interval')) {
    const reps = [beg ? 6 : 8, beg ? 5 : 6, beg ? 4 : 5][Math.min(phase, 2)];
    const work = [60, 120, 180][Math.min(phase, 2)];
    return {
      blocks: [block('A', 'Easy jog in', 'conditioning', [run('Easy jog', '10 min', 'Conversational pace.')])],
      piece: piece('Intervals', `${reps} × ${work / 60} min hard / ${work === 60 ? 90 : 120}s easy`, [`${work / 60} min at about 5k effort (8/10)`, 'Jog or walk the recovery', 'Cool down 5–10 min easy after'], 'none', 'intervals', null, null, reps, work, work === 60 ? 90 : 120),
    };
  }
  if (title.includes('tempo')) return { blocks: [block('A', 'Tempo', 'conditioning', [run('Easy warm-up jog', '10 min', ''), run('Tempo run', `${[15, 20, 25][Math.min(phase, 2)]} min`, 'Comfortably hard — you can say a few words (7/10).'), run('Easy cool-down', '5–10 min', '')])], piece: null };
  if (title.includes('long')) return { blocks: [block('A', 'Long run', 'conditioning', [run('Long easy run', `${[45, 60, 75][Math.min(phase, 2)] - (beg ? 15 : 0)} min`, 'Easy the whole way. Walk breaks are fine. Fuel if over 60 min.')])], piece: null };
  return { blocks: [block('A', 'Easy aerobic', 'conditioning', [run('Easy run', `${easyMin} min`, 'Zone 2 — nose-breathing pace.'), ...(title.includes('stride') ? [run('Strides', '6 × 20s', 'Fast but relaxed, full walk back.')] : [])])], piece: null };
}

function conditioningDay(a: CoachAnswers, phase: number, variant: number): { blocks: PlanBlock[]; piece: PlanPiece } {
  const kit = kitOf(a.equipment);
  if (a.style === 'combat') {
    return {
      blocks: [block('A', 'Power primer', 'power', [ex(pick('jump', a, variant), scheme('combat', 'power', phase, a.level)), ex(pick('throw', a, variant), scheme('combat', 'power', phase, a.level))], true)],
      piece: piece('Fight rounds', `${[4, 5, 6][Math.min(phase, 2)]} × 3 min / 1 min`, ['Round = 30s fast shadowboxing or bag + 30s burpees/sprawls, repeat', 'Stay sharp: hands up when tired', 'Breathe through the nose on the rest minute'], 'none', 'intervals', null, null, [4, 5, 6][Math.min(phase, 2)], 180, 60),
    };
  }
  if (a.style === 'sport') {
    return {
      blocks: [block('A', 'Speed', 'power', [{ name: 'Acceleration sprints', sets: 6, reps: '15m', tempo: null, rpe: null, rest: '60s', load: null, notes: 'Full recovery — every rep fast.', log: 'check' }, ex(pick('jump', a, variant + 1), scheme('sport', 'power', phase, a.level))])],
      piece: piece('Repeat sprints', `${[8, 10, 12][Math.min(phase, 2)]} × 20s / 40s`, ['Shuttle 10m and back as many times as you can', 'Rest is walking', 'Match-like efforts'], 'total_reps', 'intervals', null, null, [8, 10, 12][Math.min(phase, 2)], 20, 40),
    };
  }
  const list = METCONS[kit];
  if (a.style === 'crossfit') {
    const g = (name: string, reps: string, log: PlanExercise['log'], notes: string | null = null): PlanExercise => ({ name, sets: 4, reps, tempo: null, rpe: null, rest: '90s', load: log === 'reps' ? 'bodyweight' : null, notes, log });
    return {
      blocks: [block('A', 'Gymnastics', 'skill', [g('Strict pull-up', a.level === 'beginner' ? '3–5 (band ok)' : '5–8', 'reps'), g(a.limits.includes('wrist') ? 'Hollow rock' : 'Wall-facing handstand hold', '20–30s', 'hold'), g('Toes-to-bar (or knee raise)', '8–10', 'reps', 'Kip only when strict reps are clean.')], true)],
      piece: list[(variant + phase) % list.length],
    };
  }
  return { blocks: [block('A', 'Core', 'core', [ex(pick('core', a, variant), scheme(a.style, 'core', phase, a.level)), ex(pick('rotate', a, variant), scheme(a.style, 'core', phase, a.level))], true)], piece: list[(variant + phase) % list.length] };
}

function mobilityDay(a: CoachAnswers): PlanBlock[] {
  const flow = (name: string, reps: string, notes = ''): PlanExercise => ({ name, sets: 2, reps, tempo: null, rpe: null, rest: '30s', load: null, notes: notes || null, log: 'check' });
  return [
    block('A', 'Hips', 'mobility', [flow('90/90 hip switch', '8/side'), flow('Couch stretch', '60s/side'), flow('Deep squat hold', '60s')]),
    block('B', 'Spine + shoulders', 'mobility', [flow('Cat-cow', '10'), flow('Thread the needle', '6/side'), flow('Wall slide', '10'), flow('Dead hang', '30–45s')]),
    block('C', 'Breathing', 'mobility', [{ ...flow('90/90 breathing on your back', '5 breaths'), sets: 1, notes: 'Long exhale, ribs down.' }]),
  ].slice(0, a.minutes >= 40 ? 3 : 2);
}

function powerBlock(a: CoachAnswers, focus: Focus, phase: number, variant: number): PlanBlock {
  const lower = focus === 'LOWER' || focus === 'FULL';
  const mv = pick(lower ? 'jump' : 'throw', a, variant);
  return block('P', 'Power', 'power', [ex(mv, scheme(a.style, 'power', phase, a.level), 'Explosive, full rest — quality over fatigue.')]);
}

function dayPlan(t: Template, code: DayCode, a: CoachAnswers, phase: number, variant: number): PlanDay {
  let blocks: PlanBlock[] = [];
  let pc: PlanPiece | null = null;
  let note: string | null = null;
  if (t.focus === 'RUN') ({ blocks, piece: pc } = runDay(t, a, phase));
  else if (t.focus === 'CONDITIONING') ({ blocks, piece: pc } = conditioningDay(a, phase, variant));
  else if (t.focus === 'RECOVERY') blocks = mobilityDay(a);
  else if (a.style === 'calisthenics') blocks = calisthenicsDay(t, a, phase, variant);
  else if (a.style === 'mobility') {
    blocks = liftDay(t, { ...a, minutes: Math.min(a.minutes, 40) }, 0, variant).slice(0, 2);
    blocks.push(...mobilityDay(a).slice(0, 1).map((b) => ({ ...b, label: 'C' })));
  } else {
    blocks = liftDay(t, a, phase, variant);
    if (['combat', 'sport', 'hybrid', 'crossfit'].includes(a.style)) blocks = [powerBlock(a, t.focus, phase, variant), ...blocks.slice(0, 2)];
    if (a.style === 'crossfit' || (a.style === 'fatloss' && t.title.includes('A'))) pc = METCONS[kitOf(a.equipment)][(variant + phase) % METCONS[kitOf(a.equipment)].length];
    if (a.style === 'hybrid' && t.focus === 'FULL') pc = conditioningDay(a, phase, variant).piece;
    if (a.style === 'strength') note = 'Leave 1–2 good reps in the tank on every main-lift set. Bar speed slowing a lot = stop the set.';
  }
  if (a.limits.length && t.focus !== 'RUN') note = [note, `Mind your ${a.limits.map((l) => l.replace('_', ' ')).join(' and ')}: pain above 3/10 means swap or skip the exercise.`].filter(Boolean).join(' ');
  // relabel blocks A, B, C… in order
  blocks = blocks.map((b, i) => ({ ...b, label: String.fromCharCode(65 + i) }));
  return { day: code, sessionName: t.title, durationMin: a.minutes, warmup: warmupFor(t.focus, a), blocks, piece: pc, coachNote: note };
}

/* ───────────── phases & progression ───────────── */

const PHASE_NAMES: Record<Style, string[]> = {
  hypertrophy: ['Accumulate', 'Intensify', 'Peak volume'],
  strength: ['Volume base', 'Strength', 'Peak'],
  calisthenics: ['Foundations', 'Progressions', 'Skill peak'],
  crossfit: ['Base capacity', 'Build intensity', 'Test & peak'],
  hybrid: ['Base', 'Build', 'Sharpen'],
  running: ['Aerobic base', 'Build', 'Race-sharp'],
  combat: ['General prep', 'Power', 'Fight-ready'],
  sport: ['General prep', 'Power + speed', 'In-season ready'],
  fatloss: ['Foundation', 'Build', 'Push'],
  mobility: ['Restore', 'Strengthen range', 'Own it'],
};

function phaseLengths(weeks: number): number[] {
  if (weeks <= 4) return [weeks];
  if (weeks <= 6) return [3, weeks - 3];
  if (weeks <= 8) return [4, weeks - 4];
  const out: number[] = [];
  let left = weeks;
  while (left > 0) {
    const n = left >= 8 || left === 4 ? 4 : left;
    out.push(n);
    left -= n;
  }
  return out.slice(0, 4);
}

function tweaks(n: number, deloadLast: boolean, style: Style): WeekTweak[] {
  const loadCue = style === 'running' || style === 'mobility' ? null : '+2.5–5% vs last week if all reps were clean';
  return Array.from({ length: n }, (_, i) => {
    const last = i === n - 1;
    if (deloadLast && last) return { week: i + 1, name: 'Deload', intro: 'Fewer sets, lighter loads. Let your body absorb the work.', setsDelta: -1, rpe: '6', loadCue: null, deload: true };
    return {
      week: i + 1,
      name: ['Settle in', 'Build', 'Push', 'Overreach'][Math.min(i, 3)],
      intro: i === 0 ? 'Learn the sessions. Finish every set with 2–3 reps in reserve.' : i === 1 ? 'Same sessions, a little more load or one more rep.' : 'Hardest week of the phase — earn the deload.',
      setsDelta: i === 0 ? 0 : i >= 2 ? 1 : 0,
      rpe: null,
      loadCue: i === 0 ? null : loadCue,
      deload: false,
    };
  });
}

/* ───────────── public ───────────── */

export function generateLocally(a: CoachAnswers): GeneratedPlan {
  const codes = trainingDays(a);
  const tmpl = templates(a);
  const split: SplitDay[] = DAY_CODES.map((d) => {
    const i = codes.indexOf(d);
    return i < 0 ? { day: d, title: 'Rest', focus: 'OFF' } : { day: d, title: tmpl[i].title, focus: tmpl[i].focus };
  });
  const lengths = phaseLengths(a.weeks);
  const names = PHASE_NAMES[a.style];
  const phases = lengths.map((w, i) => ({
    name: names[Math.min(i, names.length - 1)],
    weeks: w,
    goal: [
      'Learn the movements and build work capacity.',
      'Heavier loads and harder progressions on the same patterns.',
      'Peak: fewer, harder sets — then test yourself.',
    ][Math.min(i, 2)],
    progression: 'Add load or reps each week while form stays clean; sets climb in the hardest week.',
    deloadLastWeek: w >= 3,
  }));
  const blueprint: Blueprint = {
    name: programName(a),
    tagline: `${a.days} days · ${a.minutes} min · ${a.weeks} weeks`,
    rationale: rationale(a),
    split,
    phases,
    principles: principles(a),
    assessment: [],
    weeklyCheck: a.style === 'running' ? 'Easy runs feel easy and your interval pace holds or improves.' : 'Your main lifts or progressions move up at the same effort, and you recover by the next session.',
  };
  const phasePlans: PhasePlan[] = phases.map((ph, pi) => ({
    days: codes.map((code, di) => dayPlan(tmpl[di], code, a, pi, di + pi)),
    weeks: tweaks(ph.weeks, ph.deloadLastWeek, a.style),
  }));
  return { blueprint, phases: phasePlans, source: 'engine' };
}

function programName(a: CoachAnswers): string {
  const base: Record<Style, string> = {
    hypertrophy: 'Build',
    strength: 'Strong',
    calisthenics: 'Bar Control',
    crossfit: 'Engine',
    hybrid: 'Hybrid',
    running: 'Stride',
    combat: 'Fight Camp',
    sport: 'Game Ready',
    fatloss: 'Lean',
    mobility: 'Range',
  };
  return `${base[a.style]} ${a.weeks}`;
}

function rationale(a: CoachAnswers): string {
  const by: Record<Style, string> = {
    hypertrophy: 'Every muscle is trained at least twice a week with enough hard sets to grow, and the main lifts get heavier each week.',
    strength: 'The big lifts get the most attention and are trained fresh; volume comes first, then the weights climb toward heavier, lower-rep work.',
    calisthenics: 'Skill work comes first while you are fresh, then strength that carries over to it. Progressions get harder only when you own the easier one.',
    crossfit: 'Each day pairs a strength or skill piece with a scored workout, so you get stronger and fitter at the same time.',
    hybrid: 'Strength and running are spread so hard legs never sit right before a hard run, and the easy runs build the engine.',
    running: 'Most of your running is easy to build the engine; one quality session and one long run make you faster, and strength keeps you injury-free.',
    combat: 'Power and strength sessions are short and sharp so they support your fight training instead of draining it, and the conditioning copies fight rounds.',
    sport: 'Speed, power and strength sit away from your match days, and the conditioning copies the repeated efforts of your sport.',
    fatloss: 'Full-body strength keeps your muscle while the conditioning burns energy; consistency with your food does the rest.',
    mobility: 'Joint-friendly strength through full range, plus daily mobility, so you move better and stay pain-free.',
  };
  const sports = a.otherSports.trim() ? ` Your ${a.otherSports.trim()} is part of the plan, so keep those days lighter.` : '';
  return `${by[a.style]}${sports}`;
}

function principles(a: CoachAnswers): Blueprint['principles'] {
  const out = [
    { title: 'Log every set', body: 'Write down load and reps. Next week, beat one number.' },
    { title: 'Form before load', body: 'Only add weight when every rep looks the same as the first.' },
    { title: 'Sleep is training', body: 'Aim for 7–9 hours. A bad night means stay at the same weights, not push.' },
  ];
  if (a.limits.length) out.push({ title: 'Pain rule', body: 'Pain above 3/10, or pain that lasts into the next day, means swap the exercise. See a physio if it keeps coming back.' });
  if (a.style === 'running' || a.style === 'hybrid') out.push({ title: 'Easy means easy', body: 'Most runs should feel like you could hold a conversation.' });
  return out;
}
