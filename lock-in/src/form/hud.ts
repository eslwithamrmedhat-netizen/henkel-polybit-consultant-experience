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
import { EFFECTOR, type MovementAction, type MovementAnalysis } from './movement';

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
  ctx.font = `600 ${Math.round(12 * s)}px "Geist Variable", ui-sans-serif, sans-serif`;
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
  ctx.font = `${weight} ${Math.round(size)}px "Geist Variable", ui-sans-serif, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(sentence(t), x, y);
}

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n: number) => (n <= 20 ? NUM[n] : String(n));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export interface Callout {
  /** Seconds into the clip: the end of the rep. */
  t: number;
  rep: number;
  text: string;
}

/**
 * What the replay says as each rep finishes: “Six. Halfway.”, “Two to go.”, “Done.”
 * Counted against the program's target when there is one, else against the reps found.
 */
export function repCallouts(a: Pick<FormAnalysis, 'reps'>, target?: number): Callout[] {
  const total = target && target >= a.reps.length ? target : a.reps.length;
  const half = Math.ceil(total / 2);
  return a.reps.map((r) => {
    const n = r.index;
    const left = total - n;
    let extra = '';
    if (n === a.reps.length && left <= 0) extra = ' Done.';
    else if (left === 1) extra = ' Last one.';
    else if (left === 2 && total >= 5) extra = ' Two to go.';
    else if (n === half && total >= 6) extra = ' Halfway.';
    if (r.partial) extra = ' Short of full range.' + extra;
    return { t: r.end, rep: n, text: `${cap(word(n))}.${extra}` };
  });
}

export interface ReplayOptions {
  name: string;
  muscles?: string;
  /** Reps the program asked for. */
  target?: number;
  /** Clip time, seconds. */
  time: number;
  /** Draw the tracked skeleton, joint angles and bar path over the footage. */
  lines: boolean;
  callouts: Callout[];
}

const GO = '#5ad19a';
const DIM = 'rgba(255,255,255,0.55)';

/** Overlay for one frame of the replay (after analysis): tracking lines plus the reel-style cards. */
export function drawReplay(ctx: CanvasRenderingContext2D, w: number, h: number, frame: PoseFrame | null, i: number, hud: HudSeries, a: FormAnalysis, ex: ExerciseId, o: ReplayOptions) {
  const s = Math.max(1, Math.min(w, h) / 420);
  if (frame?.img && o.lines) {
    const start = hud.rep[i] ? hud.repStart[hud.rep[i] - 1] : Math.max(0, i - 45);
    const pts: [number, number][] = [];
    for (let k = Math.max(start, i - 240); k <= i; k++) if (fin(hud.barX[k]) && fin(hud.barY[k])) pts.push([hud.barX[k] * w, hud.barY[k] * h]);
    drawBones(ctx, frame.img, w, h, s);
    trail(ctx, pts, s);
    angles(ctx, frame.img, hud.side, ex, { knee: hud.knee[i], hip: hud.hip[i], elbow: hud.elbow[i] }, w, h, s);
  }
  const m = 10 * s;
  const reps = a.reps;
  const done = reps.filter((r) => r.end <= o.time + 1e-3).length;
  const total = o.target && o.target >= reps.length ? o.target : reps.length;
  const current = reps.find((r) => o.time >= r.start && o.time <= r.end) ?? reps[done - 1];

  // ── Movement, top
  const th = 46 * s;
  card(ctx, m, m, w - 2 * m, th, s);
  text(ctx, 'MOVEMENT', m + 12 * s, m + 17 * s, 9 * s, DIM, 500);
  text(ctx, o.name, m + 12 * s, m + 37 * s, 18 * s, '#fff', 700);
  if (o.muscles) text(ctx, o.muscles, w - m - 12 * s, m + 31 * s, 11 * s, GO, 600, 'right');

  // ── Reps, left
  const top = m + th + 8 * s;
  const lw = Math.min(150 * s, (w - 3 * m) * 0.44);
  const ch = 98 * s;
  card(ctx, m, top, lw, ch, s);
  text(ctx, 'REPS', m + 12 * s, top + 17 * s, 9 * s, DIM, 500);
  ctx.font = `800 ${Math.round(44 * s)}px "Geist Variable", ui-sans-serif, sans-serif`;
  const big = `${done}`;
  const bw = ctx.measureText(big).width;
  text(ctx, big, m + 12 * s, top + 64 * s, 44 * s, '#fff', 800);
  text(ctx, `/ ${total}`, m + 18 * s + bw, top + 64 * s, 15 * s, DIM, 500);
  const dots = Math.min(total, 15);
  const gap = 3 * s;
  const dw = (lw - 24 * s - gap * (dots - 1)) / Math.max(1, dots);
  for (let k = 0; k < dots; k++) {
    const filled = k < Math.round((done / Math.max(1, total)) * dots);
    ctx.fillStyle = filled ? GO : 'rgba(255,255,255,0.22)';
    roundRect(ctx, m + 12 * s + k * (dw + gap), top + 73 * s, dw, 5 * s, 1.5 * s);
    ctx.fill();
  }
  const left = total - done;
  text(ctx, left > 0 ? `${left} left` : 'Set done', m + 12 * s, top + 92 * s, 10.5 * s, '#fff', 600);

  // ── Tempo + travel, right
  const rx = m + lw + m;
  const rw = w - rx - m;
  card(ctx, rx, top, rw, ch, s);
  text(ctx, 'TEMPO · BAR TRAVEL', rx + 12 * s, top + 17 * s, 9 * s, DIM, 500);
  const gx = rx + 12 * s;
  const gw = rw - 24 * s;
  const gy = top + 24 * s;
  const gh = 34 * s;
  const firstRep = Math.max(0, (hud.rep[i] || 1) - 3);
  const from = reps.length ? hud.repStart[firstRep] ?? 0 : Math.max(0, i - 90);
  const span = Math.max(30, i - from);
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = from; k <= i; k++) if (fin(hud.barY[k])) (lo = Math.min(lo, hud.barY[k])), (hi = Math.max(hi, hud.barY[k]));
  if (hi - lo > 1e-3) {
    const X = (k: number) => gx + ((k - from) / span) * gw;
    const Y = (v: number) => gy + ((v - lo) / (hi - lo)) * gh; // image y down = bar low = graph low
    ctx.strokeStyle = 'rgba(126,170,255,0.95)';
    ctx.lineWidth = 2 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (let k = from; k <= i; k++) {
      if (!fin(hud.barY[k])) continue;
      if (!started) ctx.moveTo(X(k), Y(hud.barY[k]));
      else ctx.lineTo(X(k), Y(hud.barY[k]));
      started = true;
    }
    ctx.stroke();
    for (const r of reps) {
      const k = Math.round(r.bottom * a.fps);
      if (k < from || k > i || !fin(hud.barY[k])) continue;
      ctx.fillStyle = GO;
      ctx.beginPath();
      ctx.arc(X(k), Y(hud.barY[k]), 3.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (current) {
    const maxRom = Math.max(...reps.map((r) => r.romM), 1e-3);
    const parts = [current.eccentricSec != null ? `down ${current.eccentricSec.toFixed(1)}s` : null, `up ${current.concentricSec.toFixed(1)}s`].filter(Boolean).join('  ');
    text(ctx, parts, gx, top + 76 * s, 11.5 * s, '#fff', 600);
    text(ctx, `range ${Math.round((current.romM / maxRom) * 100)}% · ${current.mcv.toFixed(2)} m/s`, gx, top + 91 * s, 9.5 * s, DIM, 500);
  } else text(ctx, 'Waiting for the first rep', gx, top + 80 * s, 10.5 * s, DIM, 500);

  // ── Status, bottom
  const sh = 50 * s;
  const sy = h - sh - m;
  card(ctx, m, sy, w - 2 * m, sh, s);
  const perRep = reps.length ? reps.reduce((t, r) => t + (r.end - r.start), 0) / reps.length : 0;
  const ph = hud.phase[i];
  const status = left <= 0 && done ? 'Set done' : ph === 'up' ? 'Driving up' : ph === 'down' ? 'Lowering' : done ? 'Counting' : 'Ready';
  const bars = 3;
  for (let k = 0; k < bars; k++) {
    ctx.fillStyle = k < (ph === 'hold' ? 1 : 3) ? 'rgba(126,170,255,0.95)' : 'rgba(255,255,255,0.25)';
    roundRect(ctx, m + 14 * s + k * 6 * s, sy + 18 * s, 3.5 * s, 14 * s, 1.5 * s);
    ctx.fill();
  }
  text(ctx, status, m + 40 * s, sy + 23 * s, 15 * s, '#fff', 700);
  const sub = reps.length ? `rep ${Math.max(1, Math.min(done + (left > 0 ? 1 : 0), total))} of ${total}${perRep ? ` · ${perRep.toFixed(1)} s per rep` : ''}` : 'No reps found in this clip';
  text(ctx, sub, m + 40 * s, sy + 40 * s, 10.5 * s, DIM, 500);

  // ── Spoken count, just above the status
  bubble(ctx, w, sy, s, o.callouts, o.time);
}

/** The white spoken-count bubble, for 1.4 s after each callout. */
function bubble(ctx: CanvasRenderingContext2D, w: number, sy: number, s: number, callouts: Callout[], time: number) {
  const say = [...callouts].reverse().find((c) => time >= c.t && time < c.t + 1.4);
  if (say) {
    ctx.font = `600 ${Math.round(13 * s)}px "Geist Variable", ui-sans-serif, sans-serif`;
    const tw = ctx.measureText(say.text).width + 46 * s;
    const bx = (w - tw) / 2;
    const by = sy - 40 * s;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    roundRect(ctx, bx, by, tw, 30 * s, 15 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,110,200,0.9)';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(bx + 14 * s + k * 4.5 * s, by + 15 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#111';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(say.text, bx + 36 * s, by + 15.5 * s);
  }
}

/** Dark glass card, like a watch face: readable on any footage. */
function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number) {
  ctx.fillStyle = 'rgba(14,16,20,0.78)';
  roundRect(ctx, x, y, w, h, 10 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1 * s;
  ctx.stroke();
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

/** Overlay while a technique clip from any sport is being tracked: the skeleton, no rep counter. */
export function drawLiveMovement(ctx: CanvasRenderingContext2D, w: number, h: number, frame: PoseFrame | null, done: number, total: number) {
  const s = Math.max(1, Math.min(w, h) / 420);
  if (frame?.img) drawBones(ctx, frame.img, w, h, s);
  const y = ((done % 30) / 30) * h;
  const g = ctx.createLinearGradient(0, y - 30 * s, 0, y);
  g.addColorStop(0, 'rgba(232,226,212,0)');
  g.addColorStop(1, 'rgba(232,226,212,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 30 * s, w, 30 * s);
  panel(ctx, 10 * s, 10 * s, 150 * s, 40 * s, s);
  text(ctx, frame?.img ? '● TRACKING' : '○ SEARCHING', 20 * s, 34 * s, 10 * s, frame?.img ? '#4cae7e' : '#d8a13e', 700);
  text(ctx, `FRAME ${done}/${total}`, w / 2, h - 16 * s, 10 * s, 'rgba(255,255,255,0.75)', 600, 'center');
}

/**
 * What the replay says at each action of a technique clip: the count, and “Fastest.” on the
 * fastest one. Said at the moment of peak speed.
 */
export function movementCallouts(a: Pick<MovementAnalysis, 'actions'>): Callout[] {
  const best = a.actions.reduce((b, x) => (x.peakTorsoPerSec > (b?.peakTorsoPerSec ?? -1) ? x : b), a.actions[0]);
  return a.actions.map((x) => ({
    t: x.t,
    rep: x.index,
    text: `${cap(word(x.index))}.${a.actions.length > 2 && x === best ? ' Fastest.' : ''}${x.index === a.actions.length && a.actions.length > 1 ? ' Done.' : ''}`,
  }));
}

export interface MovementReplayOptions {
  name: string;
  time: number;
  lines: boolean;
  callouts: Callout[];
}

const speedOf = (x: MovementAction) => x.peakMs ?? x.peakTorsoPerSec;
const speedText = (x: MovementAction) => (x.peakMs != null ? `${x.peakMs.toFixed(1)} m/s` : `${x.peakTorsoPerSec.toFixed(1)} torso/s`);

/** Overlay for one frame of a technique replay: skeleton, the acting hand or foot's path, and the cards. */
export function drawMovementReplay(ctx: CanvasRenderingContext2D, w: number, h: number, track: PoseTrack, i: number, a: MovementAnalysis, o: MovementReplayOptions) {
  const s = Math.max(1, Math.min(w, h) / 420);
  const frame = track.frames[i];
  const acts = a.actions;
  const done = acts.filter((x) => x.t <= o.time + 1e-3).length;
  const live = acts.find((x) => o.time >= x.start - 0.05 && o.time <= x.end + 0.15);
  const shown = live ?? acts[done - 1];
  if (frame?.img && o.lines) {
    drawBones(ctx, frame.img, w, h, s);
    if (live) {
      const lm = EFFECTOR[live.limb];
      const pts: [number, number][] = [];
      const k0 = Math.max(0, Math.floor(live.start * track.fps));
      for (let k = k0; k <= i; k++) {
        const im = track.frames[k]?.img;
        if (im && im[lm * 4 + 3] >= 0.5) pts.push([im[lm * 4] * w, im[lm * 4 + 1] * h]);
      }
      trail(ctx, pts, s);
    }
  }
  const m = 10 * s;

  // ── Movement, top
  const th = 46 * s;
  card(ctx, m, m, w - 2 * m, th, s);
  text(ctx, 'MOVEMENT', m + 12 * s, m + 17 * s, 9 * s, DIM, 500);
  text(ctx, o.name, m + 12 * s, m + 37 * s, 18 * s, '#fff', 700);
  if (shown) text(ctx, shown.limb, w - m - 12 * s, m + 31 * s, 11 * s, GO, 600, 'right');

  // ── Actions, left
  const top = m + th + 8 * s;
  const lw = Math.min(150 * s, (w - 3 * m) * 0.44);
  const ch = 98 * s;
  card(ctx, m, top, lw, ch, s);
  text(ctx, 'ACTIONS', m + 12 * s, top + 17 * s, 9 * s, DIM, 500);
  ctx.font = `800 ${Math.round(44 * s)}px "Geist Variable", ui-sans-serif, sans-serif`;
  const big = `${done}`;
  const bw = ctx.measureText(big).width;
  text(ctx, big, m + 12 * s, top + 64 * s, 44 * s, '#fff', 800);
  text(ctx, `/ ${acts.length}`, m + 18 * s + bw, top + 64 * s, 15 * s, DIM, 500);
  const dots = Math.min(acts.length, 15);
  const gap = 3 * s;
  const dw = (lw - 24 * s - gap * (dots - 1)) / Math.max(1, dots);
  for (let k = 0; k < dots; k++) {
    ctx.fillStyle = k < Math.round((done / Math.max(1, acts.length)) * dots) ? GO : 'rgba(255,255,255,0.22)';
    roundRect(ctx, m + 12 * s + k * (dw + gap), top + 73 * s, dw, 5 * s, 1.5 * s);
    ctx.fill();
  }
  const r = a.rhythm.gapSec;
  text(ctx, r != null ? `every ${r.toFixed(1)} s` : acts.length ? 'measured' : 'none found', m + 12 * s, top + 92 * s, 10.5 * s, '#fff', 600);

  // ── Speed per action, right
  const rx = m + lw + m;
  const rw = w - rx - m;
  card(ctx, rx, top, rw, ch, s);
  text(ctx, 'SPEED · EVERY ACTION', rx + 12 * s, top + 17 * s, 9 * s, DIM, 500);
  const gx = rx + 12 * s;
  const gw = rw - 24 * s;
  const gy = top + 24 * s;
  const gh = 34 * s;
  const max = Math.max(...acts.map(speedOf), 1e-3);
  const n = Math.max(acts.length, 1);
  const slot = gw / n;
  const barW = Math.max(2 * s, Math.min(12 * s, slot * 0.6));
  acts.forEach((x, k) => {
    const bh = Math.max(2 * s, (speedOf(x) / max) * gh);
    const reached = x.t <= o.time + 1e-3;
    ctx.fillStyle = x === shown ? GO : reached ? 'rgba(126,170,255,0.95)' : 'rgba(255,255,255,0.18)';
    roundRect(ctx, gx + k * slot + (slot - barW) / 2, gy + gh - bh, barW, bh, 1.5 * s);
    ctx.fill();
  });
  if (shown) {
    const best = acts.reduce((b, x) => (speedOf(x) > speedOf(b) ? x : b), acts[0]);
    text(ctx, `#${shown.index}  ${speedText(shown)}`, gx, top + 76 * s, 11.5 * s, '#fff', 600);
    const pos = [shown.knee != null ? `knee ${Math.round(shown.knee)}°` : null, shown.footHeight != null ? `foot ${shown.footHeight >= 0 ? 'above' : 'below'} hip` : null, shown.reach != null ? `reach ${Math.round(shown.reach)}%` : null]
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ');
    text(ctx, pos || `best ${speedText(best)}`, gx, top + 91 * s, 9.5 * s, DIM, 500);
  } else text(ctx, acts.length ? 'Waiting for the first action' : 'No fast action found', gx, top + 80 * s, 10.5 * s, DIM, 500);

  // ── Status, bottom
  const sh = 50 * s;
  const sy = h - sh - m;
  card(ctx, m, sy, w - 2 * m, sh, s);
  const finished = acts.length > 0 && done === acts.length && !live;
  const status = finished ? 'All measured' : live ? (live.limb.endsWith('foot') ? 'Kicking' : 'Striking') : done ? 'Reset' : 'Ready';
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = k < (live ? 3 : 1) ? 'rgba(126,170,255,0.95)' : 'rgba(255,255,255,0.25)';
    roundRect(ctx, m + 14 * s + k * 6 * s, sy + 18 * s, 3.5 * s, 14 * s, 1.5 * s);
    ctx.fill();
  }
  text(ctx, status, m + 40 * s, sy + 23 * s, 15 * s, '#fff', 700);
  const sub = acts.length
    ? `action ${Math.max(1, Math.min(done + (live && live.t > o.time ? 1 : 0), acts.length))} of ${acts.length}${a.headOverBasePct != null ? ` · head over base ${a.headOverBasePct}%` : ''}`
    : 'Film the movement at full speed, whole body in frame';
  text(ctx, sub, m + 40 * s, sy + 40 * s, 10.5 * s, DIM, 500);

  bubble(ctx, w, sy, s, o.callouts, o.time);
}
