import { describe, expect, it } from 'vitest';
import { ALL_SESSIONS, PROGRAM } from '@/program/program';
import { movementFor, movementsIn } from './videoMatch';
import { LABELS, VIDEOS } from './videos';

/** Workout lines that name no movement to demonstrate (running, structure, rest). */
const NO_MOVEMENT = /^(5 rounds:|then: 20 min easy ski \/ walk)/i;

describe('a real video for every movement in the personal build', () => {
  const blocks = PROGRAM.blocks.filter((b) => b.weeks.length);

  it('has the build loaded', () => expect(ALL_SESSIONS.length).toBe(28));

  it('every exercise, warm-up drill and skill names a movement that has a video', () => {
    const names = new Set<string>();
    for (const b of blocks) for (const t of b.warmupTracks) for (const i of t.items) names.add(i.name);
    for (const { session: s } of ALL_SESSIONS) {
      for (const x of s.warmup.extras) names.add(x.name);
      for (const sec of s.sections) for (const e of sec.exercises) names.add(e.name);
      if (s.skill) names.add(s.skill.name);
    }
    const missing = [...names].filter((n) => {
      const id = movementFor(n);
      return !id || !VIDEOS[id];
    });
    expect(missing).toEqual([]);
  });

  it('every workout line links each movement it names', () => {
    const lines = new Set(ALL_SESSIONS.flatMap(({ session: s }) => s.workout?.lines ?? []));
    const bare = [...lines].filter((l) => !NO_MOVEMENT.test(l) && movementsIn(l).length === 0);
    expect(bare).toEqual([]);
    for (const l of lines) for (const id of movementsIn(l)) expect(VIDEOS[id], `${id} in "${l}"`).toBeTruthy();
  });

  it('picks the specific movement, not a look-alike', () => {
    expect(movementFor('Half-Kneeling SA Lat Pulldown')).toBe('sa-lat-pulldown');
    expect(movementFor('Straight-Arm Pulldown')).toBe('straight-arm-pulldown');
    expect(movementFor('Single-Leg Glute Bridge')).toBe('single-leg-glute-bridge');
    expect(movementFor('Cable Abductor')).toBe('cable-abduction');
    expect(movementFor('Copenhagen Plank')).toBe('copenhagen-plank');
    expect(movementFor('Hang Power Clean')).toBe('hang-power-clean');
    expect(movementFor('Power Clean (from floor)')).toBe('power-clean');
    expect(movementFor('Weighted 45° Back Extension')).toBe('back-extension');
    expect(movementsIn('10m Handstand Walk (sub: 3 wall-facing shoulder taps/side)')).toEqual(['handstand-walk', 'shoulder-taps']);
    expect(movementsIn('12 Chest-to-Bar Pull-Up')).toEqual(['chest-to-bar']);
  });

  it('stores only well-formed ids, each with a label', () => {
    for (const [id, v] of Object.entries(VIDEOS)) {
      expect(v.v).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(LABELS[id]).toBeTruthy();
    }
  });
});
