/**
 * The demo mannequin: one body, posed by joint angles (forward kinematics), so every movement in
 * the app is shown by the same figure in the same style. Metres; x = the figure's left, y = up,
 * z = the way the figure faces before it is turned. Angles in degrees.
 */

export type V3 = [number, number, number];
type M3 = number[]; // row-major 3×3

/** Body proportions for a 1.75 m adult. */
export const BODY = {
  hipHalf: 0.09,
  thigh: 0.44,
  shin: 0.43,
  foot: 0.2,
  torso: 0.5,
  shoulderHalf: 0.19,
  upperArm: 0.3,
  forearm: 0.26,
  hand: 0.08,
  neck: 0.08,
  head: 0.11,
} as const;

/** One side's joint angles. Flexion moves a limb forward; abduction away from the body. */
export interface Limb {
  hipFlex: number;
  hipAbd: number;
  hipRot: number;
  knee: number;
  /** + toes up, − on tiptoe. */
  ankle: number;
  shFlex: number;
  shAbd: number;
  /** Swings a raised arm forward (+) or back (−) in the horizontal plane. */
  shHoriz: number;
  /** Turns the upper arm on its long axis; + turns the forearm outward/up when the arm is out to the side. */
  shRot: number;
  elbow: number;
}

export interface Pose {
  /** Whole-body orientation: pitch tips the body forward (+) or back (−) about the hips; 90 = lying face down. */
  pitch: number;
  yaw: number;
  roll: number;
  /** Trunk on the pelvis: flexion (+ bends forward), side bend, twist. */
  spine: number;
  side: number;
  twist: number;
  neck: number;
  L: Limb;
  R: Limb;
}

export const NEUTRAL_LIMB: Limb = { hipFlex: 0, hipAbd: 4, hipRot: 0, knee: 0, ankle: 0, shFlex: 0, shAbd: 8, shHoriz: 0, shRot: 0, elbow: 8 };
export const NEUTRAL: Pose = { pitch: 0, yaw: 0, roll: 0, spine: 0, side: 0, twist: 0, neck: 0, L: NEUTRAL_LIMB, R: NEUTRAL_LIMB };

/** Joints of the posed body. */
export interface Joints {
  pelvis: V3;
  chest: V3;
  neck: V3;
  head: V3;
  shoulder: [V3, V3];
  elbow: [V3, V3];
  wrist: [V3, V3];
  hand: [V3, V3];
  hip: [V3, V3];
  knee: [V3, V3];
  ankle: [V3, V3];
  heel: [V3, V3];
  toe: [V3, V3];
}

const rad = (d: number) => (d * Math.PI) / 180;
const mul = (a: M3, b: M3): M3 => {
  const o = new Array<number>(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
};
const apply = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const rx = (d: number): M3 => {
  const c = Math.cos(rad(d)),
    s = Math.sin(rad(d));
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const ry = (d: number): M3 => {
  const c = Math.cos(rad(d)),
    s = Math.sin(rad(d));
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const rz = (d: number): M3 => {
  const c = Math.cos(rad(d)),
    s = Math.sin(rad(d));
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/**
 * Forward kinematics with the pelvis at the origin. Rotating about x by −angle swings a
 * hanging limb forward; the left side is +x, so rotations about y and z are mirrored for the right.
 */
export function solve(p: Pose): Joints {
  const root = mul(mul(ry(p.yaw), rx(p.pitch)), rz(p.roll));
  const trunk = mul(mul(mul(root, rx(p.spine)), rz(-p.side)), ry(p.twist));
  const pelvis: V3 = [0, 0, 0];
  const chest = apply(trunk, [0, BODY.torso, 0]);
  const neck = add(chest, apply(trunk, [0, BODY.neck, 0]));
  const head = add(neck, apply(mul(trunk, rx(p.neck)), [0, BODY.head, 0.015]));

  const side = (k: 0 | 1) => {
    const s = k === 0 ? 1 : -1;
    const l = k === 0 ? p.L : p.R;
    const hip = apply(root, [s * BODY.hipHalf, 0, 0]);
    const thighM = mul(mul(mul(root, rx(-l.hipFlex)), rz(s * l.hipAbd)), ry(s * l.hipRot));
    const knee = add(hip, apply(thighM, [0, -BODY.thigh, 0]));
    const shinM = mul(thighM, rx(l.knee));
    const ankle = add(knee, apply(shinM, [0, -BODY.shin, 0]));
    const footM = mul(shinM, rx(-l.ankle));
    const toe = add(ankle, apply(footM, [0, -0.06, BODY.foot - 0.05]));
    const heel = add(ankle, apply(footM, [0, -0.06, -0.05]));

    const shoulder = add(chest, apply(trunk, [s * BODY.shoulderHalf, -0.03, 0]));
    const armM = mul(mul(mul(mul(trunk, ry(-s * l.shHoriz)), rz(s * l.shAbd)), rx(-l.shFlex)), ry(s * l.shRot));
    const elbow = add(shoulder, apply(armM, [0, -BODY.upperArm, 0]));
    const foreM = mul(armM, rx(-l.elbow));
    const wrist = add(elbow, apply(foreM, [0, -BODY.forearm, 0]));
    const hand = add(wrist, apply(foreM, [0, -BODY.hand, 0]));
    return { hip, knee, ankle, toe, heel, shoulder, elbow, wrist, hand };
  };
  const a = side(0),
    b = side(1);
  return {
    pelvis,
    chest,
    neck,
    head,
    shoulder: [a.shoulder, b.shoulder],
    elbow: [a.elbow, b.elbow],
    wrist: [a.wrist, b.wrist],
    hand: [a.hand, b.hand],
    hip: [a.hip, b.hip],
    knee: [a.knee, b.knee],
    ankle: [a.ankle, b.ankle],
    heel: [a.heel, b.heel],
    toe: [a.toe, b.toe],
  };
}

export function allPoints(j: Joints): V3[] {
  return [j.pelvis, j.chest, j.neck, j.head, ...j.shoulder, ...j.elbow, ...j.wrist, ...j.hand, ...j.hip, ...j.knee, ...j.ankle, ...j.heel, ...j.toe];
}

export function translate(j: Joints, d: V3): Joints {
  const t = (v: V3) => add(v, d);
  const t2 = (v: [V3, V3]): [V3, V3] => [t(v[0]), t(v[1])];
  return {
    pelvis: t(j.pelvis),
    chest: t(j.chest),
    neck: t(j.neck),
    head: t(j.head),
    shoulder: t2(j.shoulder),
    elbow: t2(j.elbow),
    wrist: t2(j.wrist),
    hand: t2(j.hand),
    hip: t2(j.hip),
    knee: t2(j.knee),
    ankle: t2(j.ankle),
    heel: t2(j.heel),
    toe: t2(j.toe),
  };
}

/** Linear blend of two poses (angles), for keyframe animation. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * t;
  const limb = (x: Limb, y: Limb): Limb => ({
    hipFlex: m(x.hipFlex, y.hipFlex),
    hipAbd: m(x.hipAbd, y.hipAbd),
    hipRot: m(x.hipRot, y.hipRot),
    knee: m(x.knee, y.knee),
    ankle: m(x.ankle, y.ankle),
    shFlex: m(x.shFlex, y.shFlex),
    shAbd: m(x.shAbd, y.shAbd),
    shHoriz: m(x.shHoriz, y.shHoriz),
    shRot: m(x.shRot, y.shRot),
    elbow: m(x.elbow, y.elbow),
  });
  return {
    pitch: m(a.pitch, b.pitch),
    yaw: m(a.yaw, b.yaw),
    roll: m(a.roll, b.roll),
    spine: m(a.spine, b.spine),
    side: m(a.side, b.side),
    twist: m(a.twist, b.twist),
    neck: m(a.neck, b.neck),
    L: limb(a.L, b.L),
    R: limb(a.R, b.R),
  };
}
