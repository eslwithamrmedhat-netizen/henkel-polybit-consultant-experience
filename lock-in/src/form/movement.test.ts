import { describe, expect, it } from 'vitest';
import { analyzeMovement } from './movement';
import { kickClip } from './synthetic';


describe('technique check for any sport', () => {
  it('finds each kick, the kicking foot and the rhythm', () => {
    const a = analyzeMovement(kickClip([1, 2.2, 3.4, 4.6, 5.8]), { heightCm: 178 });
    expect(a.actions.length).toBe(5);
    expect(a.actions.every((x) => x.limb === 'right foot')).toBe(true);
    expect(a.limbShare['right foot']).toBe(100);
    expect(a.rhythm.gapSec).toBeCloseTo(1.2, 1);
    expect(a.rhythm.evennessPct).toBeGreaterThan(90);
    for (const [k, x] of a.actions.entries()) expect(x.t).toBeGreaterThan([1, 2.2, 3.4, 4.6, 5.8][k]);
    expect(a.speed.bestMs).toBeGreaterThan(3);
    expect(a.keyMoments.length).toBeGreaterThan(0);
    expect(a.confidence.level).not.toBe('low');
  });

  it('a still clip has no actions and says so, and nothing is graded', () => {
    const a = analyzeMovement(kickClip([]));
    expect(a.actions).toEqual([]);
    expect(a.confidence.notes.join(' ')).toMatch(/No fast hand or foot action/);
    expect('grade' in a).toBe(false);
  });

  it('notes that 30 fps clips read peak speed low', () => {
    const a = analyzeMovement(kickClip([1, 2.5], 30, 4));
    expect(a.actions.length).toBe(2);
    expect(a.confidence.notes.join(' ')).toMatch(/30 frames a second/);
  });
});

describe('technique replay count', async () => {
  const { movementCallouts } = await import('./hud');
  it('counts each action at peak speed and marks the fastest and the last', () => {
    const a = analyzeMovement(kickClip([0.8, 2, 3.2, 4.4, 5.6]), { heightCm: 178 });
    const c = movementCallouts(a);
    expect(c).toHaveLength(5);
    expect(c[0].text.startsWith('One.')).toBe(true);
    expect(c[4].text.endsWith('Done.')).toBe(true);
    expect(c.filter((x) => x.text.includes('Fastest.'))).toHaveLength(1);
    c.forEach((x, k) => expect(x.t).toBe(a.actions[k].t));
  });
});
