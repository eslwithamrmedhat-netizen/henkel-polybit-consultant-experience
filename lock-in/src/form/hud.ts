/**
 * On-screen overlay for the form check: skeleton, joint angles, bar path, rep counter and bar
 * speed, drawn over the video (or on its own) frame by frame. The numbers are the same ones the
 * analysis uses, so what you see on screen matches the report.
 */
import { sentence } from '@/components/case';
import { barMotion } from './analyze';
import { EXERCISES } from './exercises';
import { BONES, SIDE, type Side } from './landmarks';
import { angle } from './signal';
import type { ExerciseId, FormAnalysis, PoseFrame, PoseTrack } from './types';

export type Phase = 'down' | 'up' | 'hold';

export interface HudSeries {
  /** Bar point, 0–1 of the frame. */
  barX: number[];
  barY: number[];
  /** Bar speed, m/s, + = up. */
  speed: number[];
  /** Joint angles on the side nearest the camera, degrees (NaN when unseen). */
  knee: number[];
  hip: number[];
  elbow: number[];
  side: Side;
  /** Rep shown at each frame (1-based; 0 before the first rep). */
  rep: number[];
  phase: Phase[];
  /** First frame of each counted rep, for the bar-path trail. */
  repStart: number[];
  peak: number;
}

const fin = (v: number) => Number.isFinite(v);

/** Upper-body lifts show the elbow; the rest show knee and hip. */
export const upperBody = (ex: ExerciseId) => ex === 'bench' || ex === 'ohp' || ex === 'pullup' || ex === 'pushup';

export function hudSeries(track: PoseTrack, exercise: ExerciseId, analysis: FormAnalysis, heightCm?: number): HudSeries {
  const { p, near, xpx, ypx, speed } = barMotion(track, exercise, { heightCm });
  const S = SIDE[near];
  const pt = (j: number, i: number) => [p.x[j][i], p.y[j][i]];
  const n = p.n;
  const knee: number[] = [];
  const hip: number[] = [];
  const elbow: number[] = [];
  for (let i = 0; i < n; i++) {
    knee.push(angle(pt(S.hip, i), pt(S.knee, i), pt(S.ankle, i)));
    hip.push(angle(pt(S.shoulder, i), pt(S.hip, i), pt(S.knee, i)));
    elbow.push(angle(pt(S.shoulder, i), pt(S.elbow, i), pt(S.wrist, i)));
  }
  const reps = analysis.reps;
  const startsDown = EXERCISES[exercise].startsWith === 'eccentric';
  const rep: number[] = [];
  const phase: Phase[] = [];
  const repStart = reps.map((r) => Math.max(0, Math.floor((startsDown ? r.start : r.end - r.concentricSec) * track.fps)));
  for (let i = 0; i < n; i++) {
    const t = p.t[i];
    let k = 0;
    for (const r of reps) if (t >= (startsDown ? r.start : r.end - r.concentricSec) - 0.05) k = r.index;
    rep.push(k);
    const up = reps.some((r) => t >= r.end - r.concentricSec && t <= r.end);
    phase.push(up ? 'up' : fin(speed[i]) && speed[i] < -0.05 ? 'down' : 'hold');
  }
  const peak = Math.max(0.3, ...reps.map((r) => r.pcv));
  return {
    barX: xpx.map((v) => v / track.width),
    barY: ypx.map((v) => v / track.height),
    speed,
    knee,
    hip,
    elbow,
    side: near,
    rep,
    phase,
    repStart,
    peak,
  };
}

/** Live readout while the clip is still being tracked: raw angles, a short bar trail and a rough rep count. */
export interface LiveReadout {
  knee: number;
  hip: number;
  elbow: number;
  side: Side;
  trail: [number, number][];
  reps: number;
  visible: number;
}

export function liveReadout(frames: PoseFrame[], exercise: ExerciseId, w: number, h: number): LiveReadout | null {
  const f = frames[frames.length - 1];
  if (!f?.img) return null;
  const img = f.img;
  const vis = (j: number) => img[j * 4 + 3];
  const side: Side = ['shoulder', 'hip', 'knee', 'ankle'].reduce((s, k) => s + vis(SIDE.left[k as 'hip']) - vis(SIDE.right[k as 'hip']), 0) >= 0 ? 'left' : 'right';
  const S = SIDE[side];
  const P = (j: number) => (vis(j) >= 0.5 ? [img[j * 4] * w, img[j * 4 + 1] * h] : [NaN, NaN]);
  const barJ = EXERCISES[exercise].bar === 'shoulders' ? [11, 12] : [15, 16];
  const bar = (g: Float32Array): [number, number] => [(g[barJ[0] * 4] + g[barJ[1] * 4]) / 2, (g[barJ[0] * 4 + 1] + g[barJ[1] * 4 + 1]) / 2];
  const recent = frames.slice(-60).filter((x) => x.img);
  // Rough live rep count from the bar's height (the report uses the full analysis).
  const ys = frames.filter((x) => x.img).map((x) => bar(x.img!)[1]);
  let reps = 0;
  if (ys.length > 10) {
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const hyst = Math.max(0.03, 0.3 * (hi - lo));
    let state: 'top' | 'bottom' | null = null;
    let ext = ys[0];
    for (const y of ys) {
      if (state !== 'bottom' && y > ext + hyst) {
        state = 'bottom';
        ext = y;
      } else if (state === 'bottom' && y < ext - hyst) {
        state = 'top';
        ext = y;
        reps++;
      } else ext = state === 'bottom' ? Math.max(ext, y) : Math.min(ext, y);
    }
  }
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  return {
    knee: angle(P(S.hip), P(S.knee), P(S.ankle)),
    hip: angle(P(S.shoulder), P(S.hip), P(S.knee)),
    elbow: angle(P(S.shoulder), P(S.elbow), P(S.wrist)),
    side,
    trail: recent.map((x) => bar(x.img!)),
    reps,
    visible: joints.filter((j) => vis(j) >= 0.5).length / joints.length,
  };
}

// ── drawing ──

/** The live accent (--accent-hi), so the deload week's calmer accent reaches the canvas too. */
function accent(): string {
  if (typeof document === 'undefined') return '#e0333f';
  return getComputedStyle(document.documentElement).getPropertyValue('--accent-hi').trim() || '#e0333f';
}
// Bone white from the palette (--power): reads on any footage without a coloured glow.
const BONE = 'rgba(232,226,212,0.95)';

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number, color = '#fff') {
  ctx.font = `600 ${Math.round(12 * s)}px "Schibsted Grotesk Variable", ui-sans-serif, sans-serif`;
  const w = ctx.measureText(text).width + 10 * s;
  const hh = 18 * s;
  ctx.fillStyle = 'rgba(8,8,10,0.72)';
  roundRect(ctx, x - w / 2, y - hh / 2, w, hh, 1.5 * s);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sentence(text), x, y + 0.5);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Arc and value at a joint: a, b, c are pixel points, b is the joint. */
function jointAngle(ctx: CanvasRenderingContext2D, a: number[], b: number[], c: number[], deg: number, s: number) {
  if (![...a, ...b, ...c, deg].every(fin)) return;
  const r = 22 * s;
  const a1 = Math.atan2(a[1] - b[1], a[0] - b[0]);
  const a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.beginPath();
  ctx.moveTo(b[0], b[1]);
  ctx.arc(b[0], b[1], r, a1, a1 + d, d < 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(232,226,212,0.14)';
  ctx.fill();
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(b[0], b[1], r, a1, a1 + d, d < 0);
  ctx.stroke();
  const mid = a1 + d / 2 + Math.PI;
  label(ctx, `${Math.round(deg)}°`, b[0] + Math.cos(mid) * r * 1.9, b[1] + Math.sin(mid) * r * 1.9, s, BONE);
}

export function drawBones(ctx: CanvasRenderingContext2D, img: Float32Array, w: number, h: number, s: number) {
  const vis = (k: number) => img[k * 4 + 3];
  const pt = (k: number): [number, number] => [img[k * 4] * w, img[k * 4 + 1] * h];
  ctx.lineCap = 'round';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; // dark edge for legibility, not a glow
  ctx.shadowBlur = 3 * s;
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 3 * s;
  for (const [a, b] of BONES) {
    if (vis(a) < 0.5 || vis(b) < 0.5) continue;
    const [ax, ay] = pt(a);
    const [bx, by] = pt(b);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
  for (let k = 11; k < 33; k++) {
    if ((k >= 17 && k <= 22) || vis(k) < 0.5) continue;
    const [x, y] = pt(k);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,8,10,0.6)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
  }
}

function trail(ctx: CanvasRenderingContext2D, pts: [number, number][], s: number) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = 1; k < pts.length; k++) {
    const a = k / pts.length;
    ctx.strokeStyle = `rgba(224,51,63,${0.15 + 0.85 * a})`;
    ctx.lineWidth = (1.5 + 2.5 * a) * s;
    ctx.beginPath();
    ctx.moveTo(pts[k - 1][0], pts[k - 1][1]);
    ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.stroke();
  }
  const [x, y] = pts[pts.length - 1];
  ctx.fillStyle = accent();
  ctx.beginPath();
  ctx.arc(x, y, 6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  ctx.restore();
}

function angles(ctx: CanvasRenderingContext2D, img: Float32Array, side: Side, ex: ExerciseId, v: { knee: number; hip: number; elbow: number }, w: number, h: number, s: number) {
  const S = SIDE[side];
  const P = (j: number) => (img[j * 4 + 3] >= 0.5 ? [img[j * 4] * w, img[j * 4 + 1] * h] : [NaN, NaN]);
  if (upperBody(ex)) jointAngle(ctx, P(S.shoulder), P(S.elbow), P(S.wrist), v.elbow, s);
  if (!upperBody(ex) || ex === 'pushup') {
    jointAngle(ctx, P(S.hip), P(S.knee), P(S.ankle), v.knee, s);
    jointAngle(ctx, P(S.shoulder), P(S.hip), P(S.knee), v.hip, s);
  }
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number) {
  ctx.fillStyle = 'rgba(8,8,10,0.68)';
  roundRect(ctx, x, y, w, h, 2 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1 * s;
  ctx.stroke();
  // corner brackets, the app's "live" mark
  const t = 9 * s;
  ctx.strokeStyle = accent();
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(x, y + t);
  ctx.lineTo(x, y);
  ctx.lineTo(x + t, y);
  ctx.moveTo(x + w - t, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - t);
  ctx.stroke();
}

function text(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'left') {
  ctx.font = `${weight} ${Math.round(size)}px "Schibsted Grotesk Variable", ui-sans-serif, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(sentence(t), x, y);
}

/** Overlay for one frame of the replay (after analysis). */
export function drawReplay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: PoseFrame | null,
  i: number,
  hud: HudSeries,
  totalReps: number,
  ex: ExerciseId,
) {
  const s = Math.max(1, Math.min(w, h) / 420);
  if (frame?.img) {
    const start = hud.rep[i] ? hud.repStart[hud.rep[i] - 1] : Math.max(0, i - 45);
    const pts: [number, number][] = [];
    for (let k = Math.max(start, i - 240); k <= i; k++) if (fin(hud.barX[k]) && fin(hud.barY[k])) pts.push([hud.barX[k] * w, hud.barY[k] * h]);
    drawBones(ctx, frame.img, w, h, s);
    trail(ctx, pts, s);
    angles(ctx, frame.img, hud.side, ex, { knee: hud.knee[i], hip: hud.hip[i], elbow: hud.elbow[i] }, w, h, s);
  }
  // Rep and phase, top left
  const pw = 128 * s;
  panel(ctx, 10 * s, 10 * s, pw, 62 * s, s);
  text(ctx, 'REP', 20 * s, 28 * s, 10 * s, '#8f8d89', 500);
  text(ctx, `${hud.rep[i] || 0}`, 20 * s, 60 * s, 30 * s, '#fff', 800);
  text(ctx, `/ ${totalReps}`, 20 * s + ctx.measureText(`${hud.rep[i] || 0}`).width + 6 * s, 60 * s, 13 * s, '#8f8d89', 500);
  const ph = hud.phase[i];
  const phColor = ph === 'up' ? '#4cae7e' : ph === 'down' ? '#d8a13e' : '#8f8d89';
  text(ctx, ph === 'up' ? '▲ DRIVE' : ph === 'down' ? '▼ LOWER' : '■ HOLD', 10 * s + pw - 10 * s, 28 * s, 10 * s, phColor, 700, 'right');
  // Speed meter, top right
  const v = hud.speed[i];
  const mw = 112 * s;
  const mx = w - mw - 10 * s;
  panel(ctx, mx, 10 * s, mw, 62 * s, s);
  text(ctx, 'BAR SPEED', mx + 10 * s, 28 * s, 10 * s, '#8f8d89', 500);
  text(ctx, fin(v) ? `${Math.abs(v).toFixed(2)}` : '–', mx + 10 * s, 56 * s, 22 * s, '#fff', 800);
  text(ctx, 'm/s', mx + mw - 10 * s, 56 * s, 11 * s, '#8f8d89', 500, 'right');
  const frac = fin(v) ? Math.min(1, Math.abs(v) / hud.peak) : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(mx + 10 * s, 63 * s, mw - 20 * s, 3 * s);
  ctx.fillStyle = v > 0 ? '#4cae7e' : '#d8a13e';
  ctx.fillRect(mx + 10 * s, 63 * s, (mw - 20 * s) * frac, 3 * s);
  // Speed trace, bottom
  const gh = 46 * s;
  const gy = h - gh - 10 * s;
  panel(ctx, 10 * s, gy, w - 20 * s, gh, s);
  const span = Math.round(4 * 30);
  const from = Math.max(0, i - span);
  ctx.save();
  ctx.beginPath();
  ctx.rect(10 * s, gy, w - 20 * s, gh);
  ctx.clip();
  const zero = gy + gh / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(10 * s, zero);
  ctx.lineTo(w - 10 * s, zero);
  ctx.stroke();
  ctx.strokeStyle = BONE;
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  let started = false;
  for (let k = from; k <= i; k++) {
    if (!fin(hud.speed[k])) continue;
    const x = 10 * s + ((k - (i - span)) / span) * (w - 20 * s);
    const y = zero - (hud.speed[k] / hud.peak) * (gh / 2 - 6 * s);
    if (!started) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    started = true;
  }
  ctx.stroke();
  ctx.restore();
  text(ctx, '33 POINTS · TRACKED', 18 * s, gy + 14 * s, 9 * s, '#8f8d89', 500);
}

/** Overlay while the clip is being tracked. */
export function drawLive(ctx: CanvasRenderingContext2D, w: number, h: number, frame: PoseFrame | null, live: LiveReadout | null, ex: ExerciseId, done: number, total: number) {
  const s = Math.max(1, Math.min(w, h) / 420);
  if (frame?.img && live) {
    drawBones(ctx, frame.img, w, h, s);
    trail(ctx, live.trail.map(([x, y]) => [x * w, y * h]), s);
    angles(ctx, frame.img, live.side, ex, live, w, h, s);
  }
  // scan line
  const y = ((done % 30) / 30) * h;
  const g = ctx.createLinearGradient(0, y - 30 * s, 0, y);
  g.addColorStop(0, 'rgba(232,226,212,0)');
  g.addColorStop(1, 'rgba(232,226,212,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 30 * s, w, 30 * s);
  panel(ctx, 10 * s, 10 * s, 150 * s, 62 * s, s);
  text(ctx, frame?.img ? '● TRACKING' : '○ SEARCHING', 20 * s, 28 * s, 10 * s, frame?.img ? '#4cae7e' : '#d8a13e', 700);
  text(ctx, `${live ? live.reps : 0}`, 20 * s, 60 * s, 30 * s, '#fff', 800);
  text(ctx, 'REPS SO FAR', 56 * s, 58 * s, 9 * s, '#8f8d89', 500);
  const mw = 112 * s;
  const mx = w - mw - 10 * s;
  panel(ctx, mx, 10 * s, mw, 62 * s, s);
  text(ctx, 'BODY POINTS', mx + 10 * s, 28 * s, 10 * s, '#8f8d89', 500);
  text(ctx, live ? `${Math.round(live.visible * 100)}%` : '–', mx + 10 * s, 56 * s, 22 * s, '#fff', 800);
  text(ctx, `FRAME ${done}/${total}`, w / 2, h - 16 * s, 10 * s, 'rgba(255,255,255,0.75)', 600, 'center');
}
