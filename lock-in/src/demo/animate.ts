/**
 * Keyframed movements for the mannequin. A pattern is a looped list of keys; each key is a pose
 * written partly in body terms (joint angles) and partly in world terms (a thigh at 90° is level,
 * whatever the trunk does). Pins then adjust one angle per constraint so hands, feet and knees meet
 * the floor, bar or bench they should touch.
 */
import { BODY, NEUTRAL, NEUTRAL_LIMB, add, blend, len, solve, sub, translate, type Joints, type Limb, type Pose, type V3 } from './rig';

export type LimbKey = Partial<Limb>;

/** Body points a pin can hold at a height. Pairs use the average of both sides. */
export type PinPoint =
  | 'toeL'
  | 'toeR'
  | 'toes'
  | 'heelL'
  | 'heelR'
  | 'heels'
  | 'kneeL'
  | 'kneeR'
  | 'knees'
  | 'handL'
  | 'handR'
  | 'hands'
  | 'elbowL'
  | 'elbowR'
  | 'elbows'
  | 'shoulders'
  | 'pelvis'
  | 'chest'
  | 'head';
/** The angle a pin may change to reach its height. */
export type Via = 'pitch' | 'roll' | 'spine' | 'neck' | 'thighs' | 'thighL' | 'thighR' | 'arms' | 'armL' | 'armR' | 'ankles' | 'ankleL' | 'ankleR';
export type Pin = [PinPoint, number, Via];

export interface Key {
  t: number;
  pitch?: number;
  yaw?: number;
  roll?: number;
  spine?: number;
  side?: number;
  twist?: number;
  neck?: number;
  /** Joint angles for both sides, then per side. */
  both?: LimbKey;
  L?: LimbKey;
  R?: LimbKey;
  /** World angles of [thigh, shin]: 0 points straight down, 90 straight ahead, 180 straight up. */
  legs?: [number, number];
  legL?: [number, number];
  legR?: [number, number];
  /** World angles of [upper arm, forearm?], same convention as legs. */
  arms?: [number, number?];
  armL?: [number, number?];
  armR?: [number, number?];
  /** Raise or move the whole body forward (jumps), metres. */
  lift?: number;
  fwd?: number;
  pin?: Pin[];
}

export type Contact =
  /** Something rests on the ground (feet, knees or toes); held still across frames unless `slide`. */
  | {
      kind: 'ground';
      on?: 'feet' | 'knees' | 'toes';
      side?: 'both' | 'L' | 'R';
      y?: number;
      slide?: boolean;
      /** Another foot that stays where it starts (the back foot of a split squat), with the height it stands at. */
      plant?: { side: 'L' | 'R'; y: number };
    }
  /** Hands hold something fixed: a bar, dip bars, a bench behind you, the floor. */
  | { kind: 'hands'; y: number; z?: number }
  /** Lying or sitting: the lowest of the given points rests on a surface at height y. */
  | { kind: 'rest'; on: (j: Joints) => V3[]; y: number };

export type PropKind = 'barbell' | 'dumbbells' | 'dumbbell' | 'kettlebells' | 'kettlebell' | 'medball' | 'box' | 'slab' | 'bar' | 'bars' | 'cable' | 'wall' | 'wheel' | 'landmine' | 'trapbar';

export interface Prop {
  kind: PropKind;
  /** Box: centre of the top face. */
  at?: V3;
  /** Box: [width, height, depth]. Slab: [width, thickness]. */
  size?: V3;
  /** Lines (cables, slabs, bars): end points. */
  from?: V3;
  to?: V3;
  hand?: 'L' | 'R';
  /** Dumbbells: handle across the body (default) or front to back. */
  axis?: 'lateral' | 'forward' | 'up';
  /** Cables: draw the weight stack's column (default true). */
  column?: boolean;
}

export interface Pattern {
  id: string;
  /** Seconds for one loop. */
  secs: number;
  keys: Key[];
  contact: Contact;
  /** Equipment, from this frame's joints and the loop's first frame (for things that stay put). */
  props?: (j: Joints, first: Joints) => Prop[];
  /** Held position: the loop only breathes. */
  hold?: boolean;
  /** Feet stay level unless a key sets the ankle. Default true. */
  flat?: boolean;
  /** Starting camera turn, degrees (0 = facing the camera, 90 = looking at the figure's left side). */
  view?: number;
}

function limb(base: Limb, ...parts: (LimbKey | undefined)[]): Limb {
  return Object.assign({ ...base }, ...parts.filter(Boolean));
}

/** A key's pose without pins. */
function basePose(k: Key, flat: boolean): Pose {
  const pitch = k.pitch ?? 0;
  const spine = k.spine ?? 0;
  const p: Pose = {
    ...NEUTRAL,
    pitch,
    yaw: k.yaw ?? 0,
    roll: k.roll ?? 0,
    spine,
    side: k.side ?? 0,
    twist: k.twist ?? 0,
    neck: k.neck ?? 0,
    L: limb(NEUTRAL_LIMB, k.both, k.L),
    R: limb(NEUTRAL_LIMB, k.both, k.R),
  };
  for (const s of ['L', 'R'] as const) {
    const leg = (s === 'L' ? k.legL : k.legR) ?? k.legs;
    if (leg) p[s] = { ...p[s], hipFlex: pitch + leg[0], knee: leg[0] - leg[1] };
    const arm = (s === 'L' ? k.armL : k.armR) ?? k.arms;
    if (arm) p[s] = { ...p[s], shFlex: pitch + spine + arm[0], ...(arm[1] !== undefined ? { elbow: arm[1] - arm[0] } : {}) };
    const ankleSet = k.both?.ankle !== undefined || k[s]?.ankle !== undefined;
    if (flat && !ankleSet) p[s] = { ...p[s], ankle: pitch - p[s].hipFlex + p[s].knee };
  }
  return p;
}

function nudge(k: Key, via: Via, d: number, flat = true): Key {
  const leg = (v?: [number, number]): [number, number] | undefined => (v ? [v[0] + d, v[1]] : undefined);
  const arm = (v?: [number, number?]): [number, number?] | undefined => (v ? [v[0] + d, v[1] === undefined ? undefined : v[1] + d] : undefined);
  switch (via) {
    case 'pitch':
      return { ...k, pitch: (k.pitch ?? 0) + d };
    case 'roll':
      return { ...k, roll: (k.roll ?? 0) + d };
    case 'spine':
      return { ...k, spine: (k.spine ?? 0) + d };
    case 'thighs':
      return { ...k, legs: leg(k.legs), legL: leg(k.legL), legR: leg(k.legR) };
    case 'thighL':
      return { ...k, legL: leg(k.legL ?? k.legs) };
    case 'thighR':
      return { ...k, legR: leg(k.legR ?? k.legs) };
    case 'arms':
      return { ...k, arms: arm(k.arms), armL: arm(k.armL), armR: arm(k.armR) };
    case 'armL':
      return { ...k, armL: arm(k.armL ?? k.arms) };
    case 'armR':
      return { ...k, armR: arm(k.armR ?? k.arms) };
    case 'neck':
      return { ...k, neck: (k.neck ?? 0) + d };
    case 'ankles':
    case 'ankleL':
    case 'ankleR': {
      const p = basePose(k, flat);
      const out = { ...k };
      if (via !== 'ankleR') out.L = { ...k.L, ankle: p.L.ankle + d };
      if (via !== 'ankleL') out.R = { ...k.R, ankle: p.R.ankle + d };
      return out;
    }
  }
}

/** How a pattern's keys describe each side, so a pose can be adjusted the way its keys would be. */
interface Spec {
  worldLeg: [boolean, boolean];
  worldArm: [boolean, boolean];
  flat: [boolean, boolean];
}

const specs = new WeakMap<Pattern, Spec>();

function specOf(pat: Pattern): Spec {
  let sp = specs.get(pat);
  if (!sp) {
    const any = (f: (k: Key) => unknown) => pat.keys.some((k) => f(k) !== undefined);
    const flat = pat.flat !== false;
    sp = {
      worldLeg: [any((k) => k.legL ?? k.legs), any((k) => k.legR ?? k.legs)],
      worldArm: [any((k) => k.armL ?? k.arms), any((k) => k.armR ?? k.arms)],
      flat: [flat && !any((k) => k.L?.ankle ?? k.both?.ankle), flat && !any((k) => k.R?.ankle ?? k.both?.ankle)],
    };
    specs.set(pat, sp);
  }
  return sp;
}

/** The same adjustments as `nudge`, made on a pose between keys. */
function nudgePose(p: Pose, via: Via, d: number, sp: Spec): Pose {
  const out: Pose = { ...p, L: { ...p.L }, R: { ...p.R } };
  const sides = (want: 'L' | 'R' | 'both') => (want === 'both' ? (['L', 'R'] as const) : ([want] as const));
  switch (via) {
    case 'pitch':
      out.pitch += d;
      for (const s of ['L', 'R'] as const) {
        const i = s === 'L' ? 0 : 1;
        if (sp.worldLeg[i]) out[s].hipFlex += d;
        if (sp.worldArm[i]) out[s].shFlex += d;
      }
      break;
    case 'roll':
      out.roll += d;
      break;
    case 'spine':
      out.spine += d;
      for (const s of ['L', 'R'] as const) if (sp.worldArm[s === 'L' ? 0 : 1]) out[s].shFlex += d;
      break;
    case 'neck':
      out.neck += d;
      break;
    case 'thighs':
    case 'thighL':
    case 'thighR':
      for (const s of sides(via === 'thighs' ? 'both' : via === 'thighL' ? 'L' : 'R')) {
        out[s].hipFlex += d;
        out[s].knee += d;
      }
      break;
    case 'arms':
    case 'armL':
    case 'armR':
      for (const s of sides(via === 'arms' ? 'both' : via === 'armL' ? 'L' : 'R')) out[s].shFlex += d;
      break;
    case 'ankles':
    case 'ankleL':
    case 'ankleR':
      for (const s of sides(via === 'ankles' ? 'both' : via === 'ankleL' ? 'L' : 'R')) out[s].ankle += d;
      return out;
  }
  for (const s of ['L', 'R'] as const) if (sp.flat[s === 'L' ? 0 : 1]) out[s].ankle = out.pitch - out[s].hipFlex + out[s].knee;
  return out;
}

export function pointY(j: Joints, p: PinPoint): number {
  const two = (v: [V3, V3]) => (v[0][1] + v[1][1]) / 2;
  switch (p) {
    case 'toeL':
      return j.toe[0][1];
    case 'toeR':
      return j.toe[1][1];
    case 'toes':
      return two(j.toe);
    case 'heelL':
      return j.heel[0][1];
    case 'heelR':
      return j.heel[1][1];
    case 'heels':
      return two(j.heel);
    case 'kneeL':
      return j.knee[0][1];
    case 'kneeR':
      return j.knee[1][1];
    case 'knees':
      return two(j.knee);
    case 'handL':
      return j.hand[0][1];
    case 'handR':
      return j.hand[1][1];
    case 'hands':
      return two(j.hand);
    case 'elbowL':
      return j.elbow[0][1];
    case 'elbowR':
      return j.elbow[1][1];
    case 'elbows':
      return two(j.elbow);
    case 'shoulders':
      return two(j.shoulder);
    case 'pelvis':
      return j.pelvis[1];
    case 'chest':
      return j.chest[1];
    case 'head':
      return j.head[1];
  }
}

const minY = (pts: V3[]) => Math.min(...pts.map((p) => p[1]));
export const mid = (pts: V3[]): V3 => {
  const n = pts.length;
  return [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n, pts.reduce((a, p) => a + p[2], 0) / n];
};

/** Radius of the body where it touches: soles are on the skeleton, knees and backs are not. */
export const KNEE_PAD = 0.05;
export const BACK_PAD = 0.07;

/** Puts a posed body in the world according to how it touches things. Pure: the same pose lands in the same place. */
export function place(j: Joints, c: Contact): Joints {
  switch (c.kind) {
    case 'ground': {
      const on = c.on ?? 'feet';
      const idx = c.side === 'L' ? [0] : c.side === 'R' ? [1] : [0, 1];
      const pts = on === 'knees' ? idx.map((i) => j.knee[i]) : on === 'toes' ? idx.map((i) => j.toe[i]) : idx.flatMap((i) => [j.heel[i], j.toe[i]]);
      const anchor = on === 'knees' ? idx.map((i) => j.knee[i]) : idx.map((i) => j.toe[i]);
      const a = mid(anchor);
      const dy = (c.y ?? 0) + (on === 'knees' ? KNEE_PAD : 0) - minY(pts);
      return translate(j, c.slide ? [0, dy, 0] : [-a[0], dy, -a[2]]);
    }
    case 'hands': {
      const h = mid(j.hand);
      return translate(j, [-h[0], c.y - h[1], (c.z ?? 0) - h[2]]);
    }
    case 'rest':
      return translate(j, [0, c.y + BACK_PAD - minY(c.on(j)), 0]);
  }
}

/** The change to one angle that brings a point to its height: the root nearest to no change. */
function root(f: (d: number) => number, range = 120, step = 5): number {
  let best: [number, number] | null = null;
  let closest: [number, number] = [0, Infinity];
  let prev = f(-range);
  for (let d = -range + step; d <= range; d += step) {
    const fv = f(d);
    if (Math.abs(fv) < closest[1]) closest = [d, Math.abs(fv)];
    if (prev === 0 || prev * fv < 0) {
      if (!best || Math.abs(d - step / 2) < Math.abs((best[0] + best[1]) / 2)) best = [d - step, d];
    }
    prev = fv;
  }
  if (!best) return closest[0];
  let [lo, hi] = best;
  let flo = f(lo);
  for (let n = 0; n < 32; n++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if (flo * fm <= 0) hi = m;
    else {
      lo = m;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

function solvePin(k: Key, [pt, y, via]: Pin, pat: Pattern, flat: boolean): Key {
  const d = root((d) => pointY(place(solve(basePose(nudge(k, via, d, flat), flat)), pat.contact), pt) - y);
  return nudge(k, via, d, flat);
}

/** Keeps the pins that hold at both ends of a stretch of animation true in between, too. */
function settle(pose: Pose, pins: Pin[], pat: Pattern): Pose {
  const sp = specOf(pat);
  let cur = pose;
  for (let round = 0; round < 3; round++)
    for (const [pt, y, via] of pins) {
      const d = root((d) => pointY(place(solve(nudgePose(cur, via, d, sp)), pat.contact), pt) - y, 30, 3);
      cur = nudgePose(cur, via, d, sp);
    }
  return cur;
}

function sharedPins(a: Key, b: Key, f: number): Pin[] {
  const out: Pin[] = [];
  for (const [pt, y, via] of a.pin ?? []) {
    const o = b.pin?.find((q) => q[0] === pt && q[2] === via);
    if (o) out.push([pt, y + (o[1] - y) * f, via]);
  }
  return out;
}

export function keyPose(k: Key, pat: Pattern): Pose {
  const flat = pat.flat !== false;
  if (!k.pin?.length) return basePose(k, flat);
  let cur = k;
  // Pins can pull against each other (hands to the floor, toes to the floor): settle them together.
  for (let round = 0; round < 4; round++) for (const pin of k.pin) cur = solvePin(cur, pin, pat, flat);
  return basePose(cur, flat);
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const cache = new WeakMap<Pattern, Pose[]>();

function poses(pat: Pattern): Pose[] {
  let p = cache.get(pat);
  if (!p) {
    p = pat.keys.map((k) => keyPose(k, pat));
    cache.set(pat, p);
  }
  return p;
}

/** Pose and whole-body offsets at time t (seconds), looping. */
export function poseAt(pat: Pattern, t: number): { pose: Pose; lift: number; fwd: number } {
  const keys = pat.keys;
  const ps = poses(pat);
  if (keys.length === 1 || pat.hold) {
    // A hold breathes a little, so it reads as a held position rather than a frozen picture.
    const b = Math.sin((t / 4) * Math.PI * 2) * 1.2;
    return { pose: { ...ps[0], spine: ps[0].spine + b }, lift: keys[0].lift ?? 0, fwd: keys[0].fwd ?? 0 };
  }
  const u = (((t / pat.secs) % 1) + 1) % 1;
  let i = keys.length - 1;
  for (let n = 0; n < keys.length; n++) if (keys[n].t <= u) i = n;
  const j = (i + 1) % keys.length;
  const t0 = keys[i].t;
  const t1 = j > i ? keys[j].t : 1 + keys[0].t;
  const uu = u < t0 ? u + 1 : u;
  const f = smooth(Math.min(1, Math.max(0, (uu - t0) / Math.max(1e-6, t1 - t0))));
  const m = (x = 0, y = 0) => x + (y - x) * f;
  const pins = f > 0.001 && f < 0.999 ? sharedPins(keys[i], keys[j], f) : [];
  const mixed = blend(ps[i], ps[j], f);
  return { pose: pins.length ? settle(mixed, pins, pat) : mixed, lift: m(keys[i].lift, keys[j].lift), fwd: m(keys[i].fwd, keys[j].fwd) };
}

export interface Frame {
  joints: Joints;
  props: Prop[];
}

/** The body and its equipment in the world at time t. */
export function jointsAt(pat: Pattern, t: number): Joints {
  const { pose, lift, fwd } = poseAt(pat, t);
  const j = place(solve(pose), pat.contact);
  return lift || fwd ? translate(j, [0, lift, fwd]) : j;
}

/** Feet that stay where they start, with the height of what they stand on. */
function planted(pat: Pattern): [0 | 1, number][] {
  const c = pat.contact;
  if (c.kind !== 'ground' || c.slide || (c.on ?? 'feet') !== 'feet' || pat.keys.some((k) => k.lift || k.fwd)) return [];
  const out: [0 | 1, number][] = [];
  if (c.side !== 'R') out.push([0, c.y ?? 0]);
  if (c.side !== 'L') out.push([1, c.y ?? 0]);
  if (c.plant) out.push([c.plant.side === 'L' ? 0 : 1, c.plant.y]);
  return out;
}

/**
 * Two-bone leg solve: keeps a planted foot's toes where they started, on its surface, and lets the
 * knee find its place, bending the way the animated knee points. Joint angles alone would let the
 * feet drift as hips turn and knees bend.
 */
function plantFoot(j: Joints, i: 0 | 1, toeAt: V3, y: number): Joints {
  const toe = j.toe[i],
    heel = j.heel[i],
    ankle = j.ankle[i],
    hip = j.hip[i],
    knee = j.knee[i];
  const sole = Math.min(toe[1], heel[1]);
  // Where the ankle goes: the foot keeps its tilt, the toes go back to their spot, the sole to the surface.
  let target: V3 = [toeAt[0] + ankle[0] - toe[0], y + ankle[1] - sole, toeAt[2] + ankle[2] - toe[2]];
  const L1 = BODY.thigh,
    L2 = BODY.shin;
  let d = len(sub(target, hip));
  const reach = L1 + L2 - 1e-4;
  if (d > reach) {
    const u = sub(target, hip);
    target = add(hip, [(u[0] / d) * reach, (u[1] / d) * reach, (u[2] / d) * reach]);
    d = reach;
  }
  const u: V3 = [(target[0] - hip[0]) / d, (target[1] - hip[1]) / d, (target[2] - hip[2]) / d];
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const k0 = sub(knee, hip);
  const along = k0[0] * u[0] + k0[1] * u[1] + k0[2] * u[2];
  let v: V3 = [k0[0] - u[0] * along, k0[1] - u[1] * along, k0[2] - u[2] * along];
  let vl = len(v);
  if (vl < 1e-4) {
    // A straight leg gives no bend direction: bend forward, square to the leg.
    v = [0, u[2], -u[1]];
    vl = len(v) || 1;
  }
  v = [v[0] / vl, v[1] / vl, v[2] / vl];
  const newKnee: V3 = [hip[0] + u[0] * a + v[0] * h, hip[1] + u[1] * a + v[1] * h, hip[2] + u[2] * a + v[2] * h];
  const shift = sub(target, ankle);
  const pair = <T extends [V3, V3]>(arr: T, val: V3): [V3, V3] => (i === 0 ? [val, arr[1]] : [arr[0], val]);
  return { ...j, knee: pair(j.knee, newKnee), ankle: pair(j.ankle, target), heel: pair(j.heel, add(heel, shift)), toe: pair(j.toe, add(toe, shift)) };
}

const firsts = new WeakMap<Pattern, Joints>();

export function frameAt(pat: Pattern, t: number): Frame {
  let first = firsts.get(pat);
  if (!first) {
    first = jointsAt(pat, 0);
    firsts.set(pat, first);
  }
  let joints = jointsAt(pat, t);
  for (const [i, y] of planted(pat)) joints = plantFoot(joints, i, first.toe[i], y);
  return { joints, props: pat.props?.(joints, first) ?? [] };
}
