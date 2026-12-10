/**
 * Turns a pose track into reps, bar speed and graded technique.
 *
 * Pipeline: gap-fill and low-pass every landmark (6 Hz zero-phase Butterworth) → pick the
 * camera view and the side nearest the camera → metres-per-pixel from limb lengths →
 * bar height over time → reps from the up/down pattern → per-rep velocity and phase
 * timing → technique checks gated by camera view → score.
 */
import { runChecks, type RepWindow } from './checks';
import { EXERCISES } from './exercises';
import { SIDE, type Side } from './landmarks';
import { derivative, fillGaps, linearFit, lowpass, mean, median, percentile } from './signal';
import type { Confidence, ExerciseId, FormAnalysis, PoseTrack, RepResult, View } from './types';

export interface AnalyzeOptions {
  /** Standing height in cm. Makes distances and speeds more accurate. */
  heightCm?: number;
}

/** Below this visibility a landmark is treated as not seen. */
const MIN_VIS = 0.5;
/** Velocity that counts as moving (m/s). */
const V_ON = 0.05;

export interface Prepared {
  n: number;
  fs: number;
  t: number[];
  /** Pixel coordinates per landmark (filtered, NaN when unseen). */
  x: number[][];
  y: number[][];
  /** World coordinates per landmark (metres, filtered). */
  wx: number[][];
  wy: number[][];
  wz: number[][];
  /** Mean visibility per landmark over all frames (0 when no person). */
  vis: number[];
  tracked: number;
}

export function prepare(track: PoseTrack): Prepared {
  const n = track.frames.length;
  const fs = track.fps;
  const maxGap = Math.max(1, Math.round(0.3 * fs));
  const x: number[][] = [];
  const y: number[][] = [];
  const wx: number[][] = [];
  const wy: number[][] = [];
  const wz: number[][] = [];
  const vis: number[] = [];
  for (let j = 0; j < 33; j++) {
    const rx: number[] = [];
    const ry: number[] = [];
    const rwx: number[] = [];
    const rwy: number[] = [];
    const rwz: number[] = [];
    let vsum = 0;
    for (const f of track.frames) {
      const v = f.img ? f.img[j * 4 + 3] : 0;
      vsum += v;
      const seen = !!f.img && v >= MIN_VIS;
      rx.push(seen ? f.img![j * 4] * track.width : NaN);
      ry.push(seen ? f.img![j * 4 + 1] * track.height : NaN);
      const ws = seen && !!f.world;
      rwx.push(ws ? f.world![j * 3] : NaN);
      rwy.push(ws ? f.world![j * 3 + 1] : NaN);
      rwz.push(ws ? f.world![j * 3 + 2] : NaN);
    }
    const clean = (s: number[]) => lowpass(fillGaps(s, maxGap), fs);
    x.push(clean(rx));
    y.push(clean(ry));
    wx.push(clean(rwx));
    wy.push(clean(rwy));
    wz.push(clean(rwz));
    vis.push(n ? vsum / n : 0);
  }
  return { n, fs, t: track.frames.map((f) => f.t), x, y, wx, wy, wz, vis, tracked: n ? track.frames.filter((f) => f.img).length / n : 0 };
}

const fin = (...v: number[]) => v.every((k) => Number.isFinite(k));

/** Average of left and right, or whichever side is seen. */
function mid(a: number[], b: number[]): number[] {
  return a.map((v, i) => (fin(v, b[i]) ? (v + b[i]) / 2 : fin(v) ? v : b[i]));
}

export function nearSide(p: Prepared): Side {
  const score = (s: Side) => {
    const S = SIDE[s];
    return [S.shoulder, S.elbow, S.wrist, S.hip, S.knee, S.ankle].reduce((sum, j) => sum + p.vis[j], 0);
  };
  return score('left') >= score('right') ? 'left' : 'right';
}

/** Side, front or in between, from how wide the shoulders and hips look against the torso. */
export function detectView(p: Prepared): { view: View; ratio: number } {
  const L = SIDE.left;
  const R = SIDE.right;
  const ratios: number[] = [];
  for (let i = 0; i < p.n; i++) {
    const sw = Math.hypot(p.x[L.shoulder][i] - p.x[R.shoulder][i], p.y[L.shoulder][i] - p.y[R.shoulder][i]);
    const hw = Math.hypot(p.x[L.hip][i] - p.x[R.hip][i], p.y[L.hip][i] - p.y[R.hip][i]);
    const smx = (p.x[L.shoulder][i] + p.x[R.shoulder][i]) / 2;
    const smy = (p.y[L.shoulder][i] + p.y[R.shoulder][i]) / 2;
    const hmx = (p.x[L.hip][i] + p.x[R.hip][i]) / 2;
    const hmy = (p.y[L.hip][i] + p.y[R.hip][i]) / 2;
    const torso = Math.hypot(smx - hmx, smy - hmy);
    if (fin(sw, hw, torso) && torso > 0) ratios.push((sw + hw) / 2 / torso);
  }
  // A side-on body hides the far shoulder and hip: no pairs means side view.
  if (ratios.length < p.n * 0.2) return { view: 'side', ratio: 0 };
  const ratio = median(ratios);
  return { view: ratio < 0.22 ? 'side' : ratio > 0.38 ? 'front' : 'oblique', ratio };
}

/** Joint-centre segment lengths as a share of standing height (Winter, Biomechanics of Human Movement). */
const SEGMENTS: { a: 'shoulder' | 'elbow' | 'hip' | 'knee'; b: 'elbow' | 'wrist' | 'knee' | 'ankle'; ratio: number }[] = [
  { a: 'shoulder', b: 'elbow', ratio: 0.186 },
  { a: 'elbow', b: 'wrist', ratio: 0.146 },
  { a: 'hip', b: 'knee', ratio: 0.245 },
  { a: 'knee', b: 'ankle', ratio: 0.246 },
];

/**
 * Metres per pixel. Each limb's true length (from height, or from the 3D world landmarks)
 * is divided by its longest on-screen length over the clip, when it is most square to the
 * camera. The median over limbs ignores ones that never face the camera.
 */
export function metresPerPixel(p: Prepared, heightCm?: number): { mpp: number; from: 'height' | 'model' } {
  const ratios: number[] = [];
  for (const side of ['left', 'right'] as const) {
    const S = SIDE[side];
    for (const seg of SEGMENTS) {
      const a = S[seg.a];
      const b = S[seg.b];
      const px: number[] = [];
      const w: number[] = [];
      for (let i = 0; i < p.n; i++) {
        const d = Math.hypot(p.x[a][i] - p.x[b][i], p.y[a][i] - p.y[b][i]);
        if (fin(d)) px.push(d);
        const dw = Math.hypot(p.wx[a][i] - p.wx[b][i], p.wy[a][i] - p.wy[b][i], p.wz[a][i] - p.wz[b][i]);
        if (fin(dw)) w.push(dw);
      }
      if (px.length < p.n * 0.3) continue;
      const len = heightCm ? (heightCm / 100) * seg.ratio : median(w);
      const longest = percentile(px, 0.9);
      if (fin(len, longest) && longest > 0) ratios.push(len / longest);
    }
  }
  return { mpp: ratios.length ? median(ratios) : NaN, from: heightCm ? 'height' : 'model' };
}

interface Extreme {
  i: number;
  kind: 'low' | 'high';
}

/** Turning points with hysteresis: a move only counts once it reverses by more than `h`. */
export function turningPoints(s: number[], h: number): Extreme[] {
  const out: Extreme[] = [];
  const first = s.findIndex((v) => Number.isFinite(v));
  if (first < 0) return out;
  let hi = first;
  let lo = first;
  let state: 'init' | 'up' | 'down' = 'init';
  for (let i = first + 1; i < s.length; i++) {
    const v = s[i];
    if (!Number.isFinite(v)) continue;
    if (state === 'init') {
      if (v > s[hi]) hi = i;
      if (v < s[lo]) lo = i;
      if (s[hi] - s[lo] > h) {
        if (hi > lo) {
          out.push({ i: lo, kind: 'low' });
          state = 'up';
        } else {
          out.push({ i: hi, kind: 'high' });
          state = 'down';
        }
      }
    } else if (state === 'up') {
      if (v > s[hi]) hi = i;
      else if (s[hi] - v > h) {
        out.push({ i: hi, kind: 'high' });
        lo = i;
        state = 'down';
      }
    } else {
      if (v < s[lo]) lo = i;
      else if (v - s[lo] > h) {
        out.push({ i: lo, kind: 'low' });
        hi = i;
        state = 'up';
      }
    }
  }
  const last = out[out.length - 1];
  if (state === 'up' && last && s[hi] - s[last.i] > h) out.push({ i: hi, kind: 'high' });
  if (state === 'down' && last && s[last.i] - s[lo] > h) out.push({ i: lo, kind: 'low' });
  return out;
}

const gradeOf = (score: number): RepResult['grade'] => (score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F');

export function analyze(track: PoseTrack, exercise: ExerciseId, opts: AnalyzeOptions = {}): FormAnalysis {
  const spec = EXERCISES[exercise];
  const p = prepare(track);
  const fs = p.fs;
  const { view } = detectView(p);
  const near = nearSide(p);
  const { mpp, from } = metresPerPixel(p, opts.heightCm);

  const L = SIDE.left;
  const R = SIDE.right;
  const barJ = spec.bar === 'shoulders' ? [L.shoulder, R.shoulder] : [L.wrist, R.wrist];
  const barYpx = mid(p.y[barJ[0]], p.y[barJ[1]]);
  const barXpx = mid(p.x[barJ[0]], p.x[barJ[1]]);
  const h = barYpx.map((v) => -v * mpp);
  const xb = barXpx.map((v) => v * mpp);
  const v = derivative(h, fs);

  // ── reps ──
  const range = percentile(h, 0.97) - percentile(h, 0.03);
  const ext = fin(range) && range >= spec.minRom * 0.6 ? turningPoints(h, Math.max(0.25 * range, 0.04)) : [];
  const moves: { lo: number; hi: number; amp: number }[] = [];
  for (let k = 0; k + 1 < ext.length; k++) {
    if (ext[k].kind === 'low' && ext[k + 1].kind === 'high') moves.push({ lo: ext[k].i, hi: ext[k + 1].i, amp: h[ext[k + 1].i] - h[ext[k].i] });
  }
  const maxAmp = Math.max(0, ...moves.map((m) => m.amp));
  const kept = moves.filter((m) => m.amp >= Math.max(spec.minRom * 0.5, 0.35 * maxAmp));
  const fullAmp = median(kept.map((m) => m.amp));

  const windows: RepWindow[] = [];
  const reps: RepResult[] = [];
  for (const m of kept) {
    let pv = m.lo;
    for (let i = m.lo; i <= m.hi; i++) if (fin(v[i]) && v[i] > (fin(v[pv]) ? v[pv] : -Infinity)) pv = i;
    let cs = pv;
    while (cs - 1 >= m.lo && fin(v[cs - 1]) && v[cs - 1] > V_ON) cs--;
    let ce = pv;
    while (ce + 1 <= m.hi && fin(v[ce + 1]) && v[ce + 1] > V_ON) ce++;
    if (ce <= cs) continue;
    const dur = p.t[ce] - p.t[cs];
    const mcv = (h[ce] - h[cs]) / dur;

    // eccentric: the descent into this rep (squat, bench) or out of it (deadlift, OHP, pull-up)
    let es = -1;
    let ee = -1;
    if (spec.startsWith === 'eccentric') {
      const prevHigh = [...ext].reverse().find((e) => e.kind === 'high' && e.i < m.lo);
      if (prevHigh) {
        es = prevHigh.i;
        while (es < m.lo && !(fin(v[es]) && v[es] < -V_ON)) es++;
        ee = m.lo;
        while (ee > es && !(fin(v[ee]) && v[ee] < -V_ON)) ee--;
      }
    } else {
      const nextLow = ext.find((e) => e.kind === 'low' && e.i > m.hi);
      if (nextLow) {
        es = m.hi;
        while (es < nextLow.i && !(fin(v[es]) && v[es] < -V_ON)) es++;
        ee = nextLow.i;
        while (ee > es && !(fin(v[ee]) && v[ee] < -V_ON)) ee--;
      }
    }
    const eccentricSec = es >= 0 && ee > es ? p.t[ee] - p.t[es] : null;
    const pauseSec = spec.startsWith === 'eccentric' && ee > 0 && cs >= ee ? Math.max(0, p.t[cs] - p.t[ee]) : null;

    // the point where the bar has covered 40% of the way up (early drive)
    let early = cs;
    while (early < ce && h[early] - h[m.lo] < 0.4 * m.amp) early++;

    windows.push({ lo: m.lo, hi: m.hi, cs, ce, early });
    const start = spec.startsWith === 'eccentric' && es >= 0 ? p.t[es] : p.t[cs];
    reps.push({
      index: reps.length + 1,
      start,
      bottom: p.t[m.lo],
      end: spec.startsWith === 'concentric' && ee > 0 ? p.t[ee] : p.t[ce],
      eccentricSec,
      pauseSec,
      concentricSec: dur,
      romM: m.amp,
      mcv,
      pcv: v[pv],
      partial: m.amp < 0.8 * fullAmp,
      score: 100,
      grade: 'A',
    });
  }

  // ── technique ──
  const checks = runChecks({ p, spec, view, near, mpp, h, xb, reps: windows });
  reps.forEach((r, k) => {
    let score = 100;
    for (const c of checks) {
      const s = c.perRep[k]?.status;
      if (s === 'fault') score -= 20;
      else if (s === 'warn') score -= 8;
    }
    if (r.partial) score -= 30;
    r.score = Math.max(0, score);
    r.grade = gradeOf(r.score);
  });

  // ── velocity across the set ──
  const full = reps.filter((r) => !r.partial);
  let lossPct: number | null = null;
  let peakDropPct: number | null = null;
  let rirEstimate: number | null = null;
  if (full.length >= 2) {
    const best = Math.max(full[0].mcv, full[1]?.mcv ?? 0);
    const last = full[full.length - 1];
    lossPct = Math.max(0, ((best - last.mcv) / best) * 100);
    peakDropPct = Math.max(0, ((full[0].pcv - last.pcv) / full[0].pcv) * 100);
    if (full.length >= 3) {
      const fit = linearFit(
        full.map((r) => r.index),
        full.map((r) => r.mcv),
      );
      if (fit.slope < -0.005 && fit.r2 >= 0.5) {
        rirEstimate = Math.max(0, Math.min(10, Math.round((last.mcv - spec.mvt) / -fit.slope)));
      }
    }
  }

  // ── confidence ──
  const S = SIDE[near];
  const key = spec.bar === 'wrists' ? [S.shoulder, S.elbow, S.wrist, S.hip, S.knee] : [S.shoulder, S.hip, S.knee, S.ankle];
  const jointVisibility = mean(key.map((j) => p.vis[j]));
  const viewOk = view === spec.bestView || (spec.bestView === 'front' && view === 'oblique');
  const notes: string[] = [];
  if (!viewOk) notes.push(`Filmed from the ${view}; this lift reads best from the ${spec.bestView}. Checks that need the ${spec.bestView} view are skipped.`);
  if (from === 'model') notes.push('Add your height for more accurate distances and bar speed.');
  if (p.tracked < 0.9) notes.push(`A person was found in ${Math.round(p.tracked * 100)}% of frames.`);
  if (jointVisibility < 0.7) notes.push('Some key joints were hard to see. Better light and the whole body in frame help.');
  if (['back_squat', 'front_squat', 'deadlift', 'rdl'].includes(exercise)) notes.push('Spine shape (rounding) is not in the 33 body points, so it isn’t graded.');
  notes.push('Bar speed is estimated from body points: compare reps within a set rather than with a velocity device.');
  const level: Confidence['level'] =
    p.tracked >= 0.9 && jointVisibility >= 0.75 && viewOk && from === 'height' ? 'high' : p.tracked >= 0.75 && jointVisibility >= 0.6 ? 'medium' : 'low';

  const counted = reps.length ? reps : [];
  const score = counted.length ? Math.round(mean(counted.map((r) => r.score))) : 0;
  const worst = [...counted].sort((a, b) => a.score - b.score)[0];
  const bestRep = [...counted].sort((a, b) => b.score - a.score)[0];
  const keyMoments: FormAnalysis['keyMoments'] = [];
  if (worst) keyMoments.push({ t: worst.bottom, label: `Rep ${worst.index} · bottom` });
  if (bestRep && bestRep !== worst) keyMoments.push({ t: bestRep.bottom, label: `Rep ${bestRep.index} · bottom` });
  const lastRep = counted[counted.length - 1];
  if (lastRep && lastRep !== worst && lastRep !== bestRep) keyMoments.push({ t: lastRep.bottom, label: `Rep ${lastRep.index} · bottom` });

  return {
    exercise,
    frames: p.n,
    durationSec: p.n / fs,
    fps: fs,
    landmarks: 33,
    reps,
    checks,
    velocity: { lossPct, peakDropPct, rirEstimate, mvt: spec.mvt },
    score,
    grade: gradeOf(score),
    confidence: { level, tracked: p.tracked, jointVisibility, view, viewOk, scaleFrom: from, notes },
    keyMoments,
  };
}
