/**
 * Readings on the picture: every check is placed at the frame it was read, the replay shows it
 * at that moment (and not on the next rep), and the stills are taken where the faults happened.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyze } from './analyze';
import { keyMomentsOf, marksAt, marksForStill, marksOf, MOMENT, repDots, repTimes } from './marks';
import { press, squat, type PressRep } from './synthetic';
import type { FormAnalysis } from './types';

const ohp = (reps: PressRep[]) => analyze(press(reps, { view: 'side', noisePx: 1.5, seed: 3 }).track, 'ohp', { heightCm: 178 });

describe('readings placed in the clip', () => {
  it('every check id has a moment, or is listed as table-only', () => {
    const src = readFileSync(new URL('./checks.ts', import.meta.url), 'utf8');
    const ids = new Set([...src.matchAll(/\bid: '([a-z_]+)'/g)].map((m) => m[1]));
    ids.delete('push_press'); // the variant's id, not a check
    for (const id of ids) expect(Object.keys(MOMENT), id).toContain(id);
  });

  it('each reading is timed inside its own rep, and a dip tip is measured from an earlier frame', () => {
    const r = ohp([0.6, 0.65, 0.75].map((ascentSec, i) => ({ ascentSec, dipKneeDeg: 130, dipLeanDeg: i === 2 ? 14 : 2 })));
    for (const c of r.checks) {
      if (c.id === 'lowering') continue;
      c.perRep.forEach((rc, k) => {
        if (rc.status === 'not_visible') return;
        const rep = r.reps[k];
        expect(rc.at, `${c.id} rep ${k + 1}`).toBeDefined();
        expect(rc.at!).toBeGreaterThanOrEqual(rep.start - 1);
        expect(rc.at!).toBeLessThanOrEqual(rep.end + 0.5);
      });
    }
    const tip = r.checks.find((c) => c.id === 'dip_torso')!.perRep[2];
    expect(tip.status).toBe('warn');
    expect(tip.ref!).toBeLessThan(tip.at!);
    // the dip is read near the bottom of the rep, lockout and bar position near the top
    const T = repTimes(r.reps[2], 'ohp');
    const dip = r.checks.find((c) => c.id === 'dip_depth')!.perRep[2].at!;
    const lock = r.checks.find((c) => c.id === 'lockout')!.perRep[2].at!;
    expect(Math.abs(dip - T.upStart)).toBeLessThan(0.45);
    expect(Math.abs(lock - T.top)).toBeLessThan(0.5);
  });

  it('the replay shows a flagged reading from just before it to a second after, then drops it', () => {
    const r = ohp([{ ascentSec: 0.9 }, { ascentSec: 0.7, dipKneeDeg: 135 }, { ascentSec: 1.1 }]);
    const marks = marksOf(r);
    const fault = marks.find((m) => m.id === 'leg_drive' && m.rep === 2)!;
    expect(fault.status).toBe('fault');
    expect(fault.exact).toBe(true);
    expect(marksAt(marks, fault.at).map((m) => m.id)).toContain('leg_drive');
    expect(marksAt(marks, fault.at + 0.9).map((m) => m.id)).toContain('leg_drive');
    expect(marksAt(marks, fault.at + 1.2).map((m) => m.id)).not.toContain('leg_drive');
    expect(marksAt(marks, fault.at - 0.5).map((m) => m.id)).not.toContain('leg_drive');
    // good readings stay off the body during playback (the card's dots carry them)
    expect(marksAt(marks, fault.at).every((m) => m.status !== 'good')).toBe(true);
  });

  it('the stills are taken where the worst rep went wrong', () => {
    const r = ohp([{ ascentSec: 0.9 }, { ascentSec: 0.7, dipKneeDeg: 135 }, { ascentSec: 1.1 }]);
    const fault = marksOf(r).find((m) => m.id === 'leg_drive' && m.rep === 2)!;
    expect(r.keyMoments[0].label).toMatch(/^Rep 2 · /);
    expect(r.keyMoments[0].t).toBeCloseTo(fault.at, 5);
    expect(marksForStill(marksOf(r), r.keyMoments[0].t).map((m) => m.id)).toContain('leg_drive');
    expect(r.keyMoments.length).toBeLessThanOrEqual(4);
    // stills never sit on top of each other
    const ts = r.keyMoments.map((k) => k.t).sort((a, b) => a - b);
    ts.slice(1).forEach((t, k) => expect(t - ts[k]).toBeGreaterThan(0.35));
  });

  it('a clean set keeps the worst, best and last rep bottoms', () => {
    const r = analyze(squat([1.0, 1.1, 1.2, 1.3].map((ascentSec) => ({ ascentSec })), { view: 'side', noisePx: 1 }).track, 'back_squat', { heightCm: 178 });
    expect(r.keyMoments.every((k) => / · bottom$/.test(k.label))).toBe(true);
    expect(r.keyMoments.length).toBeGreaterThanOrEqual(1);
  });

  it('older saved checks (no recorded times) fall back to the usual moment, marked as not exact', () => {
    const r = ohp([{ ascentSec: 0.9 }, { ascentSec: 0.7, dipKneeDeg: 135 }, { ascentSec: 1.1 }]);
    const old: FormAnalysis = { ...r, checks: r.checks.map((c) => ({ ...c, perRep: c.perRep.map(({ at: _a, ref: _r, ...rc }) => rc) })) };
    const marks = marksOf(old);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.every((m) => !m.exact)).toBe(true);
    const lock = marks.find((m) => m.id === 'lockout' && m.rep === 1)!;
    expect(lock.at).toBeCloseTo(repTimes(r.reps[0], 'ohp').top, 5);
    expect(keyMomentsOf(old).length).toBeGreaterThan(0);
  });

  it('the replay card lists a rep worst first, without unmeasured or note rows', () => {
    const r = ohp([{ ascentSec: 0.9 }, { ascentSec: 0.7, dipKneeDeg: 135 }, { ascentSec: 1.1 }]);
    const dots = repDots(r.checks, 2);
    expect(dots[0]).toBe('fault');
    expect(dots).not.toContain('not_visible');
    expect(dots).not.toContain('note');
  });
});
