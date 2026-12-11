/**
 * The 3D view. Height and width come from the measured image points, in metres (the same points
 * the numbers use); depth comes from the pose model's own 3D estimate, smoothed. That estimate is
 * steady but not true to life, so the view is labelled an estimate and nothing is measured from it.
 */
import { BONES } from '@/form/landmarks';
import { fillGaps, lowpass } from '@/form/signal';
import type { PoseTrack } from '@/form/types';
import type { LabAnalysis } from './types';

export type V3 = [number, number, number];

/** Per frame: 33 points as [x right, y up, z toward the camera], metres, floor at y = 0. Null when no one was found. */
export interface Scene {
  t: number[];
  frames: (V3[] | null)[];
  /** Body height in the scene, metres, for framing. */
  span: number;
}

const fin = (v: number) => Number.isFinite(v);

export function buildScene(track: PoseTrack, a: LabAnalysis): Scene {
  const { frames, width: W, height: H, fps } = track;
  const mpp = fin(a.metresPerPx) ? a.metresPerPx : NaN;
  const t = frames.map((f) => f.t);
  if (!fin(mpp) || !fin(a.floorY) || !fin(a.centreX)) return { t, frames: frames.map(() => null), span: 1.8 };
  // Depth per point, smoothed hard: the raw estimate wobbles frame to frame.
  const depth: number[][] = [];
  for (let k = 0; k < 33; k++) {
    const z = frames.map((f) => (f.world ? -f.world[k * 3 + 2] : NaN));
    const filled = fillGaps(z, Math.round(fps * 0.3));
    depth.push(
      filled.some(fin)
        ? lowpass(
            filled.map((v) => (fin(v) ? v : 0)),
            fps,
            3,
          )
        : filled.map(() => 0),
    );
  }
  let top = 0;
  const out = frames.map((f, i) => {
    if (!f.img) return null;
    const pts: V3[] = [];
    for (let k = 0; k < 33; k++) {
      const x = (f.img[k * 4] * W - a.centreX) * mpp;
      const y = (a.floorY - f.img[k * 4 + 1] * H) * mpp;
      const z = fin(depth[k][i]) ? Math.max(-0.8, Math.min(0.8, depth[k][i])) : 0;
      pts.push([x, y, z]);
      if (k === 0 && y > top) top = y;
    }
    return pts;
  });
  return { t, frames: out, span: Math.max(1.2, Math.min(2.4, top + 0.15)) };
}

export function sceneFrame(s: Scene, time: number): V3[] | null {
  if (!s.t.length) return null;
  let lo = 0,
    hi = s.t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s.t[mid] <= time) lo = mid;
    else hi = mid;
  }
  const i = Math.abs(s.t[hi] - time) < Math.abs(s.t[lo] - time) ? hi : lo;
  return s.frames[i] ?? s.frames[lo] ?? null;
}

export interface ViewOpts {
  /** Turn around the body, radians (0 = facing the camera). */
  yaw: number;
  /** Looking down, radians. */
  pitch: number;
  w: number;
  h: number;
  span: number;
  colors: { left: string; right: string; mid: string; floor: string; floorAlt: string };
}

/** Screen position and depth of a scene point for a camera orbiting the body. */
export function project(p: V3, o: Pick<ViewOpts, 'yaw' | 'pitch' | 'w' | 'h' | 'span'>): [number, number, number] {
  const cy = Math.cos(o.yaw),
    sy = Math.sin(o.yaw),
    cp = Math.cos(o.pitch),
    sp = Math.sin(o.pitch);
  const midY = o.span * 0.48;
  // Turn about the vertical axis, then tilt.
  const x1 = p[0] * cy - p[2] * sy;
  const z1 = p[0] * sy + p[2] * cy;
  const y0 = p[1] - midY;
  const y1 = y0 * cp - z1 * sp;
  const z2 = y0 * sp + z1 * cp;
  const dist = o.span * 2.6;
  // The body fills about 80% of the height (less on a narrow canvas), with gentle perspective.
  const scale = Math.min((o.h * 0.74) / o.span, (o.w * 0.9) / 2.1);
  const k = (scale * dist) / (dist - z2);
  return [o.w / 2 + x1 * k, o.h / 2 - y1 * k, z2];
}

const LEFT = new Set([11, 13, 15, 23, 25, 27, 29, 31]);
const RIGHT = new Set([12, 14, 16, 24, 26, 28, 30, 32]);

/** Draws the floor and the skeleton. Person's left in the left colour, right in the right colour. */
export function drawScene(ctx: CanvasRenderingContext2D, pts: V3[] | null, o: ViewOpts): void {
  ctx.clearRect(0, 0, o.w, o.h);
  // Checkerboard floor, 1.8 m square, 30 cm tiles.
  const tile = 0.3,
    half = 0.9;
  for (let i = -half; i < half - 1e-6; i += tile) {
    for (let j = -half; j < half - 1e-6; j += tile) {
      const q = [project([i, 0, j], o), project([i + tile, 0, j], o), project([i + tile, 0, j + tile], o), project([i, 0, j + tile], o)];
      ctx.fillStyle = (Math.round((i + half) / tile) + Math.round((j + half) / tile)) % 2 ? o.colors.floor : o.colors.floorAlt;
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let m = 1; m < 4; m++) ctx.lineTo(q[m][0], q[m][1]);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (!pts) return;
  const P = pts.map((p) => project(p, o));
  const lw = Math.max(2.5, o.w / 110);
  // Far bones first so near ones draw on top.
  const bones = BONES.map(([a, b]) => ({ a, b, z: (P[a][2] + P[b][2]) / 2 })).sort((u, v) => u.z - v.z);
  ctx.lineCap = 'round';
  for (const { a, b } of bones) {
    ctx.strokeStyle = LEFT.has(a) && LEFT.has(b) ? o.colors.left : RIGHT.has(a) && RIGHT.has(b) ? o.colors.right : o.colors.mid;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(P[a][0], P[a][1]);
    ctx.lineTo(P[b][0], P[b][1]);
    ctx.stroke();
  }
  for (const k of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    ctx.fillStyle = LEFT.has(k) ? o.colors.left : RIGHT.has(k) ? o.colors.right : o.colors.mid;
    ctx.beginPath();
    ctx.arc(P[k][0], P[k][1], k === 0 ? lw * 2.4 : lw * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}
