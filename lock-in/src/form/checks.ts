/**
 * Technique checks. Each one says what it measures, which camera views can see it, and
 * grades every rep good / warn / fault. A check that the camera can't see is reported
 * as "not visible" instead of being guessed.
 */
import type { Prepared } from './analyze';
import type { ExerciseSpec } from './exercises';
import { SIDE, type Side } from './landmarks';
import { angle, median } from './signal';
import type { CheckResult, CheckStatus, RepCheck, View } from './types';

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
  measure: (k: number, rep: RepWindow) => RepCheck;
  cue: (worst: RepCheck[]) => string;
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

const RANK: Record<CheckStatus, number> = { not_visible: 0, good: 1, warn: 2, fault: 3 };

export function runChecks(c: CheckContext): CheckResult[] {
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
  const maxOf = (idx: number[], f: (i: number) => number) => {
    let m = NaN;
    for (const i of idx) {
      const v = f(i);
      if (Number.isFinite(v) && !(v <= m)) m = v;
    }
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
  const depth: CheckDef = {
    id: 'depth',
    title: 'Depth',
    method: 'Lowest hip-joint height against the knee joint, as an angle of the thigh to the floor (0° = parallel). Side view only: from the front, perspective makes the knee look lower than it is.',
    views: ['side', 'oblique'],
    joints: ['hip', 'knee'],
    measure: (_k, r) => {
      const thigh = (i: number) => {
        const a = Math.asin(Math.max(-1, Math.min(1, (p.y[S.hip][i] - p.y[S.knee][i]) / thighL)));
        if (view === 'side') return deg(a);
        const b = Math.asin(Math.max(-1, Math.min(1, (p.y[O.hip][i] - p.y[O.knee][i]) / thighR)));
        return Number.isFinite(b) ? deg((a + b) / 2) : deg(a);
      };
      const v = maxOf(bottom(r), thigh);
      if (!Number.isFinite(v)) return NV;
      const text = v >= 0 ? `${Math.round(v)}° below parallel` : `${Math.round(-v)}° above parallel`;
      return grade(v, -3, -10, text, false);
    },
    cue: () => 'Sit a little deeper: hip joint level with or below the knee.',
  };

  const hipsShoot: CheckDef = {
    id: 'hips_shoot',
    title: 'Hips rising first',
    method: 'Change in forward trunk lean from the hips’ lowest point through the first 40% of the way up. If the hips rise faster than the shoulders, the chest tips forward.',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip'],
    measure: (_k, r) => {
      // Start from the hips' lowest point: when the hips shoot up the bar can keep sinking,
      // so the bar's low point already has some of the tip in it.
      let bottomI = r.lo;
      for (const i of range(r.lo - sec(0.5), r.lo + sec(0.3))) if (p.y[S.hip][i] > (p.y[S.hip][bottomI] ?? -Infinity)) bottomI = i;
      const from = Math.min(bottomI, r.lo);
      const t0 = trunk(bottomI);
      const v = maxOf(range(from, Math.max(r.early, bottomI)), trunk) - t0;
      return grade(v, 8, 15, `Chest tipped ${Math.max(0, Math.round(v))}° forward`);
    },
    cue: () => 'Drive chest and hips up together. Push the floor away; don’t lift the hips first.',
  };

  const valgus: CheckDef = {
    id: 'knee_valgus',
    title: 'Knees caving in',
    method: 'Narrowest knee width against ankle width while the knees are bent (front view). Below 0.9 the knees are inside the feet.',
    views: ['front'],
    joints: ['knee', 'ankle'],
    both: true,
    measure: (_k, r) => {
      const ratio = (i: number) => {
        const kw = Math.abs(p.x[L.knee][i] - p.x[R.knee][i]);
        const aw = Math.abs(p.x[L.ankle][i] - p.x[R.ankle][i]);
        return fin(kw, aw) && aw > 0 ? kw / aw : NaN;
      };
      const v = minOf(range(r.lo - sec(0.15), r.early + sec(0.1)), ratio);
      return grade(v, 0.9, 0.8, `Knees at ${Math.round(v * 100)}% of ankle width`, false);
    },
    cue: () => 'Push the knees out over the toes on the way up.',
  };

  const shift: CheckDef = {
    id: 'hip_shift',
    title: 'Hips shifting sideways',
    method: 'Sideways travel of the hip centre against the feet from the top to the bottom and back (front view).',
    views: ['front'],
    joints: ['hip', 'ankle'],
    both: true,
    measure: (_k, r) => {
      const off = (i: number) => ((p.x[L.hip][i] + p.x[R.hip][i]) / 2 - (p.x[L.ankle][i] + p.x[R.ankle][i]) / 2) * c.mpp;
      const base = off(clampI(r.hi));
      const start = off(clampI(r.lo - sec(1)));
      const ref = Number.isFinite(start) ? start : base;
      const v = maxOf(range(r.lo - sec(0.3), r.ce), (i) => Math.abs(off(i) - ref));
      return grade(v, 0.04, 0.07, `${cm(v)} sideways`);
    },
    cue: () => 'Keep weight even on both feet. Check for a tight hip or a weaker side.',
  };

  const heel: CheckDef = {
    id: 'heel_lift',
    title: 'Heels lifting',
    method: 'Rise of the heel point above where it rests when standing.',
    views: ['side', 'oblique'],
    joints: ['heel', 'foot'],
    measure: (_k, r) => {
      const ys: number[] = [];
      for (let i = 0; i < p.n; i++) if (Number.isFinite(p.y[S.heel][i])) ys.push(p.y[S.heel][i]);
      const rest = ys.sort((a, b) => a - b)[Math.floor(ys.length * 0.8)];
      const v = maxOf(range(r.lo - sec(0.4), r.ce), (i) => (rest - p.y[S.heel][i]) * c.mpp);
      return grade(v, 0.02, 0.04, v > 0.01 ? `Heel up ${cm(v)}` : 'Heels down');
    },
    cue: () => 'Keep the whole foot down. Lifting shoes or ankle mobility work help.',
  };

  const barDrift = (title: string, cueText: string): CheckDef => ({
    id: 'bar_path',
    title,
    method: 'Furthest the bar point moves forward or back from where it sits over the middle of the foot during the rep.',
    views: ['side', 'oblique'],
    joints: ['heel', 'foot', spec.bar === 'wrists' ? 'wrist' : 'shoulder'],
    measure: (_k, r) => {
      const off = (i: number) => (c.xb[i] - midfootX(i) * c.mpp) * facing;
      const idx = spec.startsWith === 'concentric' ? range(r.cs, r.ce) : range(r.lo - sec(0.6), r.ce);
      const ref = off(spec.startsWith === 'concentric' ? r.cs : clampI(r.lo - sec(0.6)));
      const v = maxOf(idx, (i) => Math.abs(off(i) - ref));
      return grade(v, 0.06, 0.1, `Moved ${cm(v)} off line`);
    },
    cue: () => cueText,
  });

  const lockoutKnee = (warn: number, fault: number): CheckDef => ({
    id: 'lockout',
    title: 'Lockout',
    method: 'Straightest knee and hip angle at the top of the rep (180° = straight).',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip', 'knee', 'ankle'],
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
    method: 'How far the shoulders go behind the hips, as an angle from upright.',
    views: ['side', 'oblique'],
    joints: ['shoulder', 'hip', 'heel', 'foot'],
    measure: (_k, r) => {
      const v = -minOf(when === 'top' ? top(r) : rise(r), trunk);
      return grade(v, warn, fault, v > 1 ? `${Math.round(v)}° back` : 'Upright');
    },
    cue: () => (when === 'top' ? 'Stand tall at the top; don’t lean back.' : 'Squeeze glutes and abs so the ribs stay down as you press.'),
  });

  const elbowTop = (warn: number, fault: number): CheckDef => ({
    id: 'lockout',
    title: 'Lockout',
    method: 'Straightest elbow angle at the top of the rep (180° = straight arm).',
    views: spec.id === 'bench' ? ['side', 'oblique'] : ['side', 'oblique', 'front'],
    joints: ['shoulder', 'elbow', 'wrist'],
    measure: (_k, r) => {
      const v = maxOf(top(r), (i) => ang(S.shoulder, S.elbow, S.wrist, i));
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
          method: 'Most bent knee angle at the bottom. Under 140° the lift turns into a squat.',
          views: ['side', 'oblique'],
          joints: ['hip', 'knee', 'ankle'],
          measure: (_k, r) => {
            const v = minOf(bottom(r), (i) => ang(S.hip, S.knee, S.ankle, i));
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
        method: 'Height difference between the two hands while pressing (film from behind the head or the feet).',
        views: ['front'],
        joints: ['wrist'],
        both: true,
        measure: (_k, r) => {
          const v = maxOf(rise(r), (i) => Math.abs(p.y[L.wrist][i] - p.y[R.wrist][i]) * c.mpp);
          return grade(v, 0.04, 0.07, `${cm(v)} between hands`);
        },
        cue: () => 'Press both sides evenly; check grip width is the same on each side.',
      });
      break;
    case 'ohp':
      defs.push(
        {
          id: 'leg_drive',
          title: 'Strict (no leg drive)',
          method: 'Most bent knee angle just before and during the press. A dip turns it into a push press.',
          views: ['side', 'oblique'],
          joints: ['hip', 'knee', 'ankle'],
          measure: (_k, r) => {
            const v = minOf(range(r.cs - sec(0.3), r.ce), (i) => ang(S.hip, S.knee, S.ankle, i));
            return grade(v, 165, 155, `Knee ${Math.round(v)}°`, false);
          },
          cue: () => 'Lock the knees and squeeze the glutes; press with the arms only.',
        },
        leanBack(10, 15, 'rise'),
        {
          id: 'bar_forward',
          title: 'Bar over the shoulders',
          method: 'Horizontal distance of the hands from the shoulders at the top.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'wrist'],
          measure: (_k, r) => {
            const v = minOf(top(r), (i) => Math.abs(p.x[S.wrist][i] - p.x[S.shoulder][i]) * c.mpp);
            return grade(v, 0.08, 0.12, `${cm(v)} in front`);
          },
          cue: () => 'Finish with the bar over the back of the neck, head through.',
        },
        elbowTop(160, 150),
      );
      break;
    case 'pullup':
      defs.push(
        {
          id: 'chin_over',
          title: 'Chin over the bar',
          method: 'Highest point of the nose against the hands at the top of each rep.',
          views: ['front', 'oblique', 'side'],
          joints: ['wrist', 'shoulder'],
          measure: (_k, r) => {
            const v = maxOf(top(r), (i) => {
              const hands = (p.y[L.wrist][i] + p.y[R.wrist][i]) / 2;
              const wy = Number.isFinite(hands) ? hands : p.y[S.wrist][i];
              return (wy - p.y[0][i]) * c.mpp;
            });
            return grade(v, 0, -0.03, v >= 0 ? `Nose ${cm(v)} over the hands` : `Nose ${cm(-v)} short`, false);
          },
          cue: () => 'Pull until the chin clears the bar on every rep.',
        },
        {
          id: 'full_hang',
          title: 'Full hang at the bottom',
          method: 'Straightest elbow angle at the bottom of each rep (180° = dead hang).',
          views: ['front', 'oblique', 'side'],
          joints: ['shoulder', 'elbow', 'wrist'],
          measure: (_k, r) => {
            const v = maxOf(range(r.lo - sec(0.4), r.cs + sec(0.1)), (i) => ang(S.shoulder, S.elbow, S.wrist, i));
            return grade(v, 150, 135, `Elbow ${Math.round(v)}°`, false);
          },
          cue: () => 'Lower all the way to straight arms between reps.',
        },
        {
          id: 'kipping',
          title: 'Strict (no kip)',
          method: 'Swing of the hip angle during the pull (side view).',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'hip', 'knee'],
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
    case 'pushup':
      defs.push(
        {
          id: 'depth',
          title: 'Depth',
          method: 'Most bent elbow angle at the bottom. 90° or less is a full rep.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'elbow', 'wrist'],
          measure: (_k, r) => {
            const v = minOf(bottom(r), (i) => ang(S.shoulder, S.elbow, S.wrist, i));
            return grade(v, 95, 110, `Elbow ${Math.round(v)}°`);
          },
          cue: () => 'Lower until the chest is a fist from the floor.',
        },
        {
          id: 'body_line',
          title: 'Straight body',
          method: 'Bend at the hip between the shoulder–hip and hip–ankle lines during the rep.',
          views: ['side', 'oblique'],
          joints: ['shoulder', 'hip', 'ankle'],
          measure: (_k, r) => {
            let worst = NaN;
            let sag = 0;
            for (const i of range(r.lo - sec(0.5), r.ce)) {
              const a = ang(S.shoulder, S.hip, S.ankle, i);
              if (!Number.isFinite(a)) continue;
              const dev = 180 - a;
              if (!(dev <= worst)) {
                worst = dev;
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

  return defs.map((d) => {
    const viewOk = d.views.includes(view);
    const visOk = d.joints.every((j) => {
      const js = d.both ? [SIDE.left[j], SIDE.right[j]] : [S[j]];
      return js.every((n) => p.vis[n] >= 0.5);
    });
    let reason: string | undefined;
    if (!viewOk) reason = `Needs a ${d.views.filter((v) => v !== 'oblique').join(' or ')} view.`;
    else if (!visOk) reason = 'The joints it needs were out of frame or hidden.';
    const perRep = c.reps.map((r, k) => (reason ? NV : d.measure(k, r)));
    const worst = perRep.reduce<CheckStatus>((w, x) => (RANK[x.status] > RANK[w] ? x.status : w), 'not_visible');
    const flagged = perRep.filter((x) => x.status === 'warn' || x.status === 'fault');
    return {
      id: d.id,
      title: d.title,
      method: d.method,
      status: worst,
      perRep,
      cue: flagged.length ? d.cue(flagged) : null,
      reason: reason ?? (worst === 'not_visible' && c.reps.length ? 'Couldn’t measure it in these reps.' : undefined),
    };
  });
}
