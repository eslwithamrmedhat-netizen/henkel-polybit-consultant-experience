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
import type { CheckStatus, ExerciseId, FormAnalysis, PoseFrame, PoseTrack } from './types';
import { EFFECTOR, type MovementAction, type MovementAnalysis } from './movement';
import { marksAt, repDots, repTimes, STATUS_WORD, type Mark } from './marks';
import type { LiveRow } from './checks';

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
  const times = reps.map((r) => repTimes(r, exercise));
  const repStart = reps.map((r, k) => Math.max(0, Math.floor((startsDown ? r.start : times[k].upStart) * track.fps)));
  for (let i = 0; i < n; i++) {
    const t = p.t[i];
    let k = 0;
    reps.forEach((r, j) => {
      if (t >= (startsDown ? r.start : times[j].upStart) - 0.05) k = r.index;
    });
    rep.push(k);
    const up = times.some((x) => t >= x.upStart && t <= x.top);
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
  /** Check readings with their times (marksOf), shown on the body as they happen. */
  marks?: Mark[];
  /** Landmarks at another time, for drawing the earlier position a change is measured from. */
  frameAt?: (t: number) => Float32Array | null;
  /**
   * The numbers live in a panel beside the clip: draw no cards, only the body, the bar path,
   * the readings and a numbered badge on each live row's joint.
   */
  panel?: { rows: LiveRow[] };
}

const GO = '#5ad19a';
const DIM = 'rgba(255,255,255,0.55)';

/** Overlay for one frame of the replay (after analysis): tracking lines plus the reel-style cards. */
export function drawReplay(ctx: CanvasRenderingContext2D, w: number, h: number, frame: PoseFrame | null, i: number, hud: HudSeries, a: FormAnalysis, ex: ExerciseId, o: ReplayOptions) {
  const s = Math.max(1, Math.min(w, h) / 420);
  let live: Mark[] = [];
  if (frame?.img && o.lines) {
    const start = hud.rep[i] ? hud.repStart[hud.rep[i] - 1] : Math.max(0, i - 45);
    const pts: [number, number][] = [];
    for (let k = Math.max(start, i - 240); k <= i; k++) if (fin(hud.barX[k]) && fin(hud.barY[k])) pts.push([hud.barX[k] * w, hud.barY[k] * h]);
    drawBones(ctx, frame.img, w, h, s);
    trail(ctx, pts, s);
    // While a reading is up, it replaces the live angles: two numbers at one joint would disagree.
    live = o.marks ? marksAt(o.marks, o.time) : [];
    if (o.panel) {
      // the panel carries the words; the picture keeps the geometry and the numbers' places
      if (live.length) drawMarks(ctx, frame.img, live, ex, hud.side, w, h, s, o.frameAt, false);
      drawBadges(ctx, frame.img, o.panel.rows, live, w, h, s);
    } else if (live.length) drawMarks(ctx, frame.img, live, ex, hud.side, w, h, s, o.frameAt);
    else angles(ctx, frame.img, hud.side, ex, { knee: hud.knee[i], hip: hud.hip[i], elbow: hud.elbow[i] }, w, h, s);
  }
  if (o.panel) {
    bubble(ctx, w, h - 10 * s, s, o.callouts, o.time);
    return;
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
  // A reading on screen names its rep (a press dip comes before that rep's drive starts).
  const newest = live.reduce<Mark | null>((b, x) => (!b || x.at > b.at ? x : b), null);
  const shownRep = (newest ? reps[newest.rep - 1] : null) ?? current ?? null;
  const sub = reps.length
    ? `rep ${shownRep ? shownRep.index : Math.max(1, Math.min(done + (left > 0 ? 1 : 0), total))} of ${total}${shownRep ? ` · score ${shownRep.score}` : perRep ? ` · ${perRep.toFixed(1)} s per rep` : ''}`
    : 'No reps found in this clip';
  text(ctx, sub, m + 40 * s, sy + 40 * s, 10.5 * s, DIM, 500);
  // This rep's results, worst first: the same dots as the table under the replay.
  if (shownRep) {
    const dots = repDots(a.checks, shownRep.index).slice(0, 10);
    const r = 4 * s;
    let x = w - m - 14 * s - r;
    for (const st of dots.slice().reverse()) {
      statusDot(ctx, st, x, sy + sh / 2, r, s);
      x -= 2 * r + 5 * s;
    }
  }

  // ── Spoken count, just above the status
  bubble(ctx, w, sy, s, o.callouts, o.time);
}

// ── check readings on the body ──

/** Status colours for dark footage (fixed: the day theme's tokens are too dark for video). */
export const MARK_COLOR: Record<CheckStatus, string> = {
  good: '#5ad19a',
  warn: '#f2b84b',
  fault: '#ff5c62',
  variant: BONE,
  note: 'rgba(255,255,255,0.7)',
  not_visible: 'rgba(255,255,255,0.45)',
};

/** Filled dot, or a hollow ring for a variant (neither good nor bad), as in the report's table. */
function statusDot(ctx: CanvasRenderingContext2D, st: CheckStatus, x: number, y: number, r: number, s: number) {
  ctx.beginPath();
  ctx.arc(x, y, st === 'variant' ? r - 0.75 * s : r, 0, Math.PI * 2);
  if (st === 'variant') {
    ctx.strokeStyle = MARK_COLOR.variant;
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();
  } else {
    ctx.fillStyle = MARK_COLOR[st];
    ctx.fill();
  }
}

type Pt = [number, number];

function seg(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, color: string, width: number, dash: number[] = []) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.setLineDash(dash);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = width;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  ctx.restore();
}

function ring(ctx: CanvasRenderingContext2D, p: Pt, color: string, s: number) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.arc(p[0], p[1], 9 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The angle at joint b, filled and outlined in the status colour. No number: the label carries the reading. */
function arcAt(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, color: string, s: number) {
  const r = 24 * s;
  const a1 = Math.atan2(a[1] - b[1], a[0] - b[0]);
  const a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(b[0], b[1]);
  ctx.arc(b[0], b[1], r, a1, a1 + d, d < 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.arc(b[0], b[1], r, a1, a1 + d, d < 0);
  ctx.stroke();
  ctx.restore();
}

/** "Fix · Knee 150°" on a dark pill beside the point, nudged clear of the pills already placed. */
function markLabel(ctx: CanvasRenderingContext2D, m: Mark, at: Pt, w: number, h: number, s: number, placed: number[][]) {
  const word = STATUS_WORD[m.status];
  const rest = sentence(m.text);
  const fs = Math.round(12 * s);
  ctx.font = `700 ${fs}px "Geist Variable", ui-sans-serif, sans-serif`;
  const ww = word ? ctx.measureText(`${word} · `).width : 0;
  ctx.font = `500 ${fs}px "Geist Variable", ui-sans-serif, sans-serif`;
  const tw = ctx.measureText(rest).width;
  const pw = 22 * s + ww + tw;
  const ph = 22 * s;
  let x = at[0] + 16 * s;
  if (x + pw > w - 6 * s) x = at[0] - 16 * s - pw;
  x = Math.max(6 * s, Math.min(w - 6 * s - pw, x));
  let y = Math.max(6 * s, Math.min(h - 6 * s - ph, at[1] - ph / 2));
  const hit = (yy: number) => placed.some(([px, py, pw2, ph2]) => x < px + pw2 && x + pw > px && yy < py + ph2 && yy + ph > py);
  for (let k = 0; k < 8 && hit(y); k++) y = Math.min(h - 6 * s - ph, y + ph + 4 * s);
  placed.push([x, y, pw, ph]);
  ctx.fillStyle = 'rgba(10,11,14,0.82)';
  roundRect(ctx, x, y, pw, ph, 6 * s);
  ctx.fill();
  statusDot(ctx, m.status, x + 11 * s, y + ph / 2, 4 * s, s);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let tx = x + 20 * s;
  if (word) {
    ctx.font = `700 ${fs}px "Geist Variable", ui-sans-serif, sans-serif`;
    ctx.fillStyle = MARK_COLOR[m.status];
    ctx.fillText(`${word} · `, tx, y + ph / 2 + 0.5);
    tx += ww;
  }
  ctx.font = `500 ${fs}px "Geist Variable", ui-sans-serif, sans-serif`;
  ctx.fillStyle = '#fff';
  ctx.fillText(rest, tx, y + ph / 2 + 0.5);
}

/**
 * Each reading drawn where it was measured: the angle at the joint, the trunk against where it
 * started, the gap between hands and shoulders. Coloured by its result, with the value beside it.
 */
export function drawMarks(
  ctx: CanvasRenderingContext2D,
  img: Float32Array,
  marks: Mark[],
  ex: ExerciseId,
  side: Side,
  w: number,
  h: number,
  s: number,
  frameAt?: (t: number) => Float32Array | null,
  labels = true,
) {
  const S = SIDE[side];
  const Lf = SIDE.left;
  const Rt = SIDE.right;
  const P = (j: number, g: Float32Array = img): Pt | null => (g[j * 4 + 3] >= 0.5 ? [g[j * 4] * w, g[j * 4 + 1] * h] : null);
  const mid = (a: Pt | null, b: Pt | null): Pt | null => (a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a ?? b);
  const len = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const bar = (g: Float32Array) => (EXERCISES[ex]?.bar === 'wrists' ? mid(P(Lf.wrist, g), P(Rt.wrist, g)) ?? P(S.wrist, g) : mid(P(Lf.shoulder, g), P(Rt.shoulder, g)) ?? P(S.shoulder, g));
  const W = 4 * s;
  const ghost = 'rgba(255,255,255,0.6)';
  const dash = [5 * s, 5 * s];
  const placed: number[][] = [];
  const arc3 = (a: number, b: number, c: number, col: string): Pt | null => {
    const A = P(a);
    const B = P(b);
    const C = P(c);
    if (!A || !B || !C) return null;
    arcAt(ctx, A, B, C, col, s);
    return B;
  };
  for (const m of marks) {
    const col = MARK_COLOR[m.status];
    let anchor: Pt | null = null;
    switch (m.id) {
      case 'depth': {
        if (ex === 'pushup') {
          anchor = arc3(S.shoulder, S.elbow, S.wrist, col);
          break;
        }
        const hip = P(S.hip);
        const knee = P(S.knee);
        if (!hip || !knee) break;
        const l = len(hip, knee) * 0.9;
        seg(ctx, [knee[0] - l, knee[1]], [knee[0] + l, knee[1]], ghost, 1.5 * s, dash);
        seg(ctx, hip, knee, col, W);
        anchor = hip;
        break;
      }
      case 'hips_shoot':
      case 'dip_torso':
      case 'lean_back': {
        const hip = P(S.hip);
        const sh = P(S.shoulder);
        if (!hip || !sh) break;
        const l = len(hip, sh);
        const r = m.ref != null && frameAt ? frameAt(m.ref) : null;
        const rh = r ? P(S.hip, r) : null;
        const rs = r ? P(S.shoulder, r) : null;
        if (m.id === 'lean_back') seg(ctx, hip, [hip[0], hip[1] - l], ghost, 1.5 * s, dash);
        else if (rh && rs) {
          // where the trunk started, from today's hip: the angle between the two is the reading
          const k = l / Math.max(1, len(rh, rs));
          seg(ctx, hip, [hip[0] + (rs[0] - rh[0]) * k, hip[1] + (rs[1] - rh[1]) * k], ghost, 1.5 * s, dash);
        }
        seg(ctx, hip, sh, col, W);
        anchor = sh;
        break;
      }
      case 'knee_valgus': {
        const lk = P(Lf.knee);
        const rk = P(Rt.knee);
        const la = P(Lf.ankle);
        const ra = P(Rt.ankle);
        if (la && ra) seg(ctx, la, ra, ghost, 1.5 * s, dash);
        if (lk && rk) seg(ctx, lk, rk, col, W);
        anchor = mid(lk, rk);
        break;
      }
      case 'hip_shift': {
        const hm = mid(P(Lf.hip), P(Rt.hip));
        const am = mid(P(Lf.ankle), P(Rt.ankle));
        if (!hm || !am) break;
        seg(ctx, am, [am[0], hm[1]], ghost, 1.5 * s, dash);
        seg(ctx, [am[0], hm[1]], hm, col, W);
        ring(ctx, hm, col, s);
        anchor = hm;
        break;
      }
      case 'heel_lift': {
        const heel = P(S.heel);
        if (!heel) break;
        ring(ctx, heel, col, s);
        anchor = heel;
        break;
      }
      case 'bar_path': {
        const b = bar(img);
        if (!b) break;
        const r = m.ref != null && frameAt ? frameAt(m.ref) : null;
        const rb = r ? bar(r) : null;
        if (rb) {
          seg(ctx, [rb[0], b[1] - 70 * s], [rb[0], b[1] + 70 * s], ghost, 1.5 * s, dash);
          seg(ctx, [rb[0], b[1]], b, col, W);
        }
        ring(ctx, b, col, s);
        anchor = b;
        break;
      }
      case 'lockout':
        if (upperBody(ex)) anchor = arc3(S.shoulder, S.elbow, S.wrist, col);
        else {
          arc3(S.hip, S.knee, S.ankle, col);
          anchor = arc3(S.shoulder, S.hip, S.knee, col) ?? P(S.knee);
        }
        break;
      case 'soft_knees':
      case 'dip_depth':
      case 'leg_drive':
        anchor = arc3(S.hip, S.knee, S.ankle, col);
        break;
      case 'full_hang':
        anchor = arc3(S.shoulder, S.elbow, S.wrist, col);
        break;
      case 'kipping':
        anchor = arc3(S.shoulder, S.hip, S.knee, col);
        break;
      case 'uneven': {
        const lw = P(Lf.wrist);
        const rw = P(Rt.wrist);
        if (lw && rw) seg(ctx, lw, rw, col, W);
        anchor = mid(lw, rw);
        break;
      }
      case 'bar_forward': {
        const sh = P(S.shoulder);
        const wr = P(S.wrist);
        if (!sh || !wr) break;
        seg(ctx, sh, [sh[0], wr[1]], ghost, 1.5 * s, dash);
        seg(ctx, [sh[0], wr[1]], wr, col, W);
        anchor = wr;
        break;
      }
      case 'chin_over': {
        const hands = mid(P(Lf.wrist), P(Rt.wrist));
        const nose = P(0);
        if (hands) seg(ctx, [hands[0] - 60 * s, hands[1]], [hands[0] + 60 * s, hands[1]], ghost, 1.5 * s, dash);
        if (nose) ring(ctx, nose, col, s);
        anchor = nose ?? hands;
        break;
      }
      case 'body_line': {
        const sh = P(S.shoulder);
        const an = P(S.ankle);
        const hip = P(S.hip);
        if (sh && an) seg(ctx, sh, an, ghost, 1.5 * s, dash);
        if (hip) ring(ctx, hip, col, s);
        anchor = hip;
        break;
      }
      default:
        break;
    }
    if (anchor && labels) markLabel(ctx, m, anchor, w, h, s, placed);
  }
}

/** Colour of a live row's badge: its check's result while that reading is up, else neutral. */
export function badgeStatus(row: LiveRow, live: Mark[]): CheckStatus | null {
  const m = live.filter((x) => row.ids.includes(x.id)).sort((x, y) => (x.status === 'fault' ? -1 : y.status === 'fault' ? 1 : 0))[0];
  return m ? m.status : null;
}

/** Numbered badges beside the joints the panel's live rows measure, joined by a short line. */
export function drawBadges(ctx: CanvasRenderingContext2D, img: Float32Array, rows: LiveRow[], live: Mark[], w: number, h: number, s: number) {
  const P = (j: number): Pt | null => (img[j * 4 + 3] >= 0.5 ? [img[j * 4] * w, img[j * 4 + 1] * h] : null);
  const hips = [P(23), P(24)].filter((x): x is Pt => !!x);
  const cx = hips.length ? hips.reduce((t, p) => t + p[0], 0) / hips.length : w / 2;
  const r = 10 * s;
  const placed: Pt[] = [];
  rows.forEach((row, k) => {
    const pts = row.joints.map(P).filter((x): x is Pt => !!x);
    if (!pts.length) return;
    const a: Pt = [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
    const dir = a[0] >= cx ? 1 : -1;
    let b: Pt = [a[0] + dir * 34 * s, a[1] - 8 * s];
    b = [Math.max(r + 2, Math.min(w - r - 2, b[0])), Math.max(r + 2, Math.min(h - r - 2, b[1]))];
    for (let n = 0; n < 6 && placed.some((q) => Math.hypot(q[0] - b[0], q[1] - b[1]) < 2.3 * r); n++) b = [b[0], b[1] + 2.4 * r];
    placed.push(b);
    const st = badgeStatus(row, live);
    const col = st ? MARK_COLOR[st] : BONE;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(b[0], b[1], r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,8,10,0.7)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
    ctx.fillStyle = '#0b0c0f';
    ctx.font = `800 ${Math.round(11.5 * s)}px "Geist Variable", ui-sans-serif, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(k + 1), b[0], b[1] + 0.5);
    ctx.restore();
  });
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
    const at = acts.find((x) => o.time >= x.t - 0.15 && o.time <= x.t + 0.8);
    if (at) drawActionMark(ctx, frame.img, at, w, h, s, false); // the numbers are on the card above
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

/** One action's numbers at its moment of peak speed (plain measurements, not graded). */
export function actionReading(x: MovementAction): string {
  const foot = x.limb.endsWith('foot');
  const parts = foot
    ? [x.knee != null ? `knee ${Math.round(x.knee)}°` : null, x.footHeight != null ? `foot ${x.footHeight >= 0 ? 'above' : 'below'} hip` : null]
    : [x.elbow != null ? `elbow ${Math.round(x.elbow)}°` : null, x.reach != null ? `reach ${Math.round(x.reach)}%` : null];
  return [`#${x.index} ${speedText(x)}`, ...parts.filter(Boolean)].join(' · ');
}

/** The acting limb's angle at peak speed (knee for a kick, elbow for a strike) with the action's numbers. */
export function drawActionMark(ctx: CanvasRenderingContext2D, img: Float32Array, x: MovementAction, w: number, h: number, s: number, withLabel = true) {
  const S = SIDE[x.limb.startsWith('left') ? 'left' : 'right'];
  const P = (j: number): Pt | null => (img[j * 4 + 3] >= 0.5 ? [img[j * 4] * w, img[j * 4 + 1] * h] : null);
  const foot = x.limb.endsWith('foot');
  const [a, b, c] = foot ? [S.hip, S.knee, S.ankle] : [S.shoulder, S.elbow, S.wrist];
  const A = P(a);
  const B = P(b);
  const C = P(c);
  if (A && B && C) arcAt(ctx, A, B, C, MARK_COLOR.note, s);
  const end = P(EFFECTOR[x.limb]);
  if (end) ring(ctx, end, MARK_COLOR.note, s);
  const anchor = end ?? B;
  if (anchor && withLabel) markLabel(ctx, { id: 'action', title: '', rep: x.index, status: 'note', text: actionReading(x), at: x.t, exact: true }, anchor, w, h, s, []);
}
