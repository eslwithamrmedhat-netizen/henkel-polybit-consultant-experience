/**
 * Simulated front-view movement screens with known answers: a 3D body squats on one or both legs,
 * or jumps, with a chosen knee inward angle, hip drop and flight time; the form check's pinhole
 * camera films it. Axes: x toward the camera, y up, z to the person's left. Each leg is placed by
 * two-bone inverse kinematics, then the knee is turned inward about the hip–ankle line.
 */
import { film, type CameraOpts, type V3 } from '@/form/synthetic';
import type { PoseTrack } from '@/form/types';

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3) => mul(a, 1 / (norm(a) || 1));

/** Rodrigues rotation of v about unit axis k. */
function rotate(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

/** Knee from hip and ankle: bends forward (+x), then turns inward by `inward` radians. */
function knee(hip: V3, ankle: V3, Lt: number, Ls: number, inwardDir: number, inward: number): V3 {
  const d = Math.min(norm(sub(ankle, hip)), Lt + Ls - 1e-4);
  const axis = unit(sub(ankle, hip));
  const a = (Lt * Lt - Ls * Ls + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, Lt * Lt - a * a));
  const fwd = unit(sub([1, 0, 0], mul(axis, dot([1, 0, 0], axis))));
  const base = add(hip, mul(axis, a));
  // Turning toward the midline: rotate the forward offset about the hip–ankle axis.
  const off = rotate(mul(fwd, h), axis, inward * inwardDir);
  return add(base, off);
}

interface Pose {
  hipC: V3;
  /** Pelvis roll, radians: + = left hip lower. */
  pelvis: number;
  /** Trunk lateral tilt, radians: + = toward the left. */
  trunk: number;
  ankleL: V3;
  ankleR: V3;
  inL: number;
  inR: number;
}

export interface Body {
  heightM: number;
}

function points(p: Pose, H: number): V3[] {
  const Lt = 0.245 * H,
    Ls = 0.246 * H,
    Ltr = 0.288 * H,
    hw = 0.085;
  const L: V3[] = new Array(33).fill(null).map(() => [0, 0, 0] as V3);
  const hipL = add(p.hipC, [0, -Math.sin(p.pelvis) * hw, Math.cos(p.pelvis) * hw]);
  const hipR = add(p.hipC, [0, Math.sin(p.pelvis) * hw, -Math.cos(p.pelvis) * hw]);
  // About the downward hip–ankle axis a positive turn swings the knee toward +z: the left
  // leg's inward is the negative turn.
  const kL = knee(hipL, p.ankleL, Lt, Ls, -1, p.inL);
  const kR = knee(hipR, p.ankleR, Lt, Ls, 1, p.inR);
  const shC = add(p.hipC, [0, Math.cos(p.trunk) * Ltr, Math.sin(p.trunk) * Ltr]);
  const shL = add(shC, [0, 0, 0.19]),
    shR = add(shC, [0, 0, -0.19]);
  const set = (k: number, v: V3) => (L[k] = v);
  set(23, hipL);
  set(24, hipR);
  set(25, kL);
  set(26, kR);
  set(27, p.ankleL);
  set(28, p.ankleR);
  set(29, add(p.ankleL, [-0.06, -0.02, 0]));
  set(30, add(p.ankleR, [-0.06, -0.02, 0]));
  set(31, add(p.ankleL, [0.15, -0.05, 0.01]));
  set(32, add(p.ankleR, [0.15, -0.05, -0.01]));
  set(11, shL);
  set(12, shR);
  // Hands on hips.
  set(13, add(shL, [0, -0.15, 0.12]));
  set(14, add(shR, [0, -0.15, -0.12]));
  set(15, add(hipL, [0.02, 0.05, 0.05]));
  set(16, add(hipR, [0.02, 0.05, -0.05]));
  for (const k of [17, 19, 21]) L[k] = L[15];
  for (const k of [18, 20, 22]) L[k] = L[16];
  const head = add(shC, [0.05, 0.22, 0]);
  set(0, head);
  set(7, add(head, [-0.08, 0.02, 0.07]));
  set(8, add(head, [-0.08, 0.02, -0.07]));
  for (const k of [1, 2, 3]) L[k] = add(head, [0, 0.03, 0.03]);
  for (const k of [4, 5, 6]) L[k] = add(head, [0, 0.03, -0.03]);
  L[9] = add(head, [0, -0.03, 0.02]);
  L[10] = add(head, [0, -0.03, -0.02]);
  return L;
}

/** What the analysis should find: the knee angle seen straight on (orthographic, frontal plane). */
export function trueKneeIn(pts: V3[], side: 'left' | 'right'): number {
  const [h, k, a] = side === 'left' ? [pts[23], pts[25], pts[27]] : [pts[24], pts[26], pts[28]];
  const p = (v: V3) => [v[2], v[1]];
  const [hz, hy] = p(h),
    [kz, ky] = p(k),
    [az, ay] = p(a);
  const v1 = [hz - kz, hy - ky],
    v2 = [az - kz, ay - ky];
  const inner = deg(Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]))));
  const lineZ = hz + ((az - hz) * (ky - hy)) / (ay - hy);
  const mid = side === 'left' ? -1 : 1;
  return (kz - lineZ) * mid >= 0 ? 180 - inner : -(180 - inner);
}

/**
 * The same angle as a front camera sees it (perspective, no noise). A knee that comes forward
 * toward the lens looks further from the centre line, so this differs from the straight-on angle
 * by a few degrees at 3–4 m. The analysis measures this one.
 */
export function seenKneeIn(pts: V3[], side: 'left' | 'right', o: Partial<CameraOpts> = {}): number {
  const c = cam({ ...o, noisePx: 0 });
  const f = c.focalPx ?? 1500,
    D = c.distanceM ?? 3.6,
    cy = c.cameraHeightM ?? 0.9;
  const pr = (p: V3) => [(f * p[2]) / (D - p[0]), -(f * (p[1] - cy)) / (D - p[0])];
  const [h, k, a] = (side === 'left' ? [pts[23], pts[25], pts[27]] : [pts[24], pts[26], pts[28]]).map(pr);
  const mid = (pr(pts[23])[0] + pr(pts[24])[0]) / 2;
  const v1 = [h[0] - k[0], h[1] - k[1]],
    v2 = [a[0] - k[0], a[1] - k[1]];
  const inner = deg(Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]))));
  const lineX = h[0] + ((a[0] - h[0]) * (k[1] - h[1])) / (a[1] - h[1]);
  return (k[0] - lineX) * (Math.sign(mid - h[0]) || 1) >= 0 ? 180 - inner : -(180 - inner);
}

const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

export interface SquatSpec {
  /** Which leg is on the ground. */
  stance: 'left' | 'right' | 'both';
  /** Hip drop at the bottom, metres. */
  dropM: number;
  /** Knee turned inward at the bottom, degrees (about the hip–ankle line). */
  inLeftDeg?: number;
  inRightDeg?: number;
  /** Hip on the lifted side drops, degrees. */
  pelvisDeg?: number;
  /** Trunk toward the standing leg, degrees. */
  trunkDeg?: number;
  /** Phone roll, degrees: tilts everything in the image. */
}

export interface Clip {
  track: PoseTrack;
  /** Pose at the bottom of each rep (squats) or take-off times and heights (jumps). */
  bottoms: V3[][];
}

const cam = (o: Partial<CameraOpts>): CameraOpts => ({ view: 'front', distanceM: 3.6, cameraHeightM: 0.9, focalPx: 1500, noisePx: 1.2, seed: 7, ...o });

/** Squats, both-leg or single-leg, filmed from the front. */
export function squats(reps: SquatSpec[], o: Partial<CameraOpts> & { heightM?: number } = {}): Clip {
  const H = o.heightM ?? 1.78;
  const fps = o.fps ?? 30;
  const ankleY = 0.039 * H + 0.05;
  const standY = ankleY + 0.491 * H - 0.004;
  const footZ = 0.12;
  const segs: { t0: number; t1: number; rep: number; kind: 'lift' | 'down' | 'up' | 'stand' }[] = [];
  let t = 0;
  const push = (d: number, kind: (typeof segs)[number]['kind'], rep: number) => {
    segs.push({ t0: t, t1: t + d, rep, kind });
    t += d;
  };
  push(1, 'stand', -1);
  reps.forEach((_, k) => {
    push(0.5, 'lift', k);
    push(1.2, 'down', k);
    push(1.2, 'up', k);
    push(0.5, 'stand', k);
  });
  const total = t + 0.5;
  const pose = (tt: number): Pose => {
    const seg = segs.find((g) => tt >= g.t0 && tt < g.t1) ?? { kind: 'stand' as const, rep: reps.length - 1, t0: 0, t1: 1 };
    const r = reps[Math.max(0, seg.rep)];
    const u = (tt - seg.t0) / (seg.t1 - seg.t0);
    const s = seg.kind === 'down' ? ease(u) : seg.kind === 'up' ? 1 - ease(u) : 0;
    const lifting = seg.rep >= 0 && r.stance !== 'both' && seg.kind !== 'stand' ? (seg.kind === 'lift' ? ease(u) : 1) : 0;
    const liftedSign = r.stance === 'right' ? 1 : r.stance === 'left' ? -1 : 0;
    // On one leg the body shifts over the standing foot.
    const over = -liftedSign * footZ * 0.8 * lifting;
    const hipC: V3 = [0.03 * s, standY - r.dropM * s, over];
    const lifted = (side: 1 | -1): V3 => [0.18, ankleY + 0.28, side * footZ];
    const planted = (side: 1 | -1): V3 => [0, ankleY, side * footZ];
    const ankleL = liftedSign === 1 && lifting ? add(planted(1), mul(sub(lifted(1), planted(1)), lifting)) : planted(1);
    const ankleR = liftedSign === -1 && lifting ? add(planted(-1), mul(sub(lifted(-1), planted(-1)), lifting)) : planted(-1);
    return {
      hipC,
      pelvis: rad((r.pelvisDeg ?? 0) * s) * (liftedSign || 0),
      trunk: rad((r.trunkDeg ?? 0) * s) * -liftedSign,
      ankleL,
      ankleR,
      inL: rad((r.inLeftDeg ?? 0) * s),
      inR: rad((r.inRightDeg ?? 0) * s),
    };
  };
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const frames = ts.map((x) => points(pose(x), H));
  const bottoms = segs.filter((g) => g.kind === 'up').map((g) => points(pose(g.t0), H));
  return { track: film(frames, ts, cam({ ...o, fps })), bottoms };
}

export interface JumpSpec {
  stance: 'left' | 'right' | 'both';
  /** Time in the air, seconds. */
  flightSec: number;
  /** Knee inward on landing, degrees. */
  landInLeftDeg?: number;
  landInRightDeg?: number;
}

/** Jumps with known flight times, filmed from the front. */
export function jumpClip(js: JumpSpec[], o: Partial<CameraOpts> & { heightM?: number } = {}): Clip {
  const H = o.heightM ?? 1.78;
  const fps = o.fps ?? 60;
  const ankleY = 0.039 * H + 0.05;
  const standY = ankleY + 0.491 * H - 0.004;
  const footZ = 0.12;
  type Seg = { t0: number; t1: number; k: number; kind: 'stand' | 'dip' | 'push' | 'air' | 'land' };
  const segs: Seg[] = [];
  let t = 0;
  const push = (d: number, kind: Seg['kind'], k: number) => {
    segs.push({ t0: t, t1: t + d, k, kind });
    t += d;
  };
  push(1, 'stand', -1);
  js.forEach((j, k) => {
    push(0.6, 'stand', k);
    push(0.35, 'dip', k);
    push(0.25, 'push', k);
    push(j.flightSec, 'air', k);
    push(0.5, 'land', k);
    push(0.6, 'stand', k);
  });
  const total = t + 0.4;
  const pose = (tt: number): Pose => {
    const g = segs.find((x) => tt >= x.t0 && tt < x.t1) ?? { kind: 'stand' as const, k: js.length - 1, t0: 0, t1: 1 };
    const j = js[Math.max(0, g.k)];
    const u = (tt - g.t0) / (g.t1 - g.t0);
    const liftedSign = j.stance === 'right' ? 1 : j.stance === 'left' ? -1 : 0;
    let drop = 0,
      rise = 0,
      landIn = 0;
    if (g.kind === 'dip') drop = 0.12 * ease(u);
    if (g.kind === 'push') drop = 0.12 * (1 - ease(u));
    if (g.kind === 'air') {
      const T = j.flightSec,
        v0 = (9.81 * T) / 2,
        tau = tt - g.t0;
      rise = v0 * tau - (9.81 * tau * tau) / 2;
    }
    if (g.kind === 'land') {
      const w = Math.sin(Math.PI * Math.min(1, u / 0.7));
      drop = 0.12 * w;
      landIn = w;
    }
    const lift: V3 = [0, rise, 0];
    const planted = (side: 1 | -1): V3 => add([0, ankleY, side * footZ], lift);
    const held = (side: 1 | -1): V3 => add([0.18, ankleY + 0.28 + 0.5 * drop, side * footZ], lift);
    const over = -liftedSign * footZ * 0.8;
    return {
      hipC: add([0.02, standY - drop, liftedSign ? over : 0], lift),
      pelvis: 0,
      trunk: 0,
      ankleL: liftedSign === 1 ? held(1) : planted(1),
      ankleR: liftedSign === -1 ? held(-1) : planted(-1),
      inL: rad((j.landInLeftDeg ?? 0) * landIn),
      inR: rad((j.landInRightDeg ?? 0) * landIn),
    };
  };
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const frames = ts.map((x) => points(pose(x), H));
  const bottoms = segs.filter((g) => g.kind === 'land').map((g) => points(pose(g.t0 + 0.35 * (g.t1 - g.t0)), H));
  return { track: film(frames, ts, cam({ ...o, fps })), bottoms };
}
