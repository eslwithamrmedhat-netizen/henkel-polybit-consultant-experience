/**
 * Technique checks. Each one says what it measures, which camera views can see it, and
 * grades every rep good / warn / fault. A check that the camera can't see is reported
 * as "not visible" instead of being guessed.
 */
import type { Prepared } from './analyze';
import type { ExerciseSpec } from './exercises';
import { SIDE, type Side } from './landmarks';
import { angle, median } from './signal';
import type { CheckResult, CheckStatus, LiftVariant, RepCheck, RepResult, View } from './types';

/** Frame indexes of one rep: bar low point, high point, concentric start/end, early drive. */
export interface RepWindow {
  lo: number;
  hi: number;
  cs: number;
  ce: number;
  early: number;
}

export interface CheckContext {
  p: Prepared;
  spec: ExerciseSpec;
  view: View;
  near: Side;
  /** Metres per pixel. */
  mpp: number;
  /** Bar height (m, up positive) and horizontal position (m) per frame. */
  h: number[];
  xb: number[];
  reps: RepWindow[];
}

type Joint = keyof (typeof SIDE)['left'];

interface CheckDef {
  id: string;
  title: string;
  method: string;
  views: View[];
  /** Joints that must be visible on the near side (or both sides for `both`). */
  joints: Joint[];
  both?: boolean;
  /** Target and borderline band, built from the same limits the grading uses. */
  norm: string;
  measure: (k: number, rep: RepWindow) => RepCheck;
  cue: (worst: RepCheck[]) => string;
  /** The same quantity frame by frame, for the replay's live readout. */
  live?: LiveDef;
}

interface LiveDef {
  label: string;
  /** Landmarks the number sits on (their middle when several). */
  joints: number[];
  value: (i: number) => number;
  show: (v: number, i: number) => string;
}

/** One live readout row: a check's quantity at every frame. */
export interface LiveRow {
  /** Check ids that read this quantity (two checks can share one, e.g. elbow depth and lockout). */
  ids: string[];
  label: string;
  joints: number[];
  values: number[];
  show: (i: number) => string;
}

const fin = (...v: number[]) => v.every((k) => Number.isFinite(k));
const deg = (r: number) => (r * 180) / Math.PI;
const cm = (m: number) => `${Math.round(m * 100)} cm`;
const NV: RepCheck = { status: 'not_visible', value: null, text: 'Not visible' };

function grade(value: number, warn: number, fault: number, text: string, higherIsWorse = true): RepCheck {
  if (!Number.isFinite(value)) return NV;
  const bad = higherIsWorse ? (v: number, lim: number) => v > lim : (v: number, lim: number) => v < lim;
  const status: CheckStatus = bad(value, fault) ? 'fault' : bad(value, warn) ? 'warn' : 'good';
  return { status, value, text };
}

/** Grading limits: `warn` is the edge of on target, `fault` the edge of borderline. */
export interface Limits {
  warn: number;
  fault: number;
  higherIsWorse: boolean;
  show: (v: number) => string;
}
const lim = (warn: number, fault: number, show: (v: number) => string, higherIsWorse = true): Limits => ({ warn, fault, show, higherIsWorse });
const by = (L: Limits, value: number, text: string) => grade(value, L.warn, L.fault, text, L.higherIsWorse);
/** "≤ 8°; borderline to 15°" */
export const normOf = (L: Limits) => `${L.higherIsWorse ? '≤' : '≥'} ${L.show(L.warn)}; borderline to ${L.show(L.fault)}`;
const dg = (v: number) => `${v}°`;
const cmS = (v: number) => `${Math.round(v * 100)} cm`;

/** Worst-first order for a check's overall status. */
export const RANK: Record<CheckStatus, number> = { not_visible: 0, note: 1, variant: 2, good: 3, warn: 4, fault: 5 };

export function runChecks(c: CheckContext, opts: { live?: boolean } = {}): { checks: CheckResult[]; variant: LiftVariant | null; live?: LiveRow[] } {
  let variant: LiftVariant | null = null;
  const { p, spec, view, near } = c;
  const fs = p.fs;
  const S = SIDE[near];
  const L = SIDE.left;
  const R = SIDE.right;
  const clampI = (i: number) => Math.max(0, Math.min(p.n - 1, Math.round(i)));
  const range = (a: number, b: number) => {
    const out: number[] = [];
    for (let i = clampI(a); i <= clampI(b); i++) out.push(i);
    return out;
  };
  const pt = (j: number, i: number) => [p.x[j][i], p.y[j][i]];
  const ang = (a: number, b: number, cc: number, i: number) => {
    const A = pt(a, i);
    const B = pt(b, i);
    const C = pt(cc, i);
    return fin(...A, ...B, ...C) ? angle(A, B, C) : NaN;
  };
  // Where the last extreme was found, and the reference frame of a change, so the replay and
  // the stills can show each value at the frame it was read.
  let lastAt = -1;
  let refAt = -1;
  const maxOf = (idx: number[], f: (i: number) => number) => {
    let m = NaN;
    let at = -1;
    for (const i of idx) {
      const v = f(i);
      if (Number.isFinite(v) && !(v <= m)) (m = v), (at = i);
    }
    if (at >= 0) lastAt = at;
    return m;
  };
  const minOf = (idx: number[], f: (i: number) => number) => -maxOf(idx, (i) => -f(i));
  const sec = (s: number) => s * fs;

  // Which way the lifter faces (toes ahead of heel), for signed lean.
  const dirs: number[] = [];
  for (let i = 0; i < p.n; i++) {
    const d = p.x[S.foot][i] - p.x[S.heel][i];
    if (Number.isFinite(d) && Math.abs(d) > 1) dirs.push(Math.sign(d));
  }
  const facing = dirs.length ? Math.sign(median(dirs)) || 1 : 1;

  /** Forward trunk lean from vertical (deg); negative = leaning back. */
  const trunk = (i: number) => {
    const dx = (p.x[S.shoulder][i] - p.x[S.hip][i]) * facing;
    const dy = p.y[S.hip][i] - p.y[S.shoulder][i];
    return fin(dx, dy) ? deg(Math.atan2(dx, dy)) : NaN;
  };
  const lengthPx = (a: number, b: number) => {
    const d: number[] = [];
    for (let i = 0; i < p.n; i++) {
      const v = Math.hypot(p.x[a][i] - p.x[b][i], p.y[a][i] - p.y[b][i]);
      if (Number.isFinite(v)) d.push(v);
    }
    return d.length ? d.sort((x, y) => x - y)[Math.floor(d.length * 0.9)] : NaN;
  };
  const midfootX = (i: number) => (p.x[S.heel][i] + p.x[S.foot][i]) / 2;
  const bottom = (r: RepWindow) => range(r.lo - sec(0.15), r.lo + sec(0.15));
  const top = (r: RepWindow) => range(r.hi - sec(0.2), r.hi + sec(0.4));
  const rise = (r: RepWindow) => range(r.cs, r.ce);

  // ── reusable checks ──
  const thighL = lengthPx(S.hip, S.knee);
  const O = SIDE[near === 'left' ? 'right' : 'left'];
  const thighR = lengthPx(O.hip, O.knee);
  const DEPTH = lim(-3, -10, (v) => (v >= 0 ? `${v}° below parallel` : `${-v}° above parallel`), false);
  const thigh = (i: number) => {
    const a = Math.asin(Math.max(-1, Math.min(1, (p.y[S.hip][i] - p.y[S.knee][i]) / thighL)));
    if (view === 'side') return deg(a);
    const b = Math.asin(Math.max(-1, Math.min(1, (p.y[O.hip][i] - p.y[O.knee][i]) / thighR)));
    return Number.isFinite(b) ? deg((a + b) / 2) : deg(a);
  };
  const leanText = (v: number) => (Math.abs(v) < 1 ? 'upright' : `${Math.round(Math.abs(v))}° ${v > 0 ? 'forward' : 'back'}`);
  const kneeAng = (i: number) => ang(S.hip, S.knee, S.ankle, i);
  const elbowAng = (i: number) => ang(S.shoulder, S.elbow, S.wrist, i);
  const degText = (v: number) => `${Math.round(v)}°`;
  const depth: CheckDef = {
    id: 'depth',
    title: 'Depth',
    norm: 'Hip crease no more than 3° above parallel; borderline to 10° above',
    method: 'Lowest hip-joint height against the knee joint, as an angle of the thigh to the floor (0° = parallel). Side view only: from the front, perspective makes the knee look lower than it is.',
    views: ['side', 'oblique'],
    joints: ['hip', 'knee'],
    live: { label: 'Thigh vs parallel', joints: [S.hip], value: (i) => thigh(i), show: (v) => (v >= 0 ? `${Math.round(v)}° below` : `${Math.round(-v)}° above`) },
    measure: (_k, r) => {
      const v = maxOf(bottom(r), thigh);
      if (!Number.isFinite(v)) return NV;
      const text = v >= 0 ? `${Math.round(v)}° below parallel` : `${Math.round(-v)}° above parallel`;
      return by(DEPTH, v, text);
    },
    cue: () => 'Sit a little deeper: hip joint level with or below the knee.',
  };

  const HIPS = lim(8, 15, dg);
  const hipsShoot: CheckDef = {
    id: 'hips_shoot',
    title: 'Hips rising first',
    norm: `Chest tips ${normOf(HIPS)}`,
    method: 'Change in forward trunk lean from the hips’ lowest point through the first 40% of the way up. If the hips rise faster than the shoulders, the chest tips forward.',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip'],
    // the reading is a change from the hips' lowest point; live, the lean itself
    live: { label: 'Torso lean', joints: [S.shoulder], value: (i) => trunk(i), show: (v) => leanText(v) },
    measure: (_k, r) => {
      // Start from the hips' lowest point: when the hips shoot up the bar can keep sinking,
      // so the bar's low point already has some of the tip in it.
      let bottomI = r.lo;
      for (const i of range(r.lo - sec(0.5), r.lo + sec(0.3))) if (p.y[S.hip][i] > (p.y[S.hip][bottomI] ?? -Infinity)) bottomI = i;
      const from = Math.min(bottomI, r.lo);
      const t0 = trunk(bottomI);
      refAt = bottomI;
      const v = maxOf(range(from, Math.max(r.early, bottomI)), trunk) - t0;
      return by(HIPS, v, `Chest tipped ${Math.max(0, Math.round(v))}° forward`);
    },
    cue: () => 'Drive chest and hips up together. Push the floor away; don’t lift the hips first.',
  };

  const kneeRatio = (i: number) => {
    const kw = Math.abs(p.x[L.knee][i] - p.x[R.knee][i]);
    const aw = Math.abs(p.x[L.ankle][i] - p.x[R.ankle][i]);
    return fin(kw, aw) && aw > 0 ? kw / aw : NaN;
  };
  const VALGUS = lim(0.9, 0.8, (v) => `${Math.round(v * 100)}%`, false);
  const valgus: CheckDef = {
    id: 'knee_valgus',
    title: 'Knees caving in',
    norm: `Knee width ${normOf(VALGUS)} of ankle width`,
    method: 'Narrowest knee width against ankle width while the knees are bent (front view). Below 0.9 the knees are inside the feet.',
    views: ['front'],
    joints: ['knee', 'ankle'],
    both: true,
    live: { label: 'Knees vs ankles', joints: [L.knee, R.knee], value: (i) => kneeRatio(i), show: (v) => `${Math.round(v * 100)}%` },
    measure: (_k, r) => {
      const ratio = kneeRatio;
      const v = minOf(range(r.lo - sec(0.15), r.early + sec(0.1)), ratio);
      return by(VALGUS, v, `Knees at ${Math.round(v * 100)}% of ankle width`);
    },
    cue: () => 'Push the knees out over the toes on the way up.',
  };

  const hipOff = (i: number) => ((p.x[L.hip][i] + p.x[R.hip][i]) / 2 - (p.x[L.ankle][i] + p.x[R.ankle][i]) / 2) * c.mpp;
  const SHIFT = lim(0.04, 0.07, cmS);
  const shift: CheckDef = {
    id: 'hip_shift',
    title: 'Hips shifting sideways',
    norm: `Shift ${normOf(SHIFT)}`,
    method: 'Sideways travel of the hip centre against the feet from the top to the bottom and back (front view).',
    views: ['front'],
    joints: ['hip', 'ankle'],
    both: true,
    // the reading is the change from the start; live, the offset itself
    live: { label: 'Hips vs feet centre', joints: [L.hip, R.hip], value: (i) => hipOff(i), show: (v) => `${Math.round(Math.abs(v) * 100)} cm` },
    measure: (_k, r) => {
      const off = hipOff;
      const base = off(clampI(r.hi));
      const start = off(clampI(r.lo - sec(1)));
      const ref = Number.isFinite(start) ? start : base;
      const v = maxOf(range(r.lo - sec(0.3), r.ce), (i) => Math.abs(off(i) - ref));
      return by(SHIFT, v, `${cm(v)} sideways`);
    },
    cue: () => 'Keep weight even on both feet. Check for a tight hip or a weaker side.',
  };

  const heelRest = (() => {
    const ys: number[] = [];
    for (let i = 0; i < p.n; i++) if (Number.isFinite(p.y[S.heel][i])) ys.push(p.y[S.heel][i]);
    return ys.sort((a, b) => a - b)[Math.floor(ys.length * 0.8)];
  })();
  const heelUp = (i: number) => (heelRest - p.y[S.heel][i]) * c.mpp;
  const HEEL = lim(0.02, 0.04, cmS);
  const heel: CheckDef = {
    id: 'heel_lift',
    title: 'Heels lifting',
    norm: `Heel rise ${normOf(HEEL)}`,
    method: 'Rise of the heel point above where it rests when standing.',
    views: ['side', 'oblique'],
    joints: ['heel', 'foot'],
    live: { label: 'Heel up', joints: [S.heel], value: (i) => heelUp(i), show: (v) => (v > 0.01 ? `${Math.round(v * 100)} cm` : 'down') },
    measure: (_k, r) => {
      const v = maxOf(range(r.lo - sec(0.4), r.ce), heelUp);
      return by(HEEL, v, v > 0.01 ? `Heel up ${cm(v)}` : 'Heels down');
    },
    cue: () => 'Keep the whole foot down. Lifting shoes or ankle mobility work help.',
  };

  const barOff = (i: number) => (c.xb[i] - midfootX(i) * c.mpp) * facing;
  const DRIFT = lim(0.06, 0.1, cmS);
  const barDrift = (title: string, cueText: string): CheckDef => ({
    id: 'bar_path',
    title,
    norm: `Off line ${normOf(DRIFT)}`,
    method: 'Furthest the bar point moves forward or back from where it sits over the middle of the foot during the rep.',
    views: ['side', 'oblique'],
    joints: ['heel', 'foot', spec.bar === 'wrists' ? 'wrist' : 'shoulder'],
    // the reading is drift from where the bar started; live, where it is against mid-foot
    live: {
      label: 'Bar vs mid-foot',
      joints: spec.bar === 'wrists' ? [L.wrist, R.wrist] : [L.shoulder, R.shoulder],
      value: (i) => barOff(i),
      show: (v) => (Math.abs(v) < 0.01 ? 'over it' : `${Math.round(Math.abs(v) * 100)} cm ${v > 0 ? 'ahead' : 'behind'}`),
    },
    measure: (_k, r) => {
      const off = barOff;
      const idx = spec.startsWith === 'concentric' ? range(r.cs, r.ce) : range(r.lo - sec(0.6), r.ce);
      refAt = spec.startsWith === 'concentric' ? r.cs : clampI(r.lo - sec(0.6));
      const ref = off(refAt);
      const v = maxOf(idx, (i) => Math.abs(off(i) - ref));
      return by(DRIFT, v, `Moved ${cm(v)} off line`);
    },
    cue: () => cueText,
  });

  const lockoutKnee = (warn: number, fault: number): CheckDef => ({
    id: 'lockout',
    title: 'Lockout',
    norm: `Knee and hip ${normOf(lim(warn, fault, dg, false))}`,
    method: 'Straightest knee and hip angle at the top of the rep (180° = straight).',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip', 'knee', 'ankle'],
    live: {
      label: 'Knee · hip',
      joints: [S.knee],
      value: (i) => Math.min(kneeAng(i), ang(S.shoulder, S.hip, S.knee, i)),
      show: (_v, i) => `${Math.round(kneeAng(i))}° · ${Math.round(ang(S.shoulder, S.hip, S.knee, i))}°`,
    },
    measure: (_k, r) => {
      const knee = maxOf(top(r), (i) => ang(S.hip, S.knee, S.ankle, i));
      const hip = maxOf(top(r), (i) => ang(S.shoulder, S.hip, S.knee, i));
      const v = Math.min(knee, hip);
      return grade(v, warn, fault, `Knee ${Math.round(knee)}°, hip ${Math.round(hip)}°`, false);
    },
    cue: () => 'Finish every rep: stand fully tall, squeeze the glutes at the top.',
  });

  const leanBack = (warn: number, fault: number, when: 'top' | 'rise'): CheckDef => ({
    id: 'lean_back',
    title: when === 'top' ? 'Leaning back at the top' : 'Leaning back to press',
    norm: `Lean back ${normOf(lim(warn, fault, dg))}`,
    method: 'How far the shoulders go behind the hips, as an angle from upright.',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip', 'heel', 'foot'],
    live: { label: 'Torso lean', joints: [S.shoulder], value: (i) => -trunk(i), show: (v) => leanText(-v) },
    measure: (_k, r) => {
      const v = -minOf(when === 'top' ? top(r) : rise(r), trunk);
      return grade(v, warn, fault, v > 1 ? `${Math.round(v)}° back` : 'Upright');
    },
    cue: () => (when === 'top' ? 'Stand tall at the top; don’t lean back.' : 'Squeeze glutes and abs so the ribs stay down as you press.'),
  });

  const elbowTop = (warn: number, fault: number): CheckDef => ({
    id: 'lockout',
    title: 'Lockout',
    norm: `Elbow ${normOf(lim(warn, fault, dg, false))}`,
    method: 'Straightest elbow angle at the top of the rep (180° = straight arm).',
    views: spec.id === 'bench' ? ['side', 'oblique'] : ['side', 'oblique', 'front'],
    joints: ['shoulder', 'elbow', 'wrist'],
    live: { label: 'Elbow', joints: [S.elbow], value: elbowAng, show: degText },
    measure: (_k, r) => {
      const v = maxOf(top(r), elbowAng);
      return grade(v, warn, fault, `Elbow ${Math.round(v)}°`, false);
    },
    cue: () => 'Press all the way to straight arms before the next rep.',
  });

  const defs: CheckDef[] = [];
  switch (spec.id) {
    case 'back_squat':
    case 'front_squat':
      defs.push(
        depth,
        hipsShoot,
        valgus,
        shift,
        heel,
        barDrift('Bar path', 'Keep the bar over the middle of the foot all the way down and up.'),
        lockoutKnee(165, 155),
      );
      break;
    case 'deadlift':
      defs.push(
        hipsShoot,
        barDrift('Bar close to the body', 'Keep the bar dragging up the shins and thighs.'),
        lockoutKnee(165, 155),
        leanBack(8, 15, 'top'),
        shift,
      );
      break;
    case 'rdl':
      defs.push(
        barDrift('Bar close to the body', 'Slide the bar down the thighs; push the hips back.'),
        {
          id: 'soft_knees',
          title: 'Hinge, not squat',
          norm: `Knee ${normOf(lim(145, 130, dg, false))} at the bottom`,
          method: 'Most bent knee angle at the bottom. Under 140° the lift turns into a squat.',
          views: ['side', 'oblique'],
          joints: ['hip', 'knee', 'ankle'],
          live: { label: 'Knee', joints: [S.knee], value: kneeAng, show: degText },
          measure: (_k, r) => {
            const v = minOf(bottom(r), kneeAng);
            return grade(v, 145, 130, `Knee ${Math.round(v)}° at the bottom`, false);
          },
          cue: () => 'Keep a soft, fixed knee bend and push the hips back.',
        },
        lockoutKnee(165, 155),
      );
      break;
    case 'bench':
      defs.push(elbowTop(155, 145), {
        id: 'uneven',
        title: 'Even press',
        norm: `Gap ${normOf(lim(0.04, 0.07, cmS))}`,
        method: 'Height difference between the two hands while pressing (film from behind the head or the feet).',
        views: ['front'],
        joints: ['wrist'],
        both: true,
        live: { label: 'Hands level', joints: [L.wrist, R.wrist], value: (i) => Math.abs(p.y[L.wrist][i] - p.y[R.wrist][i]) * c.mpp, show: (v) => `${Math.round(v * 100)} cm apart` },
        measure: (_k, r) => {
          const v = maxOf(rise(r), (i) => Math.abs(p.y[L.wrist][i] - p.y[R.wrist][i]) * c.mpp);
          return grade(v, 0.04, 0.07, `${cm(v)} between hands`);
        },
        cue: () => 'Press both sides evenly; check grip width is the same on each side.',
      });
      break;
    case 'ohp': {
      // Strict press or push press? Decided over the whole set before anything is graded:
      // when most reps dip clearly, it's a push press and the dip is its technique, not a fault.
      const dipKnee = (r: RepWindow) => minOf(range(r.cs - sec(0.3), r.ce), kneeAng);
      const kneeLive: LiveDef = { label: 'Knee', joints: [S.knee], value: kneeAng, show: degText };
      const STRICT = lim(165, 155, dg, false);
      const kneesSeen = ['side', 'oblique'].includes(view) && (['hip', 'knee', 'ankle'] as const).every((j) => p.vis[S[j]] >= 0.5);
      const dips = kneesSeen ? c.reps.map(dipKnee) : [];
      const measured = dips.filter((v) => Number.isFinite(v));
      const dipped = measured.filter((v) => v < STRICT.fault);
      if (measured.length && dipped.length >= Math.ceil(0.6 * measured.length)) {
        const lo = Math.round(Math.min(...dipped));
        const hi = Math.round(Math.max(...dipped));
        variant = {
          id: 'push_press',
          name: 'Push press',
          evidence: `Knees bent to ${lo === hi ? `${lo}°` : `${lo}–${hi}°`} just before the drive on ${dipped.length} of ${measured.length} rep${measured.length === 1 ? '' : 's'}. A strict press keeps them at ${STRICT.warn}° or straighter, so this is a push press: the leg drive is measured, not scored.`,
        };
        // Forward tip of the torso from the rack to the bottom of the dip: the dip should go straight down.
        const DIP_TORSO = lim(8, 15, dg);
        defs.push(
          {
            id: 'dip_depth',
            title: 'Dip depth (knee)',
            norm: 'Push press: a short dip, measured not scored. A strict press stays at 165° or straighter',
            method: 'Most bent knee angle just before and during the drive.',
            views: ['side', 'oblique'],
            joints: ['hip', 'knee', 'ankle'],
            live: kneeLive,
            measure: (_k, r) => {
              const v = dipKnee(r);
              if (!Number.isFinite(v)) return NV;
              return v < STRICT.fault ? { status: 'variant', value: v, text: `Knee ${Math.round(v)}°` } : { status: 'note', value: v, text: `No dip, knee ${Math.round(v)}°` };
            },
            cue: () => '',
          },
          {
            id: 'dip_torso',
            title: 'Torso in the dip',
            norm: `Forward tip ${normOf(DIP_TORSO)}`,
            method: 'Change in forward trunk lean from the rack position to the bottom of the dip.',
            views: ['side', 'oblique'],
            joints: ['shoulder', 'hip'],
            // the reading is a change from the rack; live, the lean itself
            live: { label: 'Torso lean', joints: [S.shoulder], value: (i) => trunk(i), show: (v) => leanText(v) },
            measure: (_k, r) => {
              refAt = clampI(r.lo - sec(0.6));
              const ref = trunk(refAt);
              const v = maxOf(range(r.lo - sec(0.4), r.cs + sec(0.05)), trunk) - ref;
              if (!Number.isFinite(v)) return NV;
              return by(DIP_TORSO, v, v > 1 ? `${Math.round(v)}° forward` : 'Upright');
            },
            cue: () => 'Dip straight down with the chest up and weight over the mid-foot, then drive up through the bar.',
          },
        );
      } else {
        defs.push({
          id: 'leg_drive',
          title: 'Strict (no leg drive)',
          norm: `Knee ${normOf(STRICT)}`,
          method: 'Most bent knee angle just before and during the press. A dip turns it into a push press.',
          views: ['side', 'oblique'],
          joints: ['hip', 'knee', 'ankle'],
          live: kneeLive,
          measure: (_k, r) => {
            const v = dipKnee(r);
            return by(STRICT, v, `Knee ${Math.round(v)}°`);
          },
          cue: () => 'Lock the knees and squeeze the glutes; press with the arms only.',
        });
      }
      defs.push(
        leanBack(10, 15, 'rise'),
        {
          id: 'bar_forward',
          title: 'Bar over the shoulders',
          norm: `Hands ${normOf(lim(0.08, 0.12, cmS))} in front`,
          method: 'Horizontal distance of the hands from the shoulders at the top.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'wrist'],
          live: { label: 'Hands ahead of shoulder', joints: [S.wrist], value: (i) => Math.abs(p.x[S.wrist][i] - p.x[S.shoulder][i]) * c.mpp, show: (v) => `${Math.round(v * 100)} cm` },
          measure: (_k, r) => {
            const v = minOf(top(r), (i) => Math.abs(p.x[S.wrist][i] - p.x[S.shoulder][i]) * c.mpp);
            return grade(v, 0.08, 0.12, `${cm(v)} in front`);
          },
          cue: () => 'Finish with the bar over the back of the neck, head through.',
        },
        elbowTop(160, 150),
      );
      break;
    }
    case 'pullup': {
      const noseOver = (i: number) => {
        const hands = (p.y[L.wrist][i] + p.y[R.wrist][i]) / 2;
        const wy = Number.isFinite(hands) ? hands : p.y[S.wrist][i];
        return (wy - p.y[0][i]) * c.mpp;
      };
      defs.push(
        {
          id: 'chin_over',
          title: 'Chin over the bar',
          norm: 'Nose level with the hands or higher; borderline to 3 cm short',
          method: 'Highest point of the nose against the hands at the top of each rep.',
          views: ['front', 'oblique', 'side'],
          joints: ['wrist', 'shoulder'],
          live: { label: 'Nose vs hands', joints: [0], value: (i) => noseOver(i), show: (v) => `${Math.round(Math.abs(v) * 100)} cm ${v >= 0 ? 'over' : 'under'}` },
          measure: (_k, r) => {
            const v = maxOf(top(r), noseOver);
            return grade(v, 0, -0.03, v >= 0 ? `Nose ${cm(v)} over the hands` : `Nose ${cm(-v)} short`, false);
          },
          cue: () => 'Pull until the chin clears the bar on every rep.',
        },
        {
          id: 'full_hang',
          title: 'Full hang at the bottom',
          norm: `Elbow ${normOf(lim(150, 135, dg, false))}`,
          method: 'Straightest elbow angle at the bottom of each rep (180° = dead hang).',
          views: ['front', 'oblique', 'side'],
          joints: ['shoulder', 'elbow', 'wrist'],
          live: { label: 'Elbow', joints: [S.elbow], value: elbowAng, show: degText },
          measure: (_k, r) => {
            const v = maxOf(range(r.lo - sec(0.4), r.cs + sec(0.1)), elbowAng);
            return grade(v, 150, 135, `Elbow ${Math.round(v)}°`, false);
          },
          cue: () => 'Lower all the way to straight arms between reps.',
        },
        {
          id: 'kipping',
          title: 'Strict (no kip)',
          norm: `Hip swing ${normOf(lim(20, 35, dg))}`,
          method: 'Swing of the hip angle during the pull (side view).',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'hip', 'knee'],
          // the reading is the swing (largest minus smallest); live, the hip angle itself
          live: { label: 'Hip angle', joints: [S.hip], value: (i) => ang(S.shoulder, S.hip, S.knee, i), show: degText },
          measure: (_k, r) => {
            const idx = range(r.lo - sec(0.3), r.ce);
            const f = (i: number) => ang(S.shoulder, S.hip, S.knee, i);
            const v = maxOf(idx, f) - minOf(idx, f);
            return grade(v, 20, 35, `Hips swing ${Math.round(v)}°`);
          },
          cue: () => 'Keep legs still and core tight; pull with the back.',
        },
      );
      break;
    }
    case 'pushup':
      defs.push(
        {
          id: 'depth',
          title: 'Depth',
          norm: `Elbow ${normOf(lim(95, 110, dg))} at the bottom`,
          method: 'Most bent elbow angle at the bottom. 90° or less is a full rep.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'elbow', 'wrist'],
          live: { label: 'Elbow', joints: [S.elbow], value: elbowAng, show: degText },
          measure: (_k, r) => {
            const v = minOf(bottom(r), elbowAng);
            return grade(v, 95, 110, `Elbow ${Math.round(v)}°`);
          },
          cue: () => 'Lower until the chest is a fist from the floor.',
        },
        {
          id: 'body_line',
          title: 'Straight body',
          norm: `Bend at the hip ${normOf(lim(10, 15, dg))}`,
          method: 'Bend at the hip between the shoulder–hip and hip–ankle lines during the rep.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'hip', 'ankle'],
          live: { label: 'Body bend', joints: [S.hip], value: (i) => 180 - ang(S.shoulder, S.hip, S.ankle, i), show: (v) => (v < 5 ? 'Straight' : degText(v)) },
          measure: (_k, r) => {
            let worst = NaN;
            let sag = 0;
            for (const i of range(r.lo - sec(0.5), r.ce)) {
              const a = ang(S.shoulder, S.hip, S.ankle, i);
              if (!Number.isFinite(a)) continue;
              const dev = 180 - a;
              if (!(dev <= worst)) {
                worst = dev;
                lastAt = i;
                const tt = (p.x[S.hip][i] - p.x[S.shoulder][i]) / (p.x[S.ankle][i] - p.x[S.shoulder][i]);
                const lineY = p.y[S.shoulder][i] + tt * (p.y[S.ankle][i] - p.y[S.shoulder][i]);
                sag = p.y[S.hip][i] > lineY ? 1 : -1;
              }
            }
            return grade(worst, 10, 15, worst < 5 ? 'Straight' : `${Math.round(worst)}° ${sag > 0 ? 'hip sag' : 'hips piked'}`);
          },
          cue: () => 'Brace abs and glutes so shoulders, hips and ankles stay in one line.',
        },
        elbowTop(155, 145),
      );
      break;
    default:
      break;
  }

  const checks = defs.map((d): CheckResult => {
    const viewOk = d.views.includes(view);
    const visOk = d.joints.every((j) => {
      const js = d.both ? [SIDE.left[j], SIDE.right[j]] : [S[j]];
      return js.every((n) => p.vis[n] >= 0.5);
    });
    let reason: string | undefined;
    if (!viewOk) reason = `Needs a ${d.views.filter((v) => v !== 'oblique').join(' or ')} view.`;
    else if (!visOk) reason = 'The joints it needs were out of frame or hidden.';
    const perRep = c.reps.map((r, k) => {
      if (reason) return NV;
      lastAt = refAt = -1;
      const rc = d.measure(k, r);
      if (rc.status === 'not_visible' || lastAt < 0) return rc;
      return { ...rc, at: p.t[lastAt], ...(refAt >= 0 ? { ref: p.t[refAt] } : {}) };
    });
    return summarise(d, perRep, reason, c.reps.length);
  });
  if (!opts.live) return { checks, variant };
  // One row per quantity: checks that read the same thing (elbow at the bottom and at lockout) share it.
  const live: LiveRow[] = [];
  defs.forEach((d, k) => {
    if (!d.live || checks[k].status === 'not_visible') return;
    const same = live.find((r) => r.label === d.live!.label);
    if (same) return void same.ids.push(d.id);
    const L2 = d.live;
    const values = Array.from({ length: p.n }, (_, i) => L2.value(i));
    live.push({ ids: [d.id], label: L2.label, joints: L2.joints, values, show: (i) => (Number.isFinite(values[i]) ? L2.show(values[i], i) : '–') });
  });
  return { checks, variant, live };
}

function summarise(d: Pick<CheckDef, 'id' | 'title' | 'method' | 'norm' | 'cue'>, perRep: RepCheck[], reason: string | undefined, reps: number): CheckResult {
  const worst = perRep.reduce<CheckStatus>((w, x) => (RANK[x.status] > RANK[w] ? x.status : w), 'not_visible');
  const flagged = perRep.filter((x) => x.status === 'warn' || x.status === 'fault');
  return {
    id: d.id,
    title: d.title,
    method: d.method,
    norm: d.norm,
    status: worst,
    perRep,
    cue: flagged.length ? d.cue(flagged) : null,
    reason: reason ?? (worst === 'not_visible' && reps ? 'Couldn’t measure it in these reps.' : undefined),
  };
}

/** Lowering: under 0.8 s is borderline (the bar was dropped rather than lowered). Never a fix. */
export const LOWERING = lim(0.8, 0, (v) => `${v} s`, false);

/**
 * How long each rep took to lower, from the rep timings. Graded on lifts where a controlled
 * lowering is part of the technique; a deadlift (or an unknown lift) only gets the number.
 */
export function loweringCheck(spec: ExerciseSpec, reps: RepResult[]): CheckResult {
  const graded = spec.id !== 'deadlift' && spec.id !== 'other';
  const perRep = reps.map((r): RepCheck => {
    const v = r.eccentricSec;
    if (v == null || !Number.isFinite(v)) return NV;
    const text = `${v.toFixed(1)} s`;
    if (!graded) return { status: 'note', value: v, text };
    return { status: v < LOWERING.warn ? 'warn' : 'good', value: v, text };
  });
  return summarise(
    {
      id: 'lowering',
      title: 'Lowering',
      method:
        spec.startsWith === 'eccentric'
          ? 'Time the bar takes to come down into each rep, counted while it moves faster than a tenth of its top speed down.'
          : 'Time the bar takes to come down after each rep, counted while it moves faster than a tenth of its top speed down. A rest in the rack and the next dip aren’t counted.',
      norm: graded ? `≥ ${LOWERING.show(LOWERING.warn)}; faster is borderline. Shown, not scored` : 'Measured, not scored for this lift',
      cue: () => 'Lower under control: about a second or more on the way down.',
    },
    perRep,
    undefined,
    reps.length,
  );
}
