/**
 * Draws the demo mannequin and its equipment on a 2D canvas: shaded capsules for limbs, boxes for
 * benches, all sorted far to near. One style for every movement.
 */
import { frameAt, mid, type Frame, type Pattern, type Prop } from './animate';
import { add, allPoints, len, sub, type Joints, type V3 } from './rig';

export interface Theme {
  /** Mannequin: shadow side, lit side, rim. */
  body: [string, string, string];
  /** Metal and equipment. */
  kit: [string, string, string];
  /** Benches, boxes, pads. */
  pad: [string, string];
  floor: string;
  grid: string;
  /** Text-free accent for cables and bands. */
  line: string;
}

export const LIGHT: Theme = {
  body: ['#8f96a3', '#e9ecf1', '#b9bfc9'],
  kit: ['#2b2f36', '#6b7280', '#3d424b'],
  pad: ['#3f4652', '#5c6574'],
  floor: 'rgba(20,24,32,0.07)',
  grid: 'rgba(20,24,32,0.08)',
  line: 'rgba(20,24,32,0.45)',
};

export const DARK: Theme = {
  body: ['#5d6470', '#dfe3ea', '#9aa1ad'],
  kit: ['#15181d', '#8b93a1', '#3a3f48'],
  pad: ['#2a2f37', '#434a56'],
  floor: 'rgba(255,255,255,0.05)',
  grid: 'rgba(255,255,255,0.07)',
  line: 'rgba(255,255,255,0.45)',
};

export interface Camera {
  /** Turn around the figure, degrees (0 = the figure faces the camera). */
  yaw: number;
  /** Looking down, degrees. */
  tilt: number;
  w: number;
  h: number;
  /** What the view frames: centre and size in metres. */
  centre: V3;
  span: number;
}

export type Projector = (p: V3) => [number, number, number];

export function projector(c: Camera): Projector {
  const yaw = (c.yaw * Math.PI) / 180;
  const tilt = (c.tilt * Math.PI) / 180;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(tilt),
    sp = Math.sin(tilt);
  const dist = c.span * 2.8;
  const scale = (Math.min(c.w, c.h) * 0.86) / c.span;
  return (p) => {
    const x0 = p[0] - c.centre[0],
      y0 = p[1] - c.centre[1],
      z0 = p[2] - c.centre[2];
    const x1 = x0 * cy - z0 * sy;
    const z1 = x0 * sy + z0 * cy;
    const y1 = y0 * cp - z1 * sp;
    const z2 = y0 * sp + z1 * cp;
    const k = (scale * dist) / (dist - z2);
    return [c.w / 2 + x1 * k, c.h / 2 - y1 * k, z2];
  };
}

/** Pixel size of one metre at a point. */
function pxPerM(P: Projector, p: V3): number {
  const a = P(p),
    b = P([p[0], p[1] + 0.1, p[2]]);
  return Math.hypot(a[0] - b[0], a[1] - b[1]) * 10;
}

/** Everything the loop ever reaches: framing that stays still while the figure moves. */
export function bounds(pat: Pattern, steps = 24): { centre: V3; span: number } {
  const lo: V3 = [Infinity, 0, Infinity],
    hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < steps; i++) {
    const f = frameAt(pat, (i / steps) * pat.secs);
    const pts = [...allPoints(f.joints), ...propPoints(f.props, f.joints)];
    for (const p of pts) for (let a = 0; a < 3; a++) ((lo[a] = Math.min(lo[a], p[a])), (hi[a] = Math.max(hi[a], p[a])));
  }
  lo[1] = Math.min(lo[1], 0);
  const centre: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const span = Math.max(hi[1] - lo[1] + 0.25, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) * 0.85 + 0.3, 1.2);
  return { centre, span };
}

function propPoints(props: Prop[], j: Joints): V3[] {
  const out: V3[] = [];
  for (const p of props) {
    if (p.at) out.push(p.at);
    if (p.from) out.push(p.from);
    if (p.to) out.push(p.to);
    if (p.kind === 'barbell' || p.kind === 'trapbar') out.push(...j.hand);
  }
  return out;
}

type Prim = { z: number; draw: (ctx: CanvasRenderingContext2D) => void };

const norm = (v: V3): V3 => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const scale = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A shaded capsule between two points: lit on the upper-left edge, like a lamp above the camera. */
function capsule(P: Projector, a: V3, b: V3, r: number, shade: [string, string, string]): Prim {
  const A = P(a),
    B = P(b);
  const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const w = Math.max(1.2, 2 * r * pxPerM(P, m));
  return {
    z: (A[2] + B[2]) / 2,
    draw: (ctx) => {
      let nx = -(B[1] - A[1]),
        ny = B[0] - A[0];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      // Light from above-left: the edge facing up and left is the lit one.
      if (nx + ny * 1.6 > 0) ((nx = -nx), (ny = -ny));
      const cx = (A[0] + B[0]) / 2,
        cy = (A[1] + B[1]) / 2;
      const g = ctx.createLinearGradient(cx + (nx * w) / 2, cy + (ny * w) / 2, cx - (nx * w) / 2, cy - (ny * w) / 2);
      g.addColorStop(0, shade[2]);
      g.addColorStop(0.3, shade[1]);
      g.addColorStop(1, shade[0]);
      ctx.strokeStyle = g;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0] + (Math.abs(B[0] - A[0]) + Math.abs(B[1] - A[1]) < 0.5 ? 0.5 : 0), B[1]);
      ctx.stroke();
    },
  };
}

function ball(P: Projector, c: V3, r: number, shade: [string, string, string]): Prim {
  const C = P(c);
  const R = r * pxPerM(P, c);
  return {
    z: C[2],
    draw: (ctx) => {
      const g = ctx.createRadialGradient(C[0] - R * 0.35, C[1] - R * 0.4, R * 0.1, C[0], C[1], R);
      g.addColorStop(0, shade[1]);
      g.addColorStop(1, shade[0]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(C[0], C[1], R, 0, Math.PI * 2);
      ctx.fill();
    },
  };
}

/** A flat disc (a weight plate) facing along its axis. */
function disc(P: Projector, c: V3, axis: V3, r: number, th: Theme): Prim[] {
  const a = norm(axis);
  let u = cross(a, [0, 1, 0]);
  if (len(u) < 1e-3) u = cross(a, [1, 0, 0]);
  u = norm(u);
  const v = cross(a, u);
  const ring = (o: V3) => Array.from({ length: 20 }, (_, i) => add(o, add(scale(u, Math.cos((i / 20) * Math.PI * 2) * r), scale(v, Math.sin((i / 20) * Math.PI * 2) * r))));
  const w = 0.025;
  const front = ring(add(c, scale(a, w))),
    back = ring(add(c, scale(a, -w)));
  const C = P(c);
  // The rim: a band joining both faces, then the face toward the camera.
  const nearFace = P(add(c, scale(a, w)))[2] > P(add(c, scale(a, -w)))[2] ? front : back;
  return [
    { z: C[2] - 0.001, draw: (ctx) => quad(P, back, th.kit[0]).draw(ctx) },
    {
      z: C[2],
      draw: (ctx) => {
        for (let i = 0; i < 20; i++) quad(P, [front[i], front[(i + 1) % 20], back[(i + 1) % 20], back[i]], th.kit[0]).draw(ctx);
      },
    },
    {
      z: C[2] + 0.001,
      draw: (ctx) => {
        quad(P, nearFace, th.kit[2]).draw(ctx);
        quad(
          P,
          ring(add(c, scale(a, nearFace === front ? w + 0.001 : -w - 0.001))).map((p) => add(c, scale(sub(p, c), 0.25))),
          th.kit[1],
        ).draw(ctx);
      },
    },
  ];
}

function quad(P: Projector, pts: V3[], fill: string, stroke?: string): Prim {
  const Q = pts.map(P);
  return {
    z: Q.reduce((a, q) => a + q[2], 0) / Q.length,
    draw: (ctx) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(Q[0][0], Q[0][1]);
      for (let i = 1; i < Q.length; i++) ctx.lineTo(Q[i][0], Q[i][1]);
      ctx.closePath();
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    },
  };
}

function line(P: Projector, a: V3, b: V3, color: string, px = 1.5): Prim {
  const A = P(a),
    B = P(b);
  return {
    z: Math.min(A[2], B[2]) - 0.5,
    draw: (ctx) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = px;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.stroke();
    },
  };
}

/** A box between two points along its length, with a width across and thickness below the top face. */
function cuboid(P: Projector, from: V3, to: V3, width: number, thick: number, th: Theme): Prim[] {
  const along = norm(sub(to, from));
  let across = cross(along, [0, 1, 0]);
  if (len(across) < 1e-3) across = [1, 0, 0];
  across = scale(norm(across), width / 2);
  const down = scale(norm(cross(across, along)), -thick);
  const up = len(down) ? down : ([0, -thick, 0] as V3);
  const a0 = add(from, across),
    a1 = sub(from, across),
    b0 = add(to, across),
    b1 = sub(to, across);
  const c = (v: V3) => add(v, up);
  const faces: [V3[], string][] = [
    [[a0, b0, b1, a1], th.pad[1]],
    [[a0, b0, c(b0), c(a0)], th.pad[0]],
    [[a1, b1, c(b1), c(a1)], th.pad[0]],
    [[a0, a1, c(a1), c(a0)], th.pad[0]],
    [[b0, b1, c(b1), c(b0)], th.pad[0]],
  ];
  return faces.map(([pts, col]) => quad(P, pts, col));
}

function boxAt(P: Projector, top: V3, size: V3, th: Theme): Prim[] {
  const [w, h, d] = size;
  const from: V3 = [top[0], top[1], top[2] - d / 2],
    to: V3 = [top[0], top[1], top[2] + d / 2];
  return cuboid(P, from, to, w, h, th);
}

/** Lateral direction of the trunk (left to right shoulder). */
const lateral = (j: Joints): V3 => norm(sub(j.shoulder[1], j.shoulder[0]));

function weights(P: Projector, j: Joints, p: Prop, th: Theme): Prim[] {
  const out: Prim[] = [];
  const hands = p.hand === 'L' ? [0] : p.hand === 'R' ? [1] : [0, 1];
  const metal: [string, string, string] = [th.kit[0], th.kit[1], th.kit[2]];
  if (p.at) {
    const ax = lateral(j);
    out.push(capsule(P, add(p.at, scale(ax, -0.1)), add(p.at, scale(ax, 0.1)), 0.016, metal));
    for (const s of [-1, 1]) out.push(capsule(P, add(p.at, scale(ax, s * 0.1)), add(p.at, scale(ax, s * 0.15)), 0.06, metal));
    return out;
  }
  for (const i of hands) {
    const h = j.hand[i];
    const fore = norm(sub(j.hand[i], j.wrist[i]));
    if (p.kind === 'dumbbells' || p.kind === 'dumbbell') {
      let ax = p.axis === 'forward' ? norm(cross(lateral(j), fore)) : p.axis === 'up' ? norm(sub(j.neck, j.pelvis)) : lateral(j);
      if (len(ax) < 1e-3) ax = [1, 0, 0];
      const c = add(h, scale(fore, -0.03));
      out.push(capsule(P, add(c, scale(ax, -0.1)), add(c, scale(ax, 0.1)), 0.016, metal));
      for (const s of [-1, 1]) out.push(capsule(P, add(c, scale(ax, s * 0.1)), add(c, scale(ax, s * 0.15)), 0.06, metal));
    } else if (p.kind === 'kettlebells' || p.kind === 'kettlebell') {
      out.push(ball(P, add(h, scale(fore, 0.1)), 0.09, metal));
    }
  }
  return out;
}

function propPrims(P: Projector, j: Joints, p: Prop, th: Theme): Prim[] {
  const metal: [string, string, string] = [th.kit[0], th.kit[1], th.kit[2]];
  switch (p.kind) {
    case 'barbell': {
      const c = p.at ?? mid(j.hand);
      let dir = sub(j.hand[1], j.hand[0]);
      dir = p.at || len(dir) < 0.2 ? lateral(j) : norm(dir);
      const out = [capsule(P, add(c, scale(dir, -1.05)), add(c, scale(dir, 1.05)), 0.014, metal)];
      for (const s of [-1, 1]) out.push(...disc(P, add(c, scale(dir, s * 0.82)), dir, 0.225, th));
      return out;
    }
    case 'trapbar': {
      const c = mid(j.hand);
      const ax = lateral(j);
      const fw = norm(cross(ax, [0, 1, 0]));
      const corner = (a: number, b: number) => add(c, add(scale(ax, a), scale(fw, b)));
      const ring = [corner(-0.3, 0.3), corner(0.3, 0.3), corner(0.38, 0), corner(0.3, -0.3), corner(-0.3, -0.3), corner(-0.38, 0)];
      const out: Prim[] = [];
      for (let i = 0; i < ring.length; i++) out.push(capsule(P, ring[i], ring[(i + 1) % ring.length], 0.016, metal));
      for (const s of [-1, 1]) out.push(...disc(P, corner(s * 0.6, 0), ax, 0.225, th));
      return out;
    }
    case 'dumbbells':
    case 'dumbbell':
    case 'kettlebells':
    case 'kettlebell':
      return weights(P, j, p, th);
    case 'medball':
      return [ball(P, add(mid(j.hand), scale(norm(sub(mid(j.hand), mid(j.wrist))), 0.06)), 0.12, [th.pad[0], th.pad[1], th.pad[1]])];
    case 'wheel': {
      const c = add(mid(j.hand), [0, -0.0, 0]);
      const ax = lateral(j);
      return [capsule(P, add(c, scale(ax, -0.12)), add(c, scale(ax, 0.12)), 0.014, metal), capsule(P, add(c, scale(ax, -0.03)), add(c, scale(ax, 0.03)), 0.09, metal)];
    }
    case 'box':
      return boxAt(P, p.at!, p.size!, th);
    case 'slab':
      return cuboid(P, p.from!, p.to!, p.size?.[0] ?? 0.3, p.size?.[1] ?? 0.06, th);
    case 'bar': {
      const y = p.at?.[1] ?? mid(j.hand)[1];
      const c: V3 = p.at ?? [0, y, mid(j.hand)[2]];
      return [capsule(P, [c[0] - 0.65, c[1], c[2]], [c[0] + 0.65, c[1], c[2]], 0.016, metal)];
    }
    case 'bars': {
      const out: Prim[] = [];
      for (const i of [0, 1]) {
        const h = j.hand[i];
        const x = p.at ? (i === 0 ? 1 : -1) * Math.abs(p.at[0]) : h[0];
        const y = p.at?.[1] ?? h[1];
        const z = p.at?.[2] ?? h[2];
        out.push(capsule(P, [x, y, z - 0.35], [x, y, z + 0.35], 0.02, metal));
        out.push(capsule(P, [x, y, z - 0.3], [x, 0, z - 0.3], 0.018, metal), capsule(P, [x, y, z + 0.3], [x, 0, z + 0.3], 0.018, metal));
      }
      return out;
    }
    case 'cable': {
      const from = p.from!;
      const hands = p.hand === 'L' ? [j.hand[0]] : p.hand === 'R' ? [j.hand[1]] : [mid(j.hand)];
      const out = hands.map((h) => line(P, from, h, th.line, 1.4));
      if (p.column !== false) out.push(capsule(P, [from[0], 0, from[2]], [from[0], Math.max(2.1, from[1]), from[2]], 0.04, metal));
      return out;
    }
    case 'landmine': {
      const from = p.from ?? [0, 0, -1.4];
      const h = mid(j.hand);
      const dir = norm(sub(h, from));
      return [capsule(P, from, add(h, scale(dir, 0.25)), 0.016, metal), ...disc(P, add(h, scale(dir, 0.2)), dir, 0.2, th)];
    }
    case 'wall': {
      const z = p.at?.[2] ?? -0.4;
      const x = p.at?.[0] ?? 0;
      return [
        quad(
          P,
          [
            [x - 1.1, 0, z],
            [x + 1.1, 0, z],
            [x + 1.1, 2.4, z],
            [x - 1.1, 2.4, z],
          ],
          th.floor,
          th.grid,
        ),
      ];
    }
  }
}

function bodyPrims(P: Projector, j: Joints, th: Theme): Prim[] {
  const out: Prim[] = [];
  const b = th.body;
  // The far side is drawn a shade darker so left and right read apart in any view.
  const far = (i: number) => {
    const a = P(j.shoulder[0])[2],
      c = P(j.shoulder[1])[2];
    return (i === 0 ? a < c : c < a) ? ([shadeDown(b[0]), shadeDown(b[1]), b[2]] as [string, string, string]) : b;
  };
  out.push(capsule(P, j.pelvis, j.chest, 0.115, b));
  out.push(capsule(P, j.hip[0], j.hip[1], 0.1, b));
  out.push(capsule(P, j.shoulder[0], j.shoulder[1], 0.065, b));
  out.push(capsule(P, j.chest, j.neck, 0.05, b));
  out.push(ball(P, j.head, 0.1, [b[0], b[1], b[2]]));
  for (const i of [0, 1]) {
    const s = far(i);
    out.push(capsule(P, j.hip[i], j.knee[i], 0.075, s));
    out.push(capsule(P, j.knee[i], j.ankle[i], 0.055, s));
    out.push(capsule(P, j.heel[i], j.toe[i], 0.04, s));
    out.push(capsule(P, j.shoulder[i], j.elbow[i], 0.048, s));
    out.push(capsule(P, j.elbow[i], j.wrist[i], 0.04, s));
    out.push(capsule(P, j.wrist[i], j.hand[i], 0.034, s));
  }
  return out;
}

function shadeDown(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v: number) => Math.round(v * 0.82);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function floorPrims(ctx: CanvasRenderingContext2D, P: Projector, f: Frame, th: Theme): void {
  const c = f.joints.pelvis;
  // Grid: 3 m square around the figure, 50 cm lines.
  ctx.strokeStyle = th.grid;
  ctx.lineWidth = 1;
  const cx = Math.round(c[0] * 2) / 2,
    cz = Math.round(c[2] * 2) / 2;
  for (let i = -3; i <= 3; i++) {
    for (const [a, b] of [
      [
        [cx + i * 0.5, 0, cz - 1.5],
        [cx + i * 0.5, 0, cz + 1.5],
      ],
      [
        [cx - 1.5, 0, cz + i * 0.5],
        [cx + 1.5, 0, cz + i * 0.5],
      ],
    ] as [V3, V3][]) {
      const A = P(a),
        B = P(b);
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.stroke();
    }
  }
  // Soft shadow under the body.
  ctx.fillStyle = th.floor;
  const pts = allPoints(f.joints);
  for (const p of pts) {
    const S = P([p[0], 0, p[2]]);
    const r = Math.max(2, 0.09 * pxPerM(P, [p[0], 0, p[2]]) * Math.max(0.3, 1 - p[1] / 2.4));
    ctx.beginPath();
    ctx.ellipse(S[0], S[1], r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawFrame(ctx: CanvasRenderingContext2D, f: Frame, cam: Camera, th: Theme): void {
  const P = projector(cam);
  ctx.clearRect(0, 0, cam.w, cam.h);
  floorPrims(ctx, P, f, th);
  const prims = [...f.props.flatMap((p) => propPrims(P, f.joints, p, th)), ...bodyPrims(P, f.joints, th)];
  prims.sort((a, b) => a.z - b.z);
  for (const p of prims) p.draw(ctx);
}
