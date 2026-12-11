/**
 * Movement lab analysis: a front-view clip → reps, stance leg, knee inward angle (frontal plane
 * projection angle), hip drop, trunk tilt, depth and jump height, left against right.
 *
 * Everything is measured in image pixels, in the plane facing the camera, from points smoothed
 * with the same zero-lag filter as the form check. Tilt measures are taken from a standing
 * baseline so a phone that isn't quite level doesn't add to them. Left and right come from the
 * pose model's labels; sign conventions use the person's own left, so a mirrored clip only
 * needs its labels swapped.
 */
import { LM } from '@/form/landmarks';
import { fillGaps, lowpass, median, percentile } from '@/form/signal';
import type { PoseFrame, PoseTrack } from '@/form/types';
import type { LabAnalysis, LabConfidence, LabRep, LabRow, LabSeries, LabTestId, Stance } from './types';

const G = 9.81;
/** Hip joint to ankle, share of standing height (Winter: thigh 0.245 + shank 0.246). */
const LEG_SHARE = 0.491;
/** Below this, a left-right difference is inside what one phone video can tell apart. */
export const NOTABLE_DEG = 5;

type Pt = { x: number[]; y: number[] };

/** BlazePose left/right pairs, for a mirrored clip. */
const PAIRS: [number, number][] = [
  [1, 4],
  [2, 5],
  [3, 6],
  [7, 8],
  [9, 10],
  [11, 12],
  [13, 14],
  [15, 16],
  [17, 18],
  [19, 20],
  [21, 22],
  [23, 24],
  [25, 26],
  [27, 28],
  [29, 30],
  [31, 32],
];

/** The same track with left and right labels swapped (for a selfie-camera clip). */
export function swapSides(track: PoseTrack): PoseTrack {
  const map = Array.from({ length: 33 }, (_, k) => k);
  for (const [a, b] of PAIRS) {
    map[a] = b;
    map[b] = a;
  }
  const swap = (arr: Float32Array | null, n: number) => {
    if (!arr) return null;
    const out = new Float32Array(arr.length);
    for (let k = 0; k < 33; k++) out.set(arr.subarray(map[k] * n, map[k] * n + n), k * n);
    return out;
  };
  return { ...track, frames: track.frames.map((f) => ({ ...f, img: swap(f.img, 4), world: swap(f.world, 3) })) };
}

const nanArr = (n: number) => new Array<number>(n).fill(NaN);
const deg = (r: number) => (r * 180) / Math.PI;
const fin = (v: number) => Number.isFinite(v);
const round1 = (v: number) => Math.round(v * 10) / 10;
const meanOf = (v: number[]) => {
  const f = v.filter(fin);
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN;
};
const orNull = (v: number) => (fin(v) ? round1(v) : null);

/** One joint as smoothed pixel series. */
function joint(frames: PoseFrame[], k: number, W: number, H: number, fps: number, cutoff: number, minVis = 0.3): Pt {
  const x = frames.map((f) => (f.img && f.img[k * 4 + 3] >= minVis ? f.img[k * 4] * W : NaN));
  const y = frames.map((f) => (f.img && f.img[k * 4 + 3] >= minVis ? f.img[k * 4 + 1] * H : NaN));
  const gap = Math.round(fps * 0.2);
  return { x: lowpass(fillGaps(x, gap), fps, cutoff), y: lowpass(fillGaps(y, gap), fps, cutoff) };
}

/**
 * Knee inward angle at frame i: 180° minus the hip–knee–ankle angle in the image, signed + when
 * the knee sits on the body's midline side of the hip–ankle line.
 */
function kneeIn(hip: Pt, knee: Pt, ankle: Pt, midX: number[], i: number): number {
  const hx = hip.x[i],
    hy = hip.y[i],
    kx = knee.x[i],
    ky = knee.y[i],
    ax = ankle.x[i],
    ay = ankle.y[i];
  if (![hx, hy, kx, ky, ax, ay, midX[i]].every(fin)) return NaN;
  const v1x = hx - kx,
    v1y = hy - ky,
    v2x = ax - kx,
    v2y = ay - ky;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (n === 0) return NaN;
  const inner = deg(Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n))));
  const mag = 180 - inner;
  if (Math.abs(ay - hy) < 1) return NaN;
  const lineX = hx + ((ax - hx) * (ky - hy)) / (ay - hy);
  const towardMid = Math.sign(midX[i] - hx) || 1;
  return (kx - lineX) * towardMid >= 0 ? mag : -mag;
}

/** Runs where `on(i)` holds, as [start, end] index pairs. */
function runs(n: number, on: (i: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let s = -1;
  for (let i = 0; i <= n; i++) {
    const v = i < n && on(i);
    if (v && s < 0) s = i;
    if (!v && s >= 0) {
      out.push([s, i - 1]);
      s = -1;
    }
  }
  return out;
}

/** Time where a series crosses `level` between samples i and i+1 (linear). */
function crossT(t: number[], v: number[], i: number, level: number): number {
  const a = v[i],
    b = v[i + 1];
  if (!fin(a) || !fin(b) || a === b) return t[i];
  return t[i] + ((level - a) / (b - a)) * (t[i + 1] - t[i]);
}

function maxIn(v: number[], a: number, b: number, keep: (i: number) => boolean = () => true): number {
  let m = NaN;
  for (let i = Math.max(0, a); i <= Math.min(v.length - 1, b); i++) if (keep(i) && fin(v[i]) && !(v[i] <= m)) m = v[i];
  return m;
}

export interface LabOptions {
  heightCm?: number;
  swapped?: boolean;
}

export function analyzeLab(test: LabTestId, source: PoseTrack, opts: LabOptions = {}): LabAnalysis {
  const swapped = !!opts.swapped;
  const track = swapped ? swapSides(source) : source;
  const { fps, width: W, height: H } = track;
  // A repeated picture carries nothing new: treat it as a gap, so take-off and landing are
  // interpolated between the clip's real frames instead of snapping to the repeats.
  const frames = track.frames.map((f) => (f.repeat ? { ...f, img: null } : f));
  const realFps = track.sourceFps ?? fps;
  const n = frames.length;
  const t = frames.map((f) => f.t);
  const notes: string[] = [];
  const heightM = opts.heightCm && opts.heightCm > 120 && opts.heightCm < 230 ? opts.heightCm / 100 : NaN;

  const cut = test === 'jump' ? 12 : 6;
  const J = (k: number) => joint(frames, k, W, H, fps, cut);
  const lHip = J(LM.leftHip),
    rHip = J(LM.rightHip),
    lKnee = J(LM.leftKnee),
    rKnee = J(LM.rightKnee);
  const lAnk = J(LM.leftAnkle),
    rAnk = J(LM.rightAnkle),
    lSh = J(LM.leftShoulder),
    rSh = J(LM.rightShoulder);
  // Toes leave the ground last and land first: the take-off and landing marker.
  const lToe = joint(frames, LM.leftFoot, W, H, fps, 15),
    rToe = joint(frames, LM.rightFoot, W, H, fps, 15);

  const hipX = t.map((_, i) => (lHip.x[i] + rHip.x[i]) / 2);
  const hipY = t.map((_, i) => (lHip.y[i] + rHip.y[i]) / 2);
  const legPx = Math.max(
    percentile(t.map((_, i) => Math.hypot(lHip.x[i] - lAnk.x[i], lHip.y[i] - lAnk.y[i])).filter(fin), 0.9),
    percentile(t.map((_, i) => Math.hypot(rHip.x[i] - rAnk.x[i], rHip.y[i] - rAnk.y[i])).filter(fin), 0.9),
  );
  const found = track.frames.filter((f) => f.img).length / Math.max(1, n);

  const series: LabSeries = { t, kneeInLeft: nanArr(n), kneeInRight: nanArr(n), depthPct: nanArr(n), pelvis: nanArr(n), trunk: nanArr(n), footCm: nanArr(n) };
  const empty = (why: string): LabAnalysis => ({
    test,
    reps: [],
    rows: [],
    findings: [],
    series,
    confidence: { level: 'low', notes: [why, ...notes] },
    metresPerPx: NaN,
    floorY: NaN,
    centreX: NaN,
    swapped,
    sourceFps: realFps,
  });
  if (n < fps || found < 0.5 || !fin(legPx) || legPx < 20) return empty('No person was tracked clearly enough. Film again with the whole body in frame and good light.');

  // Ground under each foot: feet are down most of the time, so a high percentile of toe y.
  const groundL = percentile(lToe.y.filter(fin), 0.85);
  const groundR = percentile(rToe.y.filter(fin), 0.85);
  const liftL = lToe.y.map((y) => (groundL - y) / legPx);
  const liftR = rToe.y.map((y) => (groundR - y) / legPx);
  const grounded = (i: number) => liftL[i] < 0.04 || liftR[i] < 0.04;
  const standHipY = percentile(
    hipY.filter((y, i) => fin(y) && grounded(i)),
    0.1,
  );
  const depth = hipY.map((y) => ((y - standHipY) / legPx) * 100);
  const standing = (i: number) => fin(depth[i]) && Math.abs(depth[i]) < 3;

  // Which way is the person's left in the image (+1: image right, the usual back-camera view).
  const leftDir = Math.sign(median(t.map((_, i) => lHip.x[i] - rHip.x[i]).filter(fin))) || 1;
  const pelvisRaw = t.map((_, i) => deg(Math.atan2(lHip.y[i] - rHip.y[i], Math.abs(lHip.x[i] - rHip.x[i]))));
  const shX = t.map((_, i) => (lSh.x[i] + rSh.x[i]) / 2);
  const shY = t.map((_, i) => (lSh.y[i] + rSh.y[i]) / 2);
  const trunkRaw = t.map((_, i) => deg(Math.atan2((shX[i] - hipX[i]) * leftDir, hipY[i] - shY[i])));
  const standIdx = t.map((_, i) => i).filter(standing);
  const pelvisBase = median(standIdx.map((i) => pelvisRaw[i]).filter(fin));
  const trunkBase = median(standIdx.map((i) => trunkRaw[i]).filter(fin));

  // View check: from the side the shoulders overlap.
  const shoulderW = median(standIdx.map((i) => Math.abs(lSh.x[i] - rSh.x[i])).filter(fin));
  const torso = median(standIdx.map((i) => hipY[i] - shY[i]).filter(fin));
  const sideView = fin(shoulderW) && fin(torso) && torso > 0 && shoulderW / torso < 0.35;
  if (sideView) notes.push('This looks filmed from the side. These tests need the camera in front of you, facing you square on.');

  const metresPerPx = (fin(heightM) ? heightM * LEG_SHARE : 1.75 * LEG_SHARE) / legPx;
  if (!fin(heightM) && test === 'jump') notes.push('No height set, so jump heights assume 175 cm. Add yours in settings for centimetres you can trust.');

  for (let i = 0; i < n; i++) {
    series.kneeInLeft[i] = kneeIn(lHip, lKnee, lAnk, hipX, i);
    series.kneeInRight[i] = kneeIn(rHip, rKnee, rAnk, hipX, i);
    series.depthPct[i] = depth[i];
    series.pelvis[i] = pelvisRaw[i] - pelvisBase;
    series.trunk[i] = trunkRaw[i] - trunkBase;
    series.footCm[i] = Math.max(0, Math.min(liftL[i], liftR[i]) * legPx * metresPerPx * 100);
  }

  const stanceIn = (a: number, b: number): Stance => {
    const l = median(liftL.slice(a, b + 1).filter(fin));
    const r = median(liftR.slice(a, b + 1).filter(fin));
    if (l > 0.06 && !(r > 0.06)) return 'right';
    if (r > 0.06 && !(l > 0.06)) return 'left';
    return 'both';
  };

  const reps: LabRep[] = test === 'jump' ? jumps() : squats();

  function squats(): LabRep[] {
    const out: LabRep[] = [];
    const minPeak = test === 'single_leg_squat' ? 5 : 8;
    for (const [a, b] of runs(n, (i) => depth[i] > 2.5)) {
      let k = a;
      for (let i = a; i <= b; i++) if (depth[i] > depth[k]) k = i;
      if (depth[k] < minPeak || t[b] - t[a] < 0.5) continue;
      const stance = stanceIn(a, b);
      if (test === 'single_leg_squat' && stance === 'both') continue;
      // The working part of the rep: the deeper half.
      const deep = (i: number) => depth[i] >= depth[k] * 0.5;
      const rep: LabRep = {
        t0: t[a],
        tKey: t[k],
        t1: t[b],
        stance,
        depthPct: round1(depth[k]),
        kneeInLeft: stance !== 'right' ? orNull(maxIn(series.kneeInLeft, a, b, deep)) : null,
        kneeInRight: stance !== 'left' ? orNull(maxIn(series.kneeInRight, a, b, deep)) : null,
      };
      if (test === 'single_leg_squat') {
        const lifted = stance === 'right' ? 1 : -1;
        rep.pelvisDrop = orNull(
          maxIn(
            series.pelvis.map((v) => v * lifted),
            a,
            b,
            deep,
          ),
        );
        rep.trunkLean = orNull(
          maxIn(
            series.trunk.map((v) => v * -lifted),
            a,
            b,
            deep,
          ),
        );
      } else {
        const ankX = (lAnk.x[k] + rAnk.x[k]) / 2;
        const stanceW = Math.abs(lAnk.x[k] - rAnk.x[k]);
        const base = median(standIdx.map((i) => (hipX[i] - (lAnk.x[i] + rAnk.x[i]) / 2) * leftDir).filter(fin));
        rep.shiftPct = stanceW > 0 ? orNull((((hipX[k] - ankX) * leftDir - base) / stanceW) * 100) : null;
        rep.pelvisDrop = orNull(series.pelvis[k]);
      }
      out.push(rep);
    }
    return out;
  }

  function jumps(): LabRep[] {
    const out: LabRep[] = [];
    const lift = t.map((_, i) => Math.min(liftL[i], liftR[i]));
    const thr = 0.02;
    const thrM = thr * legPx * metresPerPx;
    for (const [a, b] of runs(n, (i) => lift[i] > thr)) {
      if (a === 0 || b >= n - 1) continue;
      const tUp = crossT(t, lift, a - 1, thr);
      const tDown = crossT(t, lift, b, thr);
      const above = tDown - tUp;
      if (above < 0.1) continue;
      const pre = Math.max(0, a - Math.round(fps * 0.5));
      const stance = stanceIn(pre, a - 1);
      const heightCm = ((G * above * above) / 8 + thrM) * 100;
      const flightMs = Math.sqrt((8 * heightCm) / 100 / G) * 1000;
      const land = Math.min(n - 1, b + Math.round(fps * 0.4));
      out.push({
        t0: tUp,
        tKey: tUp,
        t1: tDown,
        stance,
        depthPct: round1(maxIn(depth, b, land)),
        heightCm: round1(heightCm),
        flightMs: Math.round(flightMs),
        kneeInLeft: stance !== 'right' ? orNull(maxIn(series.kneeInLeft, b, land)) : null,
        kneeInRight: stance !== 'left' ? orNull(maxIn(series.kneeInRight, b, land)) : null,
      });
    }
    if (realFps < 50 && out.length) notes.push(`This clip has about ${Math.round(realFps)} frames a second, so each jump height is within about 3 cm. Film at 60 frames a second for about 2 cm.`);
    if (out.some((r) => (r.flightMs ?? 0) > 900)) notes.push('A jump with almost a second in the air looks like a slow-motion clip, which makes jumps read far too high. Film at normal speed.');
    return out;
  }

  const rows: LabRow[] = [];
  const findings: string[] = [];
  const side = (s: 'left' | 'right') => reps.filter((r) => r.stance === s);
  const avg = (rs: LabRep[], f: (r: LabRep) => number | null | undefined) => meanOf(rs.map((r) => f(r) ?? NaN));
  const inward = (v: number) => (v >= 0 ? 'inward' : 'outward');

  if (test === 'squat') {
    const both = reps.filter((r) => r.stance === 'both');
    const kl = avg(both, (r) => r.kneeInLeft),
      kr = avg(both, (r) => r.kneeInRight);
    rows.push(
      { label: 'Knee inward', unit: '°', left: orNull(kl), right: orNull(kr), hint: 'Largest angle in the deeper half of each rep, averaged. + inward, − outward.' },
      { label: 'Depth', unit: '%', left: null, right: null, both: orNull(avg(both, (r) => r.depthPct)), hint: 'How far the hips lowered, as a share of leg length.' },
      { label: 'Hip shift', unit: '%', left: null, right: null, both: orNull(avg(both, (r) => r.shiftPct)), hint: 'Sideways at the bottom, share of stance width. + toward the left leg.' },
      { label: 'Pelvis tilt', unit: '°', left: null, right: null, both: orNull(avg(both, (r) => r.pelvisDrop)), hint: 'At the bottom, from standing. + left hip lower.' },
    );
    if (fin(kl) && fin(kr)) {
      const d = kr - kl;
      if (Math.abs(d) >= NOTABLE_DEG) findings.push(`Your ${d > 0 ? 'right' : 'left'} knee moves ${round1(Math.abs(d))}° further inward than your ${d > 0 ? 'left' : 'right'}.`);
      else findings.push(`Both knees track alike: within ${NOTABLE_DEG}° of each other.`);
    }
    const sh = avg(both, (r) => r.shiftPct);
    if (fin(sh) && Math.abs(sh) >= 8) findings.push(`At the bottom your hips shift toward your ${sh > 0 ? 'left' : 'right'} leg, by ${Math.round(Math.abs(sh))}% of your stance width.`);
  }

  if (test === 'single_leg_squat') {
    const L = side('left'),
      R = side('right');
    const kl = avg(L, (r) => r.kneeInLeft),
      kr = avg(R, (r) => r.kneeInRight);
    const pl = avg(L, (r) => r.pelvisDrop),
      pr = avg(R, (r) => r.pelvisDrop);
    const tl = avg(L, (r) => r.trunkLean),
      tr = avg(R, (r) => r.trunkLean);
    rows.push(
      { label: 'Knee inward', unit: '°', left: orNull(kl), right: orNull(kr), hint: 'Standing knee, largest angle in the deeper half, averaged. + inward, − outward.' },
      { label: 'Hip drop', unit: '°', left: orNull(pl), right: orNull(pr), hint: 'How far the hip on the lifted side dropped, from standing.' },
      { label: 'Trunk tilt', unit: '°', left: orNull(tl), right: orNull(tr), hint: 'Toward the standing leg, from standing.' },
      { label: 'Depth', unit: '%', left: orNull(avg(L, (r) => r.depthPct)), right: orNull(avg(R, (r) => r.depthPct)), hint: 'Hips lowered, share of leg length.' },
      { label: 'Reps', unit: '', left: L.length, right: R.length, hint: 'Reps found on each leg.' },
    );
    if (!L.length || !R.length) notes.push(`Reps were found on the ${L.length ? 'left' : 'right'} leg only. Do both legs in the same clip for a comparison.`);
    if (fin(kl) && fin(kr)) {
      const d = kr - kl;
      if (Math.abs(d) >= NOTABLE_DEG) findings.push(`On your ${d > 0 ? 'right' : 'left'} leg the knee moves ${round1(Math.abs(d))}° further inward than on your ${d > 0 ? 'left' : 'right'}.`);
      else findings.push(`Knee control is alike on both legs: within ${NOTABLE_DEG}° (left ${round1(kl)}° ${inward(kl)}, right ${round1(kr)}° ${inward(kr)}).`);
    }
    if (fin(pl) && fin(pr) && Math.abs(pr - pl) >= NOTABLE_DEG / 2 + 0.5)
      findings.push(`Standing on your ${pr > pl ? 'right' : 'left'} leg, the opposite hip drops ${round1(Math.abs(pr - pl))}° more than the other way round.`);
    if (fin(tl) && fin(tr) && Math.abs(tr - tl) >= NOTABLE_DEG) findings.push(`You lean your trunk ${round1(Math.abs(tr - tl))}° more over your ${tr > tl ? 'right' : 'left'} leg.`);
  }

  if (test === 'jump') {
    const L = side('left'),
      R = side('right'),
      B = reps.filter((r) => r.stance === 'both');
    const hl = avg(L, (r) => r.heightCm),
      hr = avg(R, (r) => r.heightCm),
      hb = avg(B, (r) => r.heightCm);
    rows.push({ label: 'Jump height', unit: 'cm', left: orNull(hl), right: orNull(hr), both: B.length ? orNull(hb) : undefined, hint: 'Average, from time in the air.' });
    rows.push({
      label: 'Best jump',
      unit: 'cm',
      left: orNull(
        maxIn(
          L.map((r) => r.heightCm ?? NaN),
          0,
          L.length,
        ),
      ),
      right: orNull(
        maxIn(
          R.map((r) => r.heightCm ?? NaN),
          0,
          R.length,
        ),
      ),
      both: B.length
        ? orNull(
            maxIn(
              B.map((r) => r.heightCm ?? NaN),
              0,
              B.length,
            ),
          )
        : undefined,
      hint: 'Highest single jump.',
    });
    const kl = avg([...L, ...B], (r) => r.kneeInLeft),
      kr = avg([...R, ...B], (r) => r.kneeInRight);
    rows.push({ label: 'Landing knee inward', unit: '°', left: orNull(kl), right: orNull(kr), hint: 'Largest angle in the 0.4 s after landing. + inward.' });
    if (fin(hl) && fin(hr)) {
      const lsi = (Math.min(hl, hr) / Math.max(hl, hr)) * 100;
      findings.push(`Your ${hl < hr ? 'left' : 'right'}-leg jumps reach ${Math.round(lsi)}% of your ${hl < hr ? 'right' : 'left'}-leg jumps.`);
    } else if (fin(hb)) findings.push(`Your jumps average ${round1(hb)} cm.`);
    if (fin(kl) && fin(kr) && Math.abs(kr - kl) >= NOTABLE_DEG) findings.push(`On landing your ${kr > kl ? 'right' : 'left'} knee moves ${round1(Math.abs(kr - kl))}° further inward.`);
    if (!reps.length) notes.push('No jumps were found. Make sure your feet stay in frame and leave the ground.');
  }
  if (test !== 'jump' && !reps.length) notes.push('No reps were found. Stand tall for a second first, then squat a little deeper.');

  const vis = meanOf(frames.flatMap((f) => (f.img ? [f.img[LM.leftKnee * 4 + 3], f.img[LM.rightKnee * 4 + 3]] : [])));
  if (vis < 0.6) notes.push('The knees were hard to see in places. Shorts and a plain background help.');
  if (legPx / H < 0.18) notes.push('You are small in the frame. Move the phone closer, keeping your feet in.');
  // From the side the far leg is hidden behind the near one: no left-right comparison.
  if (sideView) {
    findings.length = 0;
    rows.length = 0;
  }
  const confidence: LabConfidence = {
    level: notes.some((x) => /side|No person|No reps|No jumps|slow-motion/.test(x)) || found < 0.8 ? 'low' : vis < 0.6 || legPx / H < 0.18 ? 'medium' : 'high',
    notes,
  };

  return {
    test,
    reps,
    rows,
    findings,
    series,
    confidence,
    metresPerPx,
    floorY: Math.max(groundL, groundR),
    centreX: median(standIdx.map((i) => hipX[i]).filter(fin)),
    swapped,
    sourceFps: realFps,
  };
}

/** Left/right symmetry: the weaker side as a % of the stronger. */
export function symmetry(left: number | null, right: number | null): number | null {
  if (left == null || right == null || left <= 0 || right <= 0) return null;
  return Math.round((Math.min(left, right) / Math.max(left, right)) * 100);
}
