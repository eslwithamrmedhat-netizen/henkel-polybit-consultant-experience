/**
 * Technique check for any sport: a kick, a punch combination, a golf swing, a tennis serve,
 * a shot on goal, sprint strides. There are no reps or bar here, so nothing is graded: the
 * clip is measured (actions found, which limb, how fast, the body position at the moment of
 * peak speed, rhythm and balance) and those numbers, with stills, go to the AI coach.
 *
 * Every number is from the same 33-point pose track the lift check uses.
 */
import { metresPerPixel, prepare } from './analyze';
import { LM, SIDE, type Side } from './landmarks';
import { angle, fillGaps, lowpass, mean, median, percentile } from './signal';
import type { PoseTrack, View } from './types';

export type Limb = 'left hand' | 'right hand' | 'left foot' | 'right foot';
export const LIMBS: Limb[] = ['left hand', 'right hand', 'left foot', 'right foot'];
export const EFFECTOR: Record<Limb, number> = { 'left hand': LM.leftWrist, 'right hand': LM.rightWrist, 'left foot': LM.leftFoot, 'right foot': LM.rightFoot };
const sideOf = (l: Limb): Side => (l.startsWith('left') ? 'left' : 'right');

export interface MovementAction {
  index: number;
  /** Seconds: start, moment of peak speed, end. */
  start: number;
  t: number;
  end: number;
  limb: Limb;
  /** Peak speed of the hand or foot relative to the hips, m/s (null when there's no scale). */
  peakMs: number | null;
  /** Same, in torso lengths per second: always available, good for comparing within a clip. */
  peakTorsoPerSec: number;
  /** Joint angles on the acting side at peak speed, degrees (null when unseen). */
  knee: number | null;
  hip: number | null;
  elbow: number | null;
  /** Trunk lean from vertical at peak speed, degrees (+ = leaning back from the direction of the action). */
  trunkLean: number | null;
  /** Foot actions: foot height relative to the hip, torso lengths (+ = above the hip). */
  footHeight: number | null;
  /** Hand actions: wrist distance from the shoulder as a share of arm length (100 = straight arm). */
  reach: number | null;
}

export interface MovementAnalysis {
  kind: 'movement';
  durationSec: number;
  fps: number;
  frames: number;
  actions: MovementAction[];
  /** Share of actions per limb, percent. */
  limbShare: Record<Limb, number>;
  rhythm: {
    /** Median time between actions, seconds. */
    gapSec: number | null;
    /** How even the gaps are: 100 = metronome. */
    evennessPct: number | null;
  };
  speed: {
    bestMs: number | null;
    meanMs: number | null;
    /** First third of the actions vs the last third, % lower at the end (fatigue). */
    dropPct: number | null;
  };
  /** Share of tracked frames with the head between the feet (side to side): a simple balance read. */
  headOverBasePct: number | null;
  confidence: {
    level: 'high' | 'medium' | 'low';
    tracked: number;
    jointVisibility: number;
    view: View;
    scaleFrom: 'height' | 'model' | 'none';
    notes: string[];
  };
  keyMoments: { t: number; label: string }[];
}

const fin = (...v: number[]) => v.every((k) => Number.isFinite(k));
const r1 = (v: number) => Math.round(v * 10) / 10;
const nz = (v: number) => (Number.isFinite(v) ? v : null);

/** Finds and measures the actions in a clip. `heightCm` turns speeds into m/s more accurately. */
export function analyzeMovement(track: PoseTrack, opts: { heightCm?: number } = {}): MovementAnalysis {
  const n = track.frames.length;
  const fs = track.fps;
  const base = prepare(track); // 6 Hz: for scale, view and posture
  // Strikes and swings peak inside ~0.1 s, so speeds use a higher cutoff than the lift check.
  const cutoff = Math.min(12, fs * 0.4);
  const maxGap = Math.max(1, Math.round(0.15 * fs));
  const fx: number[][] = [];
  const fy: number[][] = [];
  for (let j = 0; j < 33; j++) {
    const rx: number[] = [];
    const ry: number[] = [];
    for (const f of track.frames) {
      const seen = !!f.img && f.img[j * 4 + 3] >= 0.5;
      rx.push(seen ? f.img![j * 4] * track.width : NaN);
      ry.push(seen ? f.img![j * 4 + 1] * track.height : NaN);
    }
    fx.push(lowpass(fillGaps(rx, maxGap), fs, cutoff));
    fy.push(lowpass(fillGaps(ry, maxGap), fs, cutoff));
  }
  const L = SIDE.left;
  const R = SIDE.right;
  const midOf = (a: number, b: number, i: number, arr: number[][]) => {
    const u = arr[a][i];
    const v = arr[b][i];
    return fin(u, v) ? (u + v) / 2 : fin(u) ? u : v;
  };
  const hipX = (i: number) => midOf(L.hip, R.hip, i, fx);
  const hipY = (i: number) => midOf(L.hip, R.hip, i, fy);
  const shX = (i: number) => midOf(L.shoulder, R.shoulder, i, fx);
  const shY = (i: number) => midOf(L.shoulder, R.shoulder, i, fy);

  const torsos: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(shX(i) - hipX(i), shY(i) - hipY(i));
    if (fin(d) && d > 0) torsos.push(d);
  }
  const torso = torsos.length ? median(torsos) : NaN;
  const { mpp, from } = metresPerPixel(base, opts.heightCm);
  const scaleOk = fin(mpp) && mpp > 0;

  // Hand and foot speed relative to the hips (so moving across the floor doesn't count), torso lengths / s.
  const speed: Record<Limb, number[]> = { 'left hand': [], 'right hand': [], 'left foot': [], 'right foot': [] };
  for (const l of LIMBS) {
    const j = EFFECTOR[l];
    const s = speed[l];
    for (let i = 0; i < n; i++) {
      if (i === 0 || !fin(torso)) {
        s.push(NaN);
        continue;
      }
      const dx = fx[j][i] - hipX(i) - (fx[j][i - 1] - hipX(i - 1));
      const dy = fy[j][i] - hipY(i) - (fy[j][i - 1] - hipY(i - 1));
      s.push((Math.hypot(dx, dy) * fs) / torso);
    }
  }
  // An action is one excursion: the hand or foot leaves where it usually rests (relative to the
  // hips) and comes back, fast. Out and back is one kick, not two.
  const disp: Record<Limb, number[]> = { 'left hand': [], 'right hand': [], 'left foot': [], 'right foot': [] };
  for (const l of LIMBS) {
    const j = EFFECTOR[l];
    const rx: number[] = [];
    const ry: number[] = [];
    for (let i = 0; i < n; i++) {
      rx.push((fx[j][i] - hipX(i)) / torso);
      ry.push((fy[j][i] - hipY(i)) / torso);
    }
    const ok = rx.map((v, i) => fin(v, ry[i]));
    const restX = median(rx.filter((_, i) => ok[i]));
    const restY = median(ry.filter((_, i) => ok[i]));
    for (let i = 0; i < n; i++) disp[l].push(ok[i] ? Math.hypot(rx[i] - restX, ry[i] - restY) : NaN);
  }
  const allDisp = LIMBS.flatMap((l) => disp[l].filter((v) => fin(v)));
  const dThr = Math.max(0.45, 0.4 * (percentile(allDisp, 0.99) || 0));
  const minSpeed = 4; // torso lengths / s (~2 m/s): slower moves are positioning, not actions
  const joinGap = Math.round(0.12 * fs);

  type Seg = { limb: Limb; a: number; b: number; peak: number; at: number };
  const segs: Seg[] = [];
  for (const l of LIMBS) {
    const d = disp[l];
    let i = 0;
    const mine: Seg[] = [];
    while (i < n) {
      if (!(d[i] > dThr)) {
        i++;
        continue;
      }
      let a = i;
      while (a > 0 && d[a - 1] > dThr * 0.5) a--;
      let b = i;
      while (b < n - 1 && d[b + 1] > dThr * 0.5) b++;
      const prev = mine[mine.length - 1];
      if (prev && a - prev.b <= joinGap) prev.b = b;
      else mine.push({ limb: l, a, b, peak: 0, at: a });
      i = b + 1;
    }
    for (const sg of mine) {
      for (let k = Math.max(1, sg.a - 2); k <= Math.min(n - 1, sg.b + 2); k++) if ((speed[l][k] || 0) > sg.peak) (sg.peak = speed[l][k]), (sg.at = k);
      if (sg.peak >= minSpeed) segs.push(sg);
    }
  }
  // Two limbs moving together (arms swinging during a kick): keep the faster one.
  segs.sort((x, y) => y.peak - x.peak);
  const kept: Seg[] = [];
  for (const sg of segs) {
    const clash = kept.some((k) => Math.min(k.b, sg.b) - Math.max(k.a, sg.a) > 0.5 * Math.min(k.b - k.a, sg.b - sg.a));
    if (!clash) kept.push(sg);
  }
  kept.sort((x, y) => x.at - y.at);

  const P = (j: number, i: number) => [fx[j][i], fy[j][i]];
  const actions: MovementAction[] = kept.map((sg, k) => {
    const { limb, at: i } = sg;
    const s = speed[limb];
    const a = sg.a;
    const b = sg.b;
    const S = SIDE[sideOf(limb)];
    const isFoot = limb.endsWith('foot');
    const lean = (() => {
      const dx = shX(i) - hipX(i);
      const dy = hipY(i) - shY(i);
      if (!fin(dx, dy) || dy <= 0) return NaN;
      const deg = (Math.atan2(Math.abs(dx), dy) * 180) / Math.PI;
      // Leaning away from the acting limb is the usual counterbalance for a kick.
      const away = Math.sign(dx) !== Math.sign(fx[EFFECTOR[limb]][i] - hipX(i));
      return away ? deg : -deg;
    })();
    const footH = isFoot && fin(torso) ? (hipY(i) - fy[S.foot][i]) / torso : NaN;
    const arm = Math.hypot(...[0, 1].map((d) => P(S.shoulder, i)[d] - P(S.elbow, i)[d])) + Math.hypot(...[0, 1].map((d) => P(S.elbow, i)[d] - P(S.wrist, i)[d]));
    const reachNow = Math.hypot(...[0, 1].map((d) => P(S.shoulder, i)[d] - P(S.wrist, i)[d]));
    return {
      index: k + 1,
      start: base.t[a] ?? a / fs,
      t: base.t[i] ?? i / fs,
      end: base.t[b] ?? b / fs,
      limb,
      peakMs: scaleOk && fin(torso) ? r1(s[i] * torso * mpp) : null,
      peakTorsoPerSec: r1(s[i]),
      knee: nz(Math.round(angle(P(S.hip, i), P(S.knee, i), P(S.ankle, i)))),
      hip: nz(Math.round(angle(P(S.shoulder, i), P(S.hip, i), P(S.knee, i)))),
      elbow: nz(Math.round(angle(P(S.shoulder, i), P(S.elbow, i), P(S.wrist, i)))),
      trunkLean: nz(Math.round(lean)),
      footHeight: isFoot ? nz(Math.round(footH * 100) / 100) : null,
      reach: !isFoot && fin(arm, reachNow) && arm > 0 ? Math.min(100, Math.round((reachNow / arm) * 100)) : null,
    };
  });

  const limbShare = Object.fromEntries(LIMBS.map((l) => [l, actions.length ? Math.round((actions.filter((a) => a.limb === l).length / actions.length) * 100) : 0])) as Record<Limb, number>;
  const gaps = actions.slice(1).map((a, k) => a.t - actions[k].t);
  const gap = gaps.length ? median(gaps) : NaN;
  const cv = gaps.length >= 2 ? Math.sqrt(mean(gaps.map((g) => (g - mean(gaps)) ** 2))) / mean(gaps) : NaN;
  const ms = actions.map((a) => a.peakMs).filter((v): v is number => v != null);
  const third = Math.max(1, Math.floor(actions.length / 3));
  const firstT = actions.slice(0, third).map((a) => a.peakTorsoPerSec);
  const lastT = actions.slice(-third).map((a) => a.peakTorsoPerSec);
  const drop = actions.length >= 6 ? ((mean(firstT) - mean(lastT)) / mean(firstT)) * 100 : NaN;

  let over = 0;
  let seen = 0;
  for (let i = 0; i < n; i++) {
    const hx = fx[LM.nose][i];
    const a = fx[LM.leftAnkle][i];
    const b = fx[LM.rightAnkle][i];
    if (!fin(hx, a, b)) continue;
    seen++;
    const pad = 0.15 * (fin(torso) ? torso : 0);
    if (hx >= Math.min(a, b) - pad && hx <= Math.max(a, b) + pad) over++;
  }

  // View and visibility
  const key = [L.shoulder, R.shoulder, L.hip, R.hip, L.wrist, R.wrist, L.ankle, R.ankle, LM.leftFoot, LM.rightFoot];
  const jointVisibility = mean(key.map((j) => base.vis[j]));
  const view = viewOf(fx, fy, n);
  const notes: string[] = [];
  if (base.tracked < 0.8) notes.push(`A person was found in ${Math.round(base.tracked * 100)}% of frames.`);
  if (jointVisibility < 0.7) notes.push('Hands or feet were out of frame or hidden for part of the clip.');
  if (fs < 50) notes.push(`Filmed at ${Math.round(fs)} frames a second: the fastest moment of a strike can fall between frames, so peak speeds read a little low.`);
  if (!actions.length) notes.push('No fast hand or foot action was found. Film the movement at full speed, whole body in frame.');
  if (!scaleOk) notes.push('Speeds are shown relative to your torso: no reliable metre scale in this clip.');
  const level = base.tracked >= 0.9 && jointVisibility >= 0.75 && actions.length ? 'high' : base.tracked >= 0.7 && jointVisibility >= 0.55 ? 'medium' : 'low';

  const byTop = [...actions].sort((a, b) => b.peakTorsoPerSec - a.peakTorsoPerSec);
  const picks = new Map<number, string>();
  if (byTop[0]) picks.set(byTop[0].index, 'Fastest');
  if (actions[0] && !picks.has(actions[0].index)) picks.set(actions[0].index, 'First');
  const lastA = actions[actions.length - 1];
  if (lastA && !picks.has(lastA.index)) picks.set(lastA.index, 'Last');
  if (byTop[byTop.length - 1] && !picks.has(byTop[byTop.length - 1].index)) picks.set(byTop[byTop.length - 1].index, 'Slowest');
  const keyMoments = actions
    .filter((a) => picks.has(a.index))
    .slice(0, 4)
    .map((a) => ({ t: a.t, label: `${picks.get(a.index)} · #${a.index} ${a.limb}` }));
  if (!keyMoments.length && n) keyMoments.push({ t: base.t[Math.floor(n / 2)] ?? 0, label: 'Middle of the clip' });

  return {
    kind: 'movement',
    durationSec: n / fs,
    fps: fs,
    frames: n,
    actions,
    limbShare,
    rhythm: { gapSec: fin(gap) ? Math.round(gap * 100) / 100 : null, evennessPct: fin(cv) ? Math.max(0, Math.round((1 - cv) * 100)) : null },
    speed: { bestMs: ms.length ? Math.max(...ms) : null, meanMs: ms.length ? r1(mean(ms)) : null, dropPct: fin(drop) ? Math.round(drop) : null },
    headOverBasePct: seen ? Math.round((over / seen) * 100) : null,
    confidence: { level, tracked: Math.round(base.tracked * 100) / 100, jointVisibility: Math.round(jointVisibility * 100) / 100, view, scaleFrom: scaleOk ? from : 'none', notes },
    keyMoments,
  };
}

function viewOf(fx: number[][], fy: number[][], n: number): View {
  const r: number[] = [];
  for (let i = 0; i < n; i++) {
    const sw = Math.hypot(fx[11][i] - fx[12][i], fy[11][i] - fy[12][i]);
    const tor = Math.hypot((fx[11][i] + fx[12][i]) / 2 - (fx[23][i] + fx[24][i]) / 2, (fy[11][i] + fy[12][i]) / 2 - (fy[23][i] + fy[24][i]) / 2);
    if (fin(sw, tor) && tor > 0) r.push(sw / tor);
  }
  if (r.length < n * 0.2) return 'side';
  const m = median(r);
  return m < 0.25 ? 'side' : m > 0.45 ? 'front' : 'oblique';
}

/** Per-frame values for the replay cards: fastest limb speed and the action shown. */
export function movementSeries(track: PoseTrack, a: MovementAnalysis) {
  const n = track.frames.length;
  const action: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = track.frames[i].t;
    action.push(a.actions.filter((x) => x.start <= t + 1e-3).length);
  }
  return { action };
}

/** How to film a technique clip, for any sport. */
export const MOVEMENT_TIPS = [
  'Prop the phone up so it doesn’t move, far enough back that your whole body stays in frame, hands and feet included, for every action.',
  'Film side-on for kicks, swings and serves; from the front for footwork and guard.',
  'Record at normal speed. If your phone can film at 60 frames a second, use it: fast strikes are measured better.',
  'Do the movement at full speed, 3 to 10 times, with a short pause between them. Under 60 seconds in all.',
  'Good light, plain background, and nobody walking between you and the camera.',
];
