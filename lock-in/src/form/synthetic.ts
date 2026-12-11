/**
 * Simulated lifts for testing the analysis against known answers. A 3D body (segment lengths
 * from Winter's anthropometric ratios) squats or does push-ups with a chosen tempo, fatigue and
 * faults; a pinhole camera films it from the side or the front; noise and dropped frames make
 * it look like real pose output. The true bar speed of every rep comes back with the track.
 */
import type { PoseFrame, PoseTrack } from './types';

export type V3 = [number, number, number];

export interface Truth {
  reps: { mcv: number; pcv: number; rom: number; bottomT: number }[];
}

export interface CameraOpts {
  view: 'side' | 'front';
  fps?: number;
  width?: number;
  height?: number;
  focalPx?: number;
  distanceM?: number;
  cameraHeightM?: number;
  /** Where along the floor the camera points (side view), metres. */
  centerXM?: number;
  /** Pixel noise (σ) on every landmark. */
  noisePx?: number;
  /** Share of frames with no person found. */
  dropRate?: number;
  /** Visibility MediaPipe gives the far side in a side view. */
  farVis?: number;
  seed?: number;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => {
    const u = Math.max(1e-12, next());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  return { next, gauss };
}

const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** 33 BlazePose points from named joints, both sides. */
function body(p: {
  ankle: V3; knee: V3; hip: V3; shoulder: V3; elbow: V3; wrist: V3; heel: V3; toe: V3; nose: V3; ear: V3;
  z: { ankle: number; knee: number; hip: number; shoulder: number; elbow: number; wrist: number; foot: number; ear: number };
  shiftZ?: number;
}): V3[] {
  const L: V3[] = new Array(33).fill(null).map(() => [0, 0, 0] as V3);
  const s = p.shiftZ ?? 0;
  const side = (pt: V3, z: number, sign: 1 | -1, shift = 0): V3 => [pt[0], pt[1], sign * z + shift];
  for (const [sign, o] of [[1, 0], [-1, 1]] as const) {
    L[11 + o] = side(p.shoulder, p.z.shoulder, sign, s);
    L[13 + o] = side(p.elbow, p.z.elbow, sign, s);
    L[15 + o] = side(p.wrist, p.z.wrist, sign, s);
    L[17 + o] = L[19 + o] = L[21 + o] = L[15 + o];
    L[23 + o] = side(p.hip, p.z.hip, sign, s);
    L[25 + o] = side(p.knee, p.z.knee, sign);
    L[27 + o] = side(p.ankle, p.z.ankle, sign);
    L[29 + o] = side(p.heel, p.z.foot, sign);
    L[31 + o] = side(p.toe, p.z.foot, sign);
    L[7 + o] = side(p.ear, p.z.ear, sign, s);
  }
  L[0] = [p.nose[0], p.nose[1], s];
  for (const k of [1, 2, 3, 4, 5, 6, 9, 10]) L[k] = [p.nose[0] - 0.02, p.nose[1] + 0.02, (k % 2 ? 0.03 : -0.03) + s];
  return L;
}

export function film(frames: (V3[] | null)[], t: number[], cam: CameraOpts, nearZSign = 1): PoseTrack {
  const fps = cam.fps ?? 30;
  const W = cam.width ?? 1080;
  const Hh = cam.height ?? 1920;
  const f = cam.focalPx ?? 1500;
  const D = cam.distanceM ?? 3.5;
  const cy = cam.cameraHeightM ?? 0.9;
  const r = rng(cam.seed ?? 1);
  const out: PoseFrame[] = frames.map((pts, i) => {
    if (!pts || r.next() < (cam.dropRate ?? 0)) return { t: t[i], img: null, world: null };
    const img = new Float32Array(33 * 4);
    const world = new Float32Array(33 * 3);
    const hipMid: V3 = [(pts[23][0] + pts[24][0]) / 2, (pts[23][1] + pts[24][1]) / 2, (pts[23][2] + pts[24][2]) / 2];
    pts.forEach((p, j) => {
      let u: number;
      let v: number;
      let vis = 0.98;
      if (cam.view === 'side') {
        const depth = D - p[2] * nearZSign;
        u = W / 2 + (f * (p[0] - (cam.centerXM ?? 0.05))) / depth;
        v = Hh / 2 - (f * (p[1] - cy)) / depth;
        if (p[2] * nearZSign < -0.02) vis = cam.farVis ?? 0.4;
      } else {
        const depth = D - p[0];
        u = W / 2 + (f * p[2]) / depth;
        v = Hh / 2 - (f * (p[1] - cy)) / depth;
      }
      const n = cam.noisePx ?? 0;
      img[j * 4] = (u + n * r.gauss()) / W;
      img[j * 4 + 1] = (v + n * r.gauss()) / Hh;
      img[j * 4 + 2] = 0;
      img[j * 4 + 3] = vis;
      // MediaPipe world: metres around the hips, y down. Its own estimate is noisy.
      world[j * 3] = p[0] - hipMid[0] + 0.01 * r.gauss();
      world[j * 3 + 1] = -(p[1] - hipMid[1]) + 0.01 * r.gauss();
      world[j * 3 + 2] = p[2] - hipMid[2] + 0.01 * r.gauss();
    });
    return { t: t[i], img, world };
  });
  return { fps, width: W, height: Hh, frames: out };
}

/** Rep-by-rep truth from the exact bar height, with the analyser's definitions. */
function truthFrom(bar: (t: number) => number, reps: { a: number; b: number; bottomT: number }[]): Truth {
  const dt = 0.001;
  return {
    reps: reps.map(({ a, b, bottomT }) => {
      const ts: number[] = [];
      const vs: number[] = [];
      for (let t = a; t <= b; t += dt) {
        ts.push(t);
        vs.push((bar(t + dt / 2) - bar(t - dt / 2)) / dt);
      }
      let pk = 0;
      vs.forEach((v, i) => v > vs[pk] && (pk = i));
      const von = Math.max(0.05, 0.1 * vs[pk]);
      let s = pk;
      while (s > 0 && vs[s - 1] > von) s--;
      let e = pk;
      while (e < vs.length - 1 && vs[e + 1] > von) e++;
      return { mcv: (bar(ts[e]) - bar(ts[s])) / (ts[e] - ts[s]), pcv: vs[pk], rom: bar(b) - bar(a), bottomT };
    }),
  };
}

export interface SquatRep {
  /** Thigh angle below parallel at the bottom (negative = above parallel). */
  depthDeg?: number;
  descentSec?: number;
  pauseSec?: number;
  ascentSec: number;
  /** Extra forward trunk lean (deg) in the first part of the ascent: hips rising first. */
  hipsShootDeg?: number;
  /** Share the knees move inward on the way up (front view). */
  valgus?: number;
  /** Sideways hip shift at the bottom, metres. */
  shiftM?: number;
}

export function squat(reps: SquatRep[], cam: CameraOpts, heightM = 1.78): { track: PoseTrack; truth: Truth } {
  const H = heightM;
  const Ls = 0.246 * H;
  const Lt = 0.245 * H;
  const Ltr = 0.288 * H;
  const ankle: V3 = [0, 0.039 * H, 0];
  const lead = 0.8;
  // timeline
  type Seg = { t0: number; t1: number; kind: 'stand' | 'down' | 'pause' | 'up'; rep: number };
  const segs: Seg[] = [];
  let t = 0;
  const push = (d: number, kind: Seg['kind'], rep: number) => {
    segs.push({ t0: t, t1: t + d, kind, rep });
    t += d;
  };
  push(lead, 'stand', -1);
  reps.forEach((r, k) => {
    push(r.descentSec ?? 1.1, 'down', k);
    push(r.pauseSec ?? 0.15, 'pause', k);
    push(r.ascentSec, 'up', k);
    push(0.6, 'stand', k);
  });
  const total = t + 0.4;
  const state = (tt: number) => {
    const seg = segs.find((g) => tt >= g.t0 && tt < g.t1);
    if (!seg || seg.kind === 'stand') return { s: 0, k: seg?.rep ?? reps.length - 1, up: -1 };
    const u = (tt - seg.t0) / (seg.t1 - seg.t0);
    if (seg.kind === 'down') return { s: 0.5 - 0.5 * Math.cos(Math.PI * u), k: seg.rep, up: -1 };
    if (seg.kind === 'pause') return { s: 1, k: seg.rep, up: -1 };
    return { s: 0.5 + 0.5 * Math.cos(Math.PI * u), k: seg.rep, up: u };
  };
  const pose = (tt: number) => {
    const { s, k, up } = state(tt);
    const r = reps[Math.max(0, k)] ?? reps[0];
    const depth = r.depthDeg ?? 5;
    const as = rad(s * 38 * ((90 + depth) / 95));
    const at = rad(s * (90 + depth));
    const knee = add(ankle, [Ls * Math.sin(as), Ls * Math.cos(as), 0]);
    const hip = add(knee, [-Lt * Math.sin(at), Lt * Math.cos(at), 0]);
    const bump = up >= 0 && up < 0.5 ? (r.hipsShootDeg ?? 0) * Math.sin((Math.PI * up) / 0.5) : 0;
    const lean = Math.asin(Math.max(-0.95, Math.min(0.95, (0.03 - hip[0]) / Ltr))) + rad(bump);
    const shoulder = add(hip, [Ltr * Math.sin(lean), Ltr * Math.cos(lean), 0]);
    const dir: V3 = [Math.sin(lean), Math.cos(lean), 0];
    const ear = add(shoulder, [dir[0] * 0.2, dir[1] * 0.2, 0]);
    const nose = add(ear, [0.09 * Math.cos(lean), -0.09 * Math.sin(lean), 0]);
    const elbow = add(shoulder, [-0.13, -0.14, 0]);
    const wrist = add(shoulder, [-0.03, 0.01, 0]);
    const inward = up >= 0 ? (r.valgus ?? 0) * Math.sin(Math.PI * Math.min(1, up / 0.6)) : 0;
    const shiftM = (r.shiftM ?? 0) * s;
    return body({
      ankle, knee, hip, shoulder, elbow, wrist, ear, nose,
      heel: [-0.06, 0.02, 0],
      toe: [0.15, 0.02, 0],
      z: { ankle: 0.18, knee: (0.15 + 0.06 * s) * (1 - inward), hip: 0.09, shoulder: 0.19, elbow: 0.3, wrist: 0.4, foot: 0.19, ear: 0.07 },
      shiftZ: shiftM,
    });
  };
  const fps = cam.fps ?? 30;
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const frames = ts.map((x) => pose(x));
  const bar = (x: number) => {
    const p = pose(x);
    return (p[11][1] + p[12][1]) / 2;
  };
  const repTimes = reps.map((_, k) => {
    const up = segs.find((g) => g.kind === 'up' && g.rep === k)!;
    return { a: up.t0, b: up.t1, bottomT: up.t0 };
  });
  return { track: film(frames, ts, cam), truth: truthFrom(bar, repTimes) };
}

export interface PushupRep {
  /** Elbow angle at the bottom, degrees. */
  bottomElbowDeg?: number;
  ascentSec: number;
  /** Hip drop below the shoulder–ankle line, metres (negative = piked). */
  sagM?: number;
}

export function pushup(reps: PushupRep[], cam: CameraOpts, heightM = 1.78): { track: PoseTrack; truth: Truth } {
  const H = heightM;
  const Lu = 0.186 * H;
  const Lf = 0.146 * H;
  const Lb = 0.779 * H; // ankle → shoulder
  const ankle: V3 = [0, 0.05, 0];
  const armTop = Lu + Lf - 0.005;
  // At the top the arm is straight under the shoulder; the wrist stays planted there.
  const topTheta = Math.asin((armTop + 0.03 - ankle[1]) / Lb);
  const wristX = ankle[0] + Lb * Math.cos(topTheta);
  const wrist: V3 = [wristX, 0.03, 0];
  const shoulderFor = (elbowDeg: number): V3 => {
    // distance shoulder–wrist for this elbow angle, then where the body line meets it
    const d = Math.sqrt(Lu * Lu + Lf * Lf - 2 * Lu * Lf * Math.cos(rad(elbowDeg)));
    let lo = 0;
    let hi = topTheta + 0.2;
    for (let i = 0; i < 60; i++) {
      const th = (lo + hi) / 2;
      const sh: V3 = [ankle[0] + Lb * Math.cos(th), ankle[1] + Lb * Math.sin(th), 0];
      if (Math.hypot(sh[0] - wrist[0], sh[1] - wrist[1]) > d) hi = th;
      else lo = th;
    }
    const th = (lo + hi) / 2;
    return [ankle[0] + Lb * Math.cos(th), ankle[1] + Lb * Math.sin(th), 0];
  };
  type Seg = { t0: number; t1: number; kind: 'top' | 'down' | 'up'; rep: number };
  const segs: Seg[] = [];
  let t = 0;
  const push = (d: number, kind: Seg['kind'], rep: number) => {
    segs.push({ t0: t, t1: t + d, kind, rep });
    t += d;
  };
  push(0.8, 'top', -1);
  reps.forEach((r, k) => {
    push(0.9, 'down', k);
    push(r.ascentSec, 'up', k);
    push(0.4, 'top', k);
  });
  const total = t + 0.3;
  const pose = (tt: number) => {
    const seg = segs.find((g) => tt >= g.t0 && tt < g.t1);
    const r = reps[Math.max(0, seg?.rep ?? 0)] ?? reps[0];
    let s = 0;
    if (seg?.kind === 'down') s = 0.5 - 0.5 * Math.cos((Math.PI * (tt - seg.t0)) / (seg.t1 - seg.t0));
    if (seg?.kind === 'up') s = 0.5 + 0.5 * Math.cos((Math.PI * (tt - seg.t0)) / (seg.t1 - seg.t0));
    const elbowDeg = 178 - s * (178 - (r.bottomElbowDeg ?? 85));
    const shoulder = shoulderFor(elbowDeg);
    const th = Math.atan2(shoulder[1] - ankle[1], shoulder[0] - ankle[0]);
    const along = (frac: number): V3 => [ankle[0] + Lb * frac * Math.cos(th), ankle[1] + Lb * frac * Math.sin(th), 0];
    const hip = add(along((0.53 - 0.039) / 0.779), [0, -(r.sagM ?? 0) * Math.max(s, 0.3), 0]);
    const knee = along((0.285 - 0.039) / 0.779);
    // elbow: two-link solution, elbow pointing back towards the feet
    const dx = wrist[0] - shoulder[0];
    const dy = wrist[1] - shoulder[1];
    const d = Math.hypot(dx, dy);
    const a = (Lu * Lu - Lf * Lf + d * d) / (2 * d);
    const hgt = Math.sqrt(Math.max(0, Lu * Lu - a * a));
    const elbow: V3 = [shoulder[0] + (a * dx) / d + (hgt * dy) / d, shoulder[1] + (a * dy) / d - (hgt * dx) / d, 0];
    const ear: V3 = add(shoulder, [0.2 * Math.cos(th), 0.2 * Math.sin(th), 0]);
    const nose: V3 = add(ear, [0.03, -0.08, 0]);
    return body({
      ankle, knee, hip, shoulder, elbow, wrist, ear, nose,
      heel: [ankle[0] - 0.02, ankle[1] + 0.06, 0],
      toe: [ankle[0] - 0.1, 0.0, 0],
      z: { ankle: 0.1, knee: 0.1, hip: 0.1, shoulder: 0.2, elbow: 0.25, wrist: 0.25, foot: 0.1, ear: 0.07 },
    });
  };
  const fps = cam.fps ?? 30;
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const bar = (x: number) => {
    const p = pose(x);
    return (p[11][1] + p[12][1]) / 2;
  };
  const repTimes = reps.map((_, k) => {
    const up = segs.find((g) => g.kind === 'up' && g.rep === k)!;
    return { a: up.t0, b: up.t1, bottomT: up.t0 };
  });
  return { track: film(ts.map(pose), ts, {
      width: 1920,
      height: 1080,
      focalPx: 1300,
      ...cam,
      cameraHeightM: cam.cameraHeightM ?? 0.35,
      distanceM: cam.distanceM ?? 2.6,
      centerXM: cam.centerXM ?? 0.75,
    }), truth: truthFrom(bar, repTimes) };
}

export interface DeadliftRep {
  ascentSec: number;
  descentSec?: number;
  /** Seconds the bar rests on the floor before this rep. */
  restSec?: number;
  /** Knees and hips left bent at the top, degrees short of straight. */
  softLockoutDeg?: number;
}

/** Conventional deadlift from the side: the bar starts on the floor, rises over mid-foot, goes back down. */
export function deadlift(reps: DeadliftRep[], cam: CameraOpts, heightM = 1.78): { track: PoseTrack; truth: Truth } {
  const H = heightM;
  const Ls = 0.246 * H;
  const Lt = 0.245 * H;
  const Ltr = 0.288 * H;
  const arm = (0.186 + 0.146) * H;
  const ankle: V3 = [0, 0.039 * H, 0];
  const barX = 0.05;
  type Seg = { t0: number; t1: number; kind: 'floor' | 'up' | 'top' | 'down'; rep: number };
  const segs: Seg[] = [];
  let t = 0;
  const push = (d: number, kind: Seg['kind'], rep: number) => {
    segs.push({ t0: t, t1: t + d, kind, rep });
    t += d;
  };
  reps.forEach((r, k) => {
    push(r.restSec ?? (k === 0 ? 0.8 : 0.5), 'floor', k);
    push(r.ascentSec, 'up', k);
    push(0.4, 'top', k);
    push(r.descentSec ?? 0.9, 'down', k);
  });
  push(0.6, 'floor', reps.length - 1);
  const total = t;
  const pose = (tt: number) => {
    const seg = segs.find((g) => tt >= g.t0 && tt < g.t1) ?? segs[segs.length - 1];
    const r = reps[seg.rep] ?? reps[0];
    const u = (tt - seg.t0) / (seg.t1 - seg.t0);
    // s: 1 = bar on the floor, 0 = locked out
    const s = seg.kind === 'floor' ? 1 : seg.kind === 'top' ? 0 : seg.kind === 'up' ? 0.5 + 0.5 * Math.cos(Math.PI * u) : 0.5 - 0.5 * Math.cos(Math.PI * u);
    const soft = rad((r.softLockoutDeg ?? 0) * (1 - s));
    const as = rad(s * 25) + soft * 0.5;
    const at = rad(s * 80) + soft;
    const knee = add(ankle, [Ls * Math.sin(as), Ls * Math.cos(as), 0]);
    const hip = add(knee, [-Lt * Math.sin(at), Lt * Math.cos(at), 0]);
    const shoulderX = barX + 0.03 * s;
    const lean = Math.asin(Math.max(-0.95, Math.min(0.95, (shoulderX - hip[0]) / Ltr))) - soft;
    const shoulder = add(hip, [Ltr * Math.sin(lean), Ltr * Math.cos(lean), 0]);
    const wrist: V3 = [shoulder[0], shoulder[1] - arm, 0];
    const elbow: V3 = [shoulder[0], shoulder[1] - 0.186 * H, 0];
    const dir: V3 = [Math.sin(lean), Math.cos(lean), 0];
    const ear = add(shoulder, [dir[0] * 0.2, dir[1] * 0.2, 0]);
    const nose = add(ear, [0.09 * Math.cos(lean), -0.09 * Math.sin(lean), 0]);
    return body({
      ankle, knee, hip, shoulder, elbow, wrist, ear, nose,
      heel: [-0.06, 0.02, 0],
      toe: [0.15, 0.02, 0],
      z: { ankle: 0.15, knee: 0.15, hip: 0.09, shoulder: 0.19, elbow: 0.21, wrist: 0.22, foot: 0.16, ear: 0.07 },
    });
  };
  const fps = cam.fps ?? 30;
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const bar = (x: number) => {
    const p = pose(x);
    return (p[15][1] + p[16][1]) / 2;
  };
  const repTimes = reps.map((_, k) => {
    const up = segs.find((g) => g.kind === 'up' && g.rep === k)!;
    return { a: up.t0, b: up.t1, bottomT: up.t0 };
  });
  return { track: film(ts.map(pose), ts, cam), truth: truthFrom(bar, repTimes) };
}

/** A person standing front-on (image coords, 1000 × 1000), the right foot kicking `kicks` times. */
export function kickClip(kicks: number[], fps = 60, seconds = 7, noise = 1.5): PoseTrack {
  const base: Record<number, [number, number]> = {
    0: [500, 200], 7: [480, 205], 8: [520, 205],
    11: [440, 280], 12: [560, 280], 13: [420, 380], 14: [580, 380], 15: [415, 470], 16: [585, 470],
    23: [460, 500], 24: [540, 500], 25: [455, 640], 26: [545, 640], 27: [450, 780], 28: [550, 780],
    29: [445, 800], 30: [555, 800], 31: [440, 810], 32: [560, 810],
  };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const frames = [];
  for (let k = 0; k < fps * seconds; k++) {
    const t = k / fps;
    const img = new Float32Array(33 * 4);
    for (let j = 0; j < 33; j++) {
      let [x, y] = base[j] ?? [500, 400];
      // Kick: knee, ankle and foot swing out and up over 0.36 s.
      for (const t0 of kicks) {
        const u = (t - t0) / 0.36;
        if (u > 0 && u < 1 && [26, 28, 30, 32].includes(j)) {
          const lift = Math.sin(Math.PI * u);
          const reach = j === 26 ? 0.45 : 1;
          x += 260 * lift * reach;
          y -= 330 * lift * reach;
        }
      }
      img[j * 4] = (x + rnd() * noise) / 1000;
      img[j * 4 + 1] = (y + rnd() * noise) / 1000;
      img[j * 4 + 2] = 0;
      img[j * 4 + 3] = 0.95;
    }
    frames.push({ t, img, world: null });
  }
  return { fps, width: 1000, height: 1000, frames };
}

export interface PressRep {
  ascentSec: number;
  /** Seconds lowering the bar from lockout back to the rack. */
  descentSec?: number;
  /** Seconds in the rack before this rep. */
  rackSec?: number;
  /** Push press: knee angle at the bottom of the dip, degrees (omit for a strict press). */
  dipKneeDeg?: number;
  /** Forward torso tip during the dip, degrees. */
  dipLeanDeg?: number;
  /** Hands in front of the shoulders at lockout, metres. */
  topForwardM?: number;
  /** Elbow angle at lockout, degrees (180 = straight). */
  lockoutElbowDeg?: number;
}

/**
 * Standing overhead press filmed from the side: bar in the front rack, pressed to lockout,
 * lowered back to the rack. With `dipKneeDeg` each rep starts with a knee dip and drive (push press).
 */
export function press(reps: PressRep[], cam: CameraOpts, heightM = 1.78): { track: PoseTrack; truth: Truth } {
  const H = heightM;
  const Ls = 0.246 * H;
  const Lt = 0.245 * H;
  const Ltr = 0.288 * H;
  const ua = 0.186 * H;
  const fa = 0.146 * H;
  const ankle: V3 = [0, 0.039 * H, 0];
  const DIP = 0.3;
  const DRIVE = 0.25;
  type Seg = { t0: number; t1: number; kind: 'rack' | 'dip' | 'up' | 'top' | 'down'; rep: number };
  const segs: Seg[] = [];
  let t = 0;
  const push = (d: number, kind: Seg['kind'], rep: number) => {
    segs.push({ t0: t, t1: t + d, kind, rep });
    t += d;
  };
  reps.forEach((r, k) => {
    push(r.rackSec ?? (k === 0 ? 0.9 : 0.6), 'rack', k);
    if (r.dipKneeDeg != null) push(DIP, 'dip', k);
    push(r.ascentSec, 'up', k);
    push(0.4, 'top', k);
    push(r.descentSec ?? 1.0, 'down', k);
  });
  push(0.8, 'rack', reps.length - 1);
  const total = t;
  const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));
  /** Elbow by two-link IK in the sagittal plane, pointing forward (+x). */
  const elbowAt = (S: V3, W: V3): V3 => {
    const dx = W[0] - S[0];
    const dy = W[1] - S[1];
    const d = Math.max(Math.abs(ua - fa) + 1e-3, Math.min(ua + fa - 1e-6, Math.hypot(dx, dy)));
    const a = Math.acos(Math.max(-1, Math.min(1, (ua * ua + d * d - fa * fa) / (2 * ua * d))));
    const base = Math.atan2(dy, dx);
    const c1: V3 = [S[0] + ua * Math.cos(base + a), S[1] + ua * Math.sin(base + a), 0];
    const c2: V3 = [S[0] + ua * Math.cos(base - a), S[1] + ua * Math.sin(base - a), 0];
    return c1[0] > c2[0] ? c1 : c2;
  };
  const pose = (tt: number) => {
    const seg = segs.find((g) => tt >= g.t0 && tt < g.t1) ?? segs[segs.length - 1];
    const r = reps[seg.rep] ?? reps[0];
    const u = (tt - seg.t0) / (seg.t1 - seg.t0);
    // bar: 0 = rack, 1 = lockout. dip: 0 = straight legs, 1 = bottom of the dip.
    let bar = 0;
    let dip = 0;
    if (seg.kind === 'dip') dip = ease(u);
    else if (seg.kind === 'up') {
      bar = ease(u);
      if (r.dipKneeDeg != null) dip = 1 - ease((u * r.ascentSec) / DRIVE);
    } else if (seg.kind === 'top') bar = 1;
    else if (seg.kind === 'down') bar = 1 - ease(u);
    const flex = r.dipKneeDeg != null ? rad(180 - r.dipKneeDeg) * dip : 0;
    const as = flex * 0.5;
    const at = flex * 0.5;
    const knee = add(ankle, [Ls * Math.sin(as), Ls * Math.cos(as), 0]);
    const hip = add(knee, [-Lt * Math.sin(at), Lt * Math.cos(at), 0]);
    const lean = rad((r.dipLeanDeg ?? 0) * dip);
    const shoulder = add(hip, [Ltr * Math.sin(lean), Ltr * Math.cos(lean), 0]);
    const elbowDeg = r.lockoutElbowDeg ?? 178;
    const reach = Math.sqrt(ua * ua + fa * fa - 2 * ua * fa * Math.cos(rad(elbowDeg)));
    const fwd = r.topForwardM ?? 0.02;
    const rackW: V3 = [0.09, 0.02, 0];
    const topW: V3 = [fwd, Math.sqrt(Math.max(0, reach * reach - fwd * fwd)), 0];
    const wrist = add(shoulder, [rackW[0] + (topW[0] - rackW[0]) * bar, rackW[1] + (topW[1] - rackW[1]) * bar, 0]);
    const elbow = elbowAt(shoulder, wrist);
    const dir: V3 = [Math.sin(lean), Math.cos(lean), 0];
    const ear = add(shoulder, [dir[0] * 0.2 - 0.04 * bar, dir[1] * 0.2, 0]);
    const nose = add(ear, [0.09 * Math.cos(lean), -0.09 * Math.sin(lean), 0]);
    return body({
      ankle, knee, hip, shoulder, elbow, wrist, ear, nose,
      heel: [-0.06, 0.02, 0],
      toe: [0.15, 0.02, 0],
      z: { ankle: 0.15, knee: 0.15, hip: 0.09, shoulder: 0.19, elbow: 0.24, wrist: 0.25, foot: 0.16, ear: 0.07 },
    });
  };
  const fps = cam.fps ?? 30;
  const n = Math.round(total * fps);
  const ts = Array.from({ length: n }, (_, i) => i / fps);
  const barY = (x: number) => {
    const p = pose(x);
    return (p[15][1] + p[16][1]) / 2;
  };
  const repTimes = reps.map((_, k) => {
    const up = segs.find((g) => g.kind === 'up' && g.rep === k)!;
    const dip = segs.find((g) => g.kind === 'dip' && g.rep === k);
    return { a: dip ? dip.t1 : up.t0, b: up.t1, bottomT: up.t0 };
  });
  return { track: film(ts.map(pose), ts, { cameraHeightM: 1.2, distanceM: 4, ...cam }), truth: truthFrom(barY, repTimes) };
}
