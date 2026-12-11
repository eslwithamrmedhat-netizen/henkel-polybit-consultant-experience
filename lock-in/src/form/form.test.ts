/**
 * Accuracy tests on simulated lifts with known answers (see synthetic.ts). They check the
 * maths: rep counting, bar speed, velocity loss and every technique flag, with camera noise
 * and dropped frames. They don't prove the pose model itself is right on real gym footage.
 */
import { describe, expect, it } from 'vitest';
import { analyze, turningPoints } from './analyze';
import { exerciseFromName } from './exercises';
import { fillGaps, lowpass } from './signal';
import { deadlift, press, pushup, squat, type DeadliftRep, type PressRep, type SquatRep } from './synthetic';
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

describe('deadlift from the side (bar starts on the floor)', () => {
  const PULLS: DeadliftRep[] = [{ ascentSec: 0.9 }, { ascentSec: 1 }, { ascentSec: 1.15 }, { ascentSec: 1.35 }, { ascentSec: 1.7 }];

  it('counts every pull, speed within 10%, velocity loss within 5 points', () => {
    const errs: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const { track, truth } = deadlift(PULLS, { view: 'side', noisePx: 1.5, seed });
      const r = analyze(track, 'deadlift', { heightCm: 178 });
      expect(r.reps).toHaveLength(5);
      expect(r.confidence.notes.join(' ')).not.toMatch(/part-way|stops before/);
      r.reps.forEach((x, i) => errs.push(pctErr(x.mcv, truth.reps[i].mcv)));
      expect(Math.abs(r.velocity.lossPct! - trueLoss(truth.reps.map((t) => t.mcv)))).toBeLessThan(5);
    }
    expect(Math.max(...errs.map(Math.abs))).toBeLessThan(10);
  });

  it('flags a soft lockout and passes full ones', () => {
    const reps: DeadliftRep[] = [{ ascentSec: 1 }, { ascentSec: 1, softLockoutDeg: 30 }, { ascentSec: 1.1 }];
    const r = analyze(deadlift(reps, { view: 'side', noisePx: 1, seed: 3 }).track, 'deadlift', { heightCm: 178 });
    expect(r.reps).toHaveLength(3);
    expect(statuses(r, 'lockout')).toEqual(['good', 'fault', 'good']);
  });

  it('drops a pull the clip starts in the middle of', () => {
    const { track, truth } = deadlift(PULLS.slice(0, 3), { view: 'side', noisePx: 1, seed: 4 });
    const a = Math.round((truth.reps[0].bottomT + 0.45) * track.fps);
    const frames = track.frames.slice(a).map((f, i) => ({ ...f, t: i / track.fps }));
    const r = analyze({ ...track, frames }, 'deadlift', { heightCm: 178 });
    expect(r.reps).toHaveLength(2);
    expect(r.confidence.notes.join(' ')).toMatch(/starts part-way/);
  });
});

describe('overhead press and push press from the side', () => {
  const strict: PressRep[] = [0.9, 1.0, 1.15].map((ascentSec) => ({ ascentSec }));
  const pushPress: PressRep[] = [0.6, 0.65, 0.75].map((ascentSec) => ({ ascentSec, dipKneeDeg: 130 }));
  const run = (reps: PressRep[], seed = 3) => analyze(press(reps, { view: 'side', noisePx: 1.5, seed }).track, 'ohp', { heightCm: 178 });

  it('strict press: no variant, leg drive check passes, speed within 10%', () => {
    const { track, truth } = press(strict, { view: 'side', noisePx: 1.5 });
    const r = analyze(track, 'ohp', { heightCm: 178 });
    expect(r.variant ?? null).toBeNull();
    expect(r.reps).toHaveLength(3);
    expect(statuses(r, 'leg_drive')).toEqual(['good', 'good', 'good']);
    r.reps.forEach((x, i) => expect(Math.abs(pctErr(x.mcv, truth.reps[i].mcv))).toBeLessThan(10));
    expect(r.grade).toBe('A');
  });

  it('every rep dips: recognised as a push press, the dip is measured but not scored', () => {
    const r = run(pushPress);
    expect(r.variant?.id).toBe('push_press');
    expect(r.variant?.evidence).toMatch(/3 of 3 reps/);
    expect(r.checks.find((c) => c.id === 'leg_drive')).toBeUndefined();
    expect(statuses(r, 'dip_depth')).toEqual(['variant', 'variant', 'variant']);
    const knees = r.checks.find((c) => c.id === 'dip_depth')!.perRep.map((p) => p.value!);
    knees.forEach((k) => expect(Math.abs(k - 130)).toBeLessThan(6));
    expect(r.score).toBe(100);
    // the strict press's minimum velocity threshold doesn't apply
    expect(r.velocity.rirEstimate).toBeNull();
  });

  it('one dipped rep in a strict set is still a fault, on that rep only', async () => {
    const r = run([{ ascentSec: 0.9 }, { ascentSec: 0.7, dipKneeDeg: 135 }, { ascentSec: 1.1 }]);
    expect(r.variant ?? null).toBeNull();
    expect(statuses(r, 'leg_drive')).toEqual(['good', 'fault', 'good']);
    const { assessSet } = await import('./assess');
    expect(assessSet(r).summary).toMatch(/Biggest thing to fix: strict \(no leg drive\)\./);
  });

  it('flags a torso that tips forward in the dip', () => {
    const r = run(pushPress.map((x, i) => ({ ...x, dipLeanDeg: i === 2 ? 14 : 2 })));
    expect(statuses(r, 'dip_torso')).toEqual(['good', 'good', 'warn']);
  });

  it('times the lowering, ignoring the rack rest and the next dip', () => {
    const r = run(pushPress.map((x, i) => ({ ...x, descentSec: [1.2, 0.5, 1.6][i] })));
    const ecc = r.reps.map((x) => x.eccentricSec!);
    // Timed while the bar is clearly moving (over 10% of its top speed), so it reads a little short.
    [1.2, 0.5, 1.6].forEach((truth, i) => {
      expect(ecc[i]).toBeLessThanOrEqual(truth + 0.05);
      expect(ecc[i]).toBeGreaterThan(truth * 0.85);
    });
    expect(statuses(r, 'lowering')).toEqual(['good', 'warn', 'good']);
    // lowering is reported, not part of the rep score
    expect(r.reps[1].score).toBe(r.reps[0].score);
  });

  it('a push press is judged as one in the assessment and the coach request', async () => {
    const { assessSet } = await import('./assess');
    const { formMeasurements } = await import('../coach/formPrompt');
    const r = run(pushPress);
    const a = assessSet(r);
    expect(a.summary).toMatch(/push press/);
    expect(a.fixes).toHaveLength(0);
    expect(a.strengths.join(' ')).not.toMatch(/Dip depth/);
    const m = formMeasurements(r);
    expect(m.variant?.name).toBe('Push press');
    expect(m.checks.find((c) => c.check === 'Dip depth (knee)')?.status).toBe('variant');
  });

  it('touch-and-go push presses: no rest in the rack, lowering and torso still read right', () => {
    const r = run([0.6, 0.65, 0.72, 0.8].map((ascentSec, i) => ({ ascentSec, dipKneeDeg: 130, rackSec: i ? 0 : 0.9, dipLeanDeg: 12 })));
    expect(r.variant?.id).toBe('push_press');
    expect(r.reps).toHaveLength(4);
    r.reps.forEach((x) => expect(Math.abs(x.eccentricSec! - 1.0)).toBeLessThan(0.15));
    r.checks.find((c) => c.id === 'dip_torso')!.perRep.forEach((p) => expect(Math.abs(p.value! - 12)).toBeLessThan(3));
  });

  it('every graded check carries its target', () => {
    for (const r of [run(strict), run(pushPress)]) for (const c of r.checks) expect(c.norm, c.id).toBeTruthy();
  });
});

describe('older saved checks', () => {
  it('an analysis saved before variants and lowering still assesses', async () => {
    const { assessSet } = await import('./assess');
    const r = analyze(squat(FATIGUE, { view: 'side', noisePx: 1 }).track, 'back_squat', { heightCm: 178 });
    const old: FormAnalysis = { ...r, variant: undefined, checks: r.checks.filter((c) => c.id !== 'lowering').map(({ norm: _n, ...c }) => c) };
    const a = assessSet(old);
    expect(a.summary).toMatch(/5 reps/);
    expect(a.strengths).toContain('Controlled lowering on every rep.');
  });
});

describe('assessment and pro tips', () => {
  it('names the faulty reps and reads the effort from bar speed', async () => {
    const { assessSet } = await import('./assess');
    const reps: SquatRep[] = [{ ascentSec: 0.8 }, { ascentSec: 0.9 }, { ascentSec: 1.1, depthDeg: -15 }, { ascentSec: 1.6 }];
    const r = analyze(squat(reps, { view: 'side', noisePx: 1, seed: 5 }).track, 'back_squat', { heightCm: 178 });
    const a = assessSet(r);
    expect(a.summary).toMatch(/4 reps, grade [A-F]/);
    expect(a.fixes[0].title).toMatch(/rep 3\b/);
    expect(a.effort).toMatch(/dropped \d+%/);
  });

  it('says what to do when no reps were found', async () => {
    const { assessSet } = await import('./assess');
    const empty = { fps: 30, width: 1080, height: 1920, frames: Array.from({ length: 60 }, (_, i) => ({ t: i / 30, img: null, world: null })) };
    expect(assessSet(analyze(empty, 'back_squat')).summary).toMatch(/No full reps/);
  });

  it('every lift has pro tips', async () => {
    const { PRO_TIPS } = await import('./proTips');
    const { EXERCISE_LIST } = await import('./exercises');
    for (const id of EXERCISE_LIST) expect(PRO_TIPS[id].length).toBeGreaterThanOrEqual(4);
  });
});

describe('on-screen overlay numbers', () => {
  it('counts reps, shows the drive phase and real knee angles', async () => {
    const { hudSeries } = await import('./hud');
    const reps: SquatRep[] = Array.from({ length: 3 }, () => ({ ascentSec: 1 }));
    const { track, truth } = squat(reps, { view: 'side', noisePx: 1, seed: 11 });
    const a = analyze(track, 'back_squat', { heightCm: 178 });
    const hud = hudSeries(track, 'back_squat', a, 178);
    expect(Math.max(...hud.rep)).toBe(3);
    expect(hud.rep[0]).toBe(0);
    const bottom = Math.round(truth.reps[1].bottomT * track.fps);
    const midUp = Math.round((truth.reps[1].bottomT + 0.5) * track.fps);
    expect(hud.knee[2]).toBeGreaterThan(165);
    expect(hud.knee[bottom]).toBeLessThan(90);
    expect(hud.phase[midUp]).toBe('up');
    expect(hud.speed[midUp]).toBeGreaterThan(0.3);
    expect(hud.rep[midUp]).toBe(2);
  });
});

describe('replay spoken count', () => {
  const rep = (index: number, end: number, partial = false) => ({ index, end, partial }) as unknown as import('./types').RepResult;
  it('counts each rep and marks halfway, the last two and the end against the target', async () => {
    const { repCallouts } = await import('./hud');
    const reps = Array.from({ length: 11 }, (_, k) => rep(k + 1, k * 2 + 2));
    const c = repCallouts({ reps }, 11).map((x) => x.text);
    expect(c[5]).toBe('Six. Halfway.');
    expect(c[8]).toBe('Nine. Two to go.');
    expect(c[9]).toBe('Ten. Last one.');
    expect(c[10]).toBe('Eleven. Done.');
    expect(c[0]).toBe('One.');
  });
  it('stopping short of the target never says done; a short rep is called out', async () => {
    const { repCallouts } = await import('./hud');
    const c = repCallouts({ reps: [rep(1, 2), rep(2, 4, true), rep(3, 6)] }, 5).map((x) => x.text);
    expect(c).toEqual(['One.', 'Two. Short of full range.', 'Three. Two to go.']);
  });
});
