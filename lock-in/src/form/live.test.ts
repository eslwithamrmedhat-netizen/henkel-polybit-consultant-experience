/**
 * The replay's side panel: its live numbers are the same measures the report grades, read at
 * the same frame, and each check of a rep stays "waiting" until the moment it was read.
 */
import { describe, expect, it } from 'vitest';
import { analyze, liveSeries } from './analyze';
import { checkStates, phaseAt, repNumbers, repOwning, speedState } from './live';
import { repTimes } from './marks';
import { deadlift, press, pushup, squat } from './synthetic';
import type { ExerciseId, PoseTrack } from './types';

/** Checks graded on a change from an earlier frame: the live row shows the current state, not the change. */
const CHANGE = new Set(['hips_shoot', 'bar_path', 'dip_torso', 'hip_shift']);
const nums = (s: string) => [...s.matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));

const CLIPS: [string, ExerciseId, PoseTrack][] = [
  ['squat', 'back_squat', squat([{ ascentSec: 1, depthDeg: 6 }, { ascentSec: 1.1, depthDeg: -10 }, { ascentSec: 1.3, hipsShootDeg: 14 }], { view: 'side', noisePx: 1.5, seed: 4 }).track],
  ['squat front', 'back_squat', squat([{ ascentSec: 1, valgus: 0.3 }, { ascentSec: 1.1, shiftM: 0.05 }, { ascentSec: 1.2 }], { view: 'front', noisePx: 1.5, seed: 5 }).track],
  ['press', 'ohp', press([{ ascentSec: 0.8 }, { ascentSec: 0.9, lockoutElbowDeg: 160 }, { ascentSec: 1, topForwardM: 0.08 }], { view: 'side', noisePx: 1.5, seed: 6 }).track],
  ['push press', 'ohp', press([0.6, 0.65, 0.75].map((ascentSec, i) => ({ ascentSec, dipKneeDeg: 130, dipLeanDeg: i === 2 ? 14 : 2 })), { view: 'side', noisePx: 1.5, seed: 7 }).track],
  ['deadlift', 'deadlift', deadlift([{ ascentSec: 1 }, { ascentSec: 1.2, softLockoutDeg: 15 }, { ascentSec: 1.3 }], { view: 'side', noisePx: 1.5, seed: 8 }).track],
  ['push-up', 'pushup', pushup([{ ascentSec: 0.7 }, { ascentSec: 0.7, bottomElbowDeg: 125 }, { ascentSec: 0.8, sagM: 0.12 }], { view: 'side', noisePx: 1.5, seed: 9 }).track],
];

describe('live numbers in the side panel', () => {
  for (const [name, ex, track] of CLIPS) {
    it(`${name}: at the frame a check was read, its live row says what the report says`, () => {
      const a = analyze(track, ex, { heightCm: 178 });
      const { rows, barHeight } = liveSeries(track, ex, { heightCm: 178 });
      expect(barHeight.length).toBe(track.frames.length);
      let compared = 0;
      for (const c of a.checks) {
        if (CHANGE.has(c.id) || c.id === 'lowering') continue;
        const row = rows.find((r) => r.ids.includes(c.id));
        if (c.status === 'not_visible') {
          expect(row, `${c.id} not measured, no live row`).toBeUndefined();
          continue;
        }
        if (!row) continue;
        for (const rc of c.perRep) {
          if (rc.status === 'not_visible' || rc.at == null) continue;
          const shown = row.show(Math.round(rc.at * a.fps)).toLowerCase();
          const why = `${c.id} at ${rc.at.toFixed(2)} s: "${shown}" vs "${rc.text}"`;
          const [n, m] = [nums(shown), nums(rc.text)];
          if (c.id === 'lean_back' && shown.includes('forward')) expect(rc.text, why).toBe('Upright'); // forward is not back
          else if (!n.length) expect(rc.text.toLowerCase(), why).toContain(shown);
          else {
            // two maxima (knee and hip at the top) can fall a frame apart: within 2 units
            expect(n.length, why).toBe(m.length);
            n.forEach((x, k) => expect(Math.abs(Math.abs(x) - Math.abs(m[k])), why).toBeLessThanOrEqual(2));
          }
          compared++;
        }
      }
      expect(compared).toBeGreaterThan(0);
    });
  }

  it('rows shared by two checks appear once', () => {
    const [, ex, track] = CLIPS[3];
    const labels = liveSeries(track, ex, { heightCm: 178 }).rows.map((r) => r.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('panel state over a rep', () => {
  const sq = analyze(CLIPS[0][2], 'back_squat', { heightCm: 178 });
  const pp = analyze(CLIPS[3][2], 'ohp', { heightCm: 178 });

  it('a moment belongs to the rep that ends next, and the last rep after the set', () => {
    expect(repOwning([], 1)).toBeNull();
    expect(repOwning(sq.reps, 0)!.index).toBe(1);
    expect(repOwning(sq.reps, sq.reps[0].end + 0.01)!.index).toBe(2);
    expect(repOwning(sq.reps, 999)!.index).toBe(sq.reps.length);
    // a push press dip belongs to the rep it starts
    const dip = pp.checks.find((c) => c.id === 'dip_depth')!.perRep[2].at!;
    expect(repOwning(pp.reps, dip)!.index).toBe(3);
  });

  it('phases run in order through a squat and a press', () => {
    for (const [a, ex] of [
      [sq, 'back_squat'],
      [pp, 'ohp'],
    ] as const) {
      const r = a.reps[1];
      let last = -1;
      const seen = new Set<number>();
      for (let t = r.start; t < r.end - 0.02; t += 0.02) {
        const p = phaseAt(r, ex, t);
        expect(p).toBeGreaterThanOrEqual(last);
        last = p;
        seen.add(p);
      }
      // a press rep starts at the drive (the rack or dip before it is phase 0); a squat at the descent
      expect([...seen].sort()).toEqual(ex === 'ohp' ? [1, 2, 3] : [0, 1, 2]);
      if (ex === 'ohp') expect(phaseAt(r, ex, r.start - 0.1)).toBe(0);
    }
    // between squat reps the lifter is standing
    expect(phaseAt(sq.reps[1], 'back_squat', sq.reps[1].start - 0.1)).toBe(3);
    expect(phaseAt(null, 'ohp', 1)).toBe(-1);
  });

  it('each check waits until it is read, then shows its result', () => {
    const r = sq.reps[1];
    const depth = sq.checks.find((c) => c.id === 'depth')!.perRep[1];
    const at = (t: number) => checkStates(sq, r, t).find((s) => s.id === 'depth')!.state;
    expect(at(depth.at! - 0.1).kind).toBe('waiting');
    const done = at(depth.at!);
    expect(done).toEqual({ kind: 'done', status: depth.status, text: depth.text });
    // a squat's lowering is known once the bar starts back up
    const T = repTimes(r, 'back_squat');
    const low = (t: number) => checkStates(sq, r, t).find((s) => s.id === 'lowering')?.state.kind;
    expect(low(T.upStart - 0.05)).toBe('waiting');
    expect(low(T.upStart)).toBe('done');
  });

  it('a check the clip could not measure says so from the start', () => {
    const blind = { ...sq, checks: sq.checks.map((c) => ({ ...c, perRep: c.perRep.map((p) => ({ ...p, status: 'not_visible' as const })) })) };
    expect(checkStates(blind, blind.reps[0], blind.reps[0].start).every((s) => s.state.kind === 'unmeasured')).toBe(true);
  });

  it("a rep's numbers appear once that part has happened", () => {
    const r = pp.reps[0];
    const T = repTimes(r, 'ohp');
    const val = (t: number, label: string) => repNumbers(r, 'ohp', t).find((n) => n.label === label)!.value;
    expect(val(T.top - 0.05, 'Time up')).toBeNull();
    expect(val(T.top, 'Time up')).toBe(`${r.concentricSec.toFixed(1)} s`);
    expect(val(T.top, 'Peak speed up')).toBe(`${r.pcv.toFixed(2)} m/s`);
    // the press lowers after it goes up: time down is known at the end of the rep
    expect(val(r.end - 0.05, 'Time down')).toBeNull();
    expect(val(r.end, 'Time down')).not.toBeNull();
  });

  it('bar speed in words', () => {
    expect(speedState(0.02)).toBe('Bar still');
    expect(speedState(0.4)).toBe('Moving up');
    expect(speedState(-0.4)).toBe('Moving down');
    expect(speedState(NaN)).toBe('Bar not seen');
  });
});
