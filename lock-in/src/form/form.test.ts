/**
 * Accuracy tests on simulated lifts with known answers (see synthetic.ts). They check the
 * maths: rep counting, bar speed, velocity loss and every technique flag, with camera noise
 * and dropped frames. They don't prove the pose model itself is right on real gym footage.
 */
import { describe, expect, it } from 'vitest';
import { analyze, turningPoints } from './analyze';
import { exerciseFromName } from './exercises';
import { fillGaps, lowpass } from './signal';
import { pushup, squat, type SquatRep } from './synthetic';
import type { FormAnalysis, PoseTrack } from './types';

const FATIGUE = [1.0, 1.1, 1.25, 1.5, 1.9].map((ascentSec): SquatRep => ({ ascentSec }));
const statuses = (r: FormAnalysis, id: string) => r.checks.find((c) => c.id === id)!.perRep.map((p) => p.status);
const pctErr = (a: number, b: number) => (a / b - 1) * 100;
const trueLoss = (m: number[]) => ((Math.max(m[0], m[1]) - m[m.length - 1]) / Math.max(m[0], m[1])) * 100;

describe('signal processing', () => {
  it('low-pass keeps a lifting-speed wave and removes jitter', () => {
    const fs = 30;
    const clean = Array.from({ length: 300 }, (_, i) => Math.sin((2 * Math.PI * 0.8 * i) / fs));
    const noisy = clean.map((v, i) => v + 0.05 * Math.sin(i * 2.7) * Math.cos(i * 1.3));
    const out = lowpass(noisy, fs);
    const mid = out.slice(30, 270);
    expect(Math.max(...mid)).toBeGreaterThan(0.97);
    expect(Math.max(...mid)).toBeLessThan(1.03);
    // zero phase: the peak stays where it was
    const peak = (x: number[]) => x.indexOf(Math.max(...x.slice(30, 60)));
    expect(Math.abs(peak(out) - peak(clean))).toBeLessThanOrEqual(1);
  });

  it('fills short gaps only', () => {
    expect(fillGaps([1, NaN, NaN, 4], 2)).toEqual([1, 2, 3, 4]);
    expect(fillGaps([1, NaN, NaN, NaN, 5], 2).filter(Number.isNaN)).toHaveLength(3);
  });

  it('turning points ignore wiggles smaller than the threshold', () => {
    const s = [0, 1, 0.9, 1, 0, -0.05, 0, 1, 0];
    expect(turningPoints(s, 0.5).map((e) => e.kind)).toEqual(['low', 'high', 'low', 'high', 'low']);
  });
});

describe('squat from the side', () => {
  it('without noise: bar speed within 2%, range within 2%', () => {
    const { track, truth } = squat(FATIGUE, { view: 'side', noisePx: 0 });
    const r = analyze(track, 'back_squat', { heightCm: 178 });
    expect(r.reps).toHaveLength(5);
    r.reps.forEach((x, i) => {
      expect(Math.abs(pctErr(x.mcv, truth.reps[i].mcv))).toBeLessThan(2);
      expect(Math.abs(pctErr(x.romM, truth.reps[i].rom))).toBeLessThan(2);
    });
  });

  for (const [label, cam, height] of [
    ['1.5 px noise', { noisePx: 1.5 }, 178],
    ['no height given', { noisePx: 1.5 }, undefined],
    ['5% dropped frames', { noisePx: 1.5, dropRate: 0.05 }, 178],
    ['60 fps', { noisePx: 1.5, fps: 60 }, 178],
  ] as const) {
    it(`${label}: counts every rep, speed within 10%, velocity loss within 5 points`, () => {
      const errs: number[] = [];
      for (let seed = 1; seed <= 6; seed++) {
        const { track, truth } = squat(FATIGUE, { view: 'side', seed, ...cam });
        const r = analyze(track, 'back_squat', { heightCm: height });
        expect(r.reps).toHaveLength(5);
        r.reps.forEach((x, i) => errs.push(pctErr(x.mcv, truth.reps[i].mcv)));
        expect(Math.abs(r.velocity.lossPct! - trueLoss(truth.reps.map((t) => t.mcv)))).toBeLessThan(5);
      }
      expect(Math.max(...errs.map(Math.abs))).toBeLessThan(10);
      expect(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length).toBeLessThan(5);
    });
  }

  it('estimates reps in reserve from the slowing trend', () => {
    const { track, truth } = squat(FATIGUE, { view: 'side', noisePx: 1.5, seed: 2 });
    const r = analyze(track, 'back_squat', { heightCm: 178 });
    const m = truth.reps.map((t) => t.mcv);
    const slope = (m[4] - m[0]) / 4;
    const trueRir = (m[4] - 0.3) / -slope;
    expect(r.velocity.rirEstimate).not.toBeNull();
    expect(Math.abs(r.velocity.rirEstimate! - trueRir)).toBeLessThanOrEqual(1.5);
  });

  it('clean reps: no technique flags, grade A, side view found', () => {
    const r = analyze(squat(FATIGUE, { view: 'side', noisePx: 1.5, seed: 9 }).track, 'back_squat', { heightCm: 178 });
    expect(r.confidence.view).toBe('side');
    for (const c of r.checks) expect(c.perRep.every((p) => p.status === 'good' || p.status === 'not_visible')).toBe(true);
    expect(r.reps.every((x) => x.grade === 'A')).toBe(true);
    expect(statuses(r, 'knee_valgus').every((s) => s === 'not_visible')).toBe(true);
  });

  it('flags a high rep and hips rising first on the right reps only', () => {
    const reps: SquatRep[] = [{ ascentSec: 1 }, { ascentSec: 1, depthDeg: -15 }, { ascentSec: 1.1, hipsShootDeg: 22 }, { ascentSec: 1.1 }];
    for (let seed = 1; seed <= 4; seed++) {
      const r = analyze(squat(reps, { view: 'side', noisePx: 1.5, seed }).track, 'back_squat', { heightCm: 178 });
      expect(r.reps).toHaveLength(4);
      expect(statuses(r, 'depth')).toEqual(['good', 'fault', 'good', 'good']);
      expect(statuses(r, 'hips_shoot')).toEqual(['good', 'good', 'fault', 'good']);
      expect(r.reps[0].grade).toBe('A');
      expect(r.reps[1].score).toBeLessThan(90);
      expect(r.reps[2].score).toBeLessThan(90);
    }
  });
});

describe('squat from the front', () => {
  it('finds the front view, flags knees caving and hip shift, and skips side-only checks', () => {
    const reps: SquatRep[] = [{ ascentSec: 1 }, { ascentSec: 1, valgus: 0.4 }, { ascentSec: 1, shiftM: 0.08 }];
    for (let seed = 1; seed <= 4; seed++) {
      const r = analyze(squat(reps, { view: 'front', noisePx: 1.5, seed }).track, 'back_squat', { heightCm: 178 });
      expect(r.confidence.view).toBe('front');
      expect(r.confidence.viewOk).toBe(false);
      expect(r.reps).toHaveLength(3);
      expect(statuses(r, 'knee_valgus')).toEqual(['good', 'fault', 'good']);
      expect(statuses(r, 'hip_shift')).toEqual(['good', 'good', 'fault']);
      for (const id of ['depth', 'hips_shoot', 'heel_lift', 'bar_path']) expect(r.checks.find((c) => c.id === id)!.status).toBe('not_visible');
    }
  });
});

describe('push-ups from the side', () => {
  it('counts reps, marks a half rep, flags shallow depth and hip sag', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { track, truth } = pushup([{ ascentSec: 0.7 }, { ascentSec: 0.7, bottomElbowDeg: 125 }, { ascentSec: 0.8, sagM: 0.12 }, { ascentSec: 0.9 }], { view: 'side', noisePx: 1.5, seed });
      const r = analyze(track, 'pushup', { heightCm: 178 });
      expect(r.reps).toHaveLength(4);
      expect(r.reps.map((x) => x.partial)).toEqual([false, true, false, false]);
      expect(statuses(r, 'depth')).toEqual(['good', 'fault', 'good', 'good']);
      expect(statuses(r, 'body_line')).toEqual(['good', 'good', 'fault', 'good']);
      for (const i of [0, 3]) expect(Math.abs(pctErr(r.reps[i].mcv, truth.reps[i].mcv))).toBeLessThan(12);
    }
  });
});

describe('bad input', () => {
  it('no person in the clip: no reps, low confidence, no crash', () => {
    const track: PoseTrack = { fps: 30, width: 1080, height: 1920, frames: Array.from({ length: 90 }, (_, i) => ({ t: i / 30, img: null, world: null })) };
    const r = analyze(track, 'back_squat');
    expect(r.reps).toHaveLength(0);
    expect(r.score).toBe(0);
    expect(r.confidence.level).toBe('low');
  });

  it('standing still is not a rep', () => {
    const { track } = squat([{ ascentSec: 1, depthDeg: -88 }], { view: 'side', noisePx: 1.5 });
    expect(analyze(track, 'back_squat', { heightCm: 178 }).reps).toHaveLength(0);
  });
});

describe('exercise names', () => {
  it('maps program names to the lifts the checker knows', () => {
    expect(exerciseFromName('Back Squat')).toBe('back_squat');
    expect(exerciseFromName('Pause Front Squat')).toBe('front_squat');
    expect(exerciseFromName('Bulgarian split squat')).toBeNull();
    expect(exerciseFromName('Romanian Deadlift')).toBe('rdl');
    expect(exerciseFromName('DB Bench Press')).toBe('bench');
    expect(exerciseFromName('Strict pull-up')).toBe('pullup');
  });
});

describe('clips cut mid-rep', () => {
  it('ignores a rep the clip starts or ends inside, and says so', () => {
    const reps: SquatRep[] = Array.from({ length: 5 }, () => ({ ascentSec: 1 }));
    const { track, truth } = squat(reps, { view: 'side', noisePx: 1, seed: 7 });
    const fs = track.fps;
    // Start half-way up rep 1; stop half-way up rep 5.
    const a = Math.round((truth.reps[0].bottomT + 0.5) * fs);
    const b = Math.round((truth.reps[4].bottomT + 0.5) * fs);
    const frames = track.frames.slice(a, b).map((f, i) => ({ ...f, t: i / fs }));
    const res = analyze({ ...track, frames }, 'back_squat', { heightCm: 178 });
    expect(res.reps.length).toBe(3);
    expect(res.reps.every((r) => !r.partial)).toBe(true);
    const notes = res.confidence.notes.join(' ');
    expect(notes).toMatch(/starts part-way/);
    expect(notes).toMatch(/stops before the last rep/);
  });

  it('keeps every rep of a clip that starts and ends standing', () => {
    const reps: SquatRep[] = Array.from({ length: 4 }, () => ({ ascentSec: 1 }));
    const res = analyze(squat(reps, { view: 'side', noisePx: 1, seed: 8 }).track, 'back_squat', { heightCm: 178 });
    expect(res.reps.length).toBe(4);
    expect(res.confidence.notes.join(' ')).not.toMatch(/part-way|stops before/);
  });
});
