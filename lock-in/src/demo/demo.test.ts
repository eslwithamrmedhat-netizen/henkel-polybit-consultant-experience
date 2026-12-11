import { describe, expect, it } from 'vitest';
import { frameAt, keyPose, place, pointY, type Pattern } from './animate';
import { allPatterns, demoFor, demoKey } from './match';
import { NAMES } from './names.fixture';
import { BODY, allPoints, len, solve, sub, type Joints } from './rig';

const PATTERNS = allPatterns();
const frames = (p: Pattern, n = 24) => Array.from({ length: n }, (_, i) => frameAt(p, (i / n) * p.secs).joints);
const usesLift = (p: Pattern) => p.keys.some((k) => k.lift || k.fwd);

describe('movement demos', () => {
  it('has a broad library', () => {
    expect(PATTERNS.length).toBeGreaterThan(70);
  });

  it('keeps every limb its own length in every frame', () => {
    for (const p of PATTERNS)
      for (const j of frames(p)) {
        for (const i of [0, 1]) {
          expect(len(sub(j.knee[i], j.hip[i])), p.id).toBeCloseTo(BODY.thigh, 6);
          expect(len(sub(j.ankle[i], j.knee[i])), p.id).toBeCloseTo(BODY.shin, 6);
          expect(len(sub(j.elbow[i], j.shoulder[i])), p.id).toBeCloseTo(BODY.upperArm, 6);
          expect(len(sub(j.wrist[i], j.elbow[i])), p.id).toBeCloseTo(BODY.forearm, 6);
        }
        expect(
          allPoints(j).every((v) => v.every(Number.isFinite)),
          p.id,
        ).toBe(true);
      }
  });

  it('never puts the body through the floor', () => {
    const bad: string[] = [];
    for (const p of PATTERNS) {
      const low = Math.min(...frames(p).flatMap((j) => allPoints(j).map((v) => v[1])));
      if (low < -0.02) bad.push(`${p.id} ${low.toFixed(3)}`);
    }
    expect(bad).toEqual([]);
  });

  it('meets every pin: hands on the floor or bar, feet and knees down', () => {
    const bad: string[] = [];
    for (const p of PATTERNS)
      for (const k of p.keys)
        for (const [pt, y] of k.pin ?? []) {
          const got = pointY(place(solve(keyPose(k, p)), p.contact), pt);
          if (Math.abs(got - y) > 0.02) bad.push(`${p.id} t=${k.t} ${pt} ${got.toFixed(3)} ≠ ${y}`);
        }
    expect(bad).toEqual([]);
  });

  it('keeps both planted feet on the floor without sliding', () => {
    const bad: string[] = [];
    for (const p of PATTERNS) {
      const c = p.contact;
      if (c.kind !== 'ground' || c.slide || (c.on ?? 'feet') !== 'feet' || (c.side ?? 'both') !== 'both' || usesLift(p) || p.id === 'plank.side') continue;
      const fs = frames(p);
      for (const i of [0, 1]) {
        const sole = (j: Joints) => Math.min(j.heel[i][1], j.toe[i][1]);
        const lift = Math.max(...fs.map(sole)) - (c.y ?? 0);
        if (lift > 0.03) bad.push(`${p.id} foot ${i} lifts ${lift.toFixed(3)}`);
        const x = fs.map((j) => j.toe[i][0]),
          z = fs.map((j) => j.toe[i][2]);
        const slide = Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z));
        if (slide > 0.03) bad.push(`${p.id} foot ${i} slides ${slide.toFixed(3)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps a loaded barbell off the floor', () => {
    for (const p of PATTERNS.filter((q) => q.id.startsWith('deadlift.barbell') || q.id.startsWith('clean.')))
      for (const j of frames(p)) expect((j.hand[0][1] + j.hand[1][1]) / 2, p.id).toBeGreaterThan(0.2);
  });

  it('finds a demo for nearly every exercise in the programs, and skips what it cannot show faithfully', () => {
    const missing = NAMES.filter((n) => !demoFor(n));
    expect(missing.sort()).toEqual(
      [
        '90/90 breathing on your back',
        '90/90 hip switch',
        'Adductor',
        'Bear crawl',
        'Cat-cow',
        'Copenhagen Plank',
        'Cossack squat',
        'Couch stretch',
        'Side-lying Y-raise',
        'Sissy squat (assisted)',
        'Thread the needle',
        'Tuck front lever row',
      ].sort(),
    );
  });

  it('matches names to the right movement', () => {
    const id = (n: string) => demoFor(n)?.pattern.id;
    expect(id('Step-up (bench)')).toBe('stepup.none');
    expect(id('Cable rope pushdown')).toBe('triceps.pushdown');
    expect(id('Single-leg dumbbell RDL')).toBe('rdl.dumbbells.single');
    expect(id('Chin-up hold (top)')).toBe('pullup.under.top');
    expect(id('Bench dip')).toBe('dip.bench');
    expect(id('Weighted dip')).toBe('dip.bars');
    expect(id('Incline DB Bench Press')).toBe('press.incline.dumbbells');
    expect(id('Dumbbell leg curl (bench)')).toBe('curl.leg.lying');
    expect(id('Something we have never heard of')).toBeUndefined();
    expect(demoKey('Bird Dog (2s hold)')).toBe('bird dog');
  });
});
