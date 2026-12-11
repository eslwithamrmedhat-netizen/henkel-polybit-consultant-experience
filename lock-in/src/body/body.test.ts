import { describe, expect, it } from 'vitest';
import { initialState, type LockInState, type SessionLog } from '@/store/store';
import { ALL_SESSIONS } from '@/program/program';
import { BODY } from './outlines';
import { MUSCLES, MUSCLE_SLUGS, NOT_COUNTED, isMuscle, muscleForSlug } from './muscles';
import { musclesForExercise, musclesForName } from './exerciseMuscles';
import { doneSets, muscleVolume, recentlyHit, volumeLevel } from './volume';
import { readFileSync } from 'node:fs';
import { creditBlocks } from '@/features/more/Credits';

const allSlugs = new Set(
  (['male', 'female'] as const).flatMap((g) => (['front', 'back'] as const).flatMap((s) => BODY[g][s].parts.map((p) => p.slug))),
);

describe('muscle vocabulary', () => {
  it('every muscle lights up at least one shape on every figure', () => {
    for (const g of ['male', 'female'] as const) {
      const slugs = new Set([...BODY[g].front.parts, ...BODY[g].back.parts].map((p) => p.slug));
      for (const m of MUSCLES) expect(MUSCLE_SLUGS[m].some((s) => slugs.has(s)), `${g} ${m}`).toBe(true);
    }
  });

  it('every outline shape is either a muscle or listed as not counted', () => {
    for (const s of allSlugs) expect(!!muscleForSlug(s) || NOT_COUNTED.includes(s), s).toBe(true);
  });

  it('every library row uses the same muscle keys', async () => {
    const { ROWS } = await import('@/library/rows');
    expect(ROWS.length).toBeGreaterThan(1300);
    for (const [, name, , , primary, secondary] of ROWS) {
      if (primary) expect(isMuscle(primary), name).toBe(true);
      for (const m of secondary) expect(isMuscle(m), name).toBe(true);
    }
  });

  it('library rows carry text only, no media', async () => {
    const { ROWS } = await import('@/library/rows');
    expect(JSON.stringify(ROWS)).not.toMatch(/\.(gif|jpe?g|png|mp4)\b|gymvisual/i);
  });
});

describe('exercise names to muscles', () => {
  const table: [string, string][] = [
    ['Front Squat', 'quads+glutes / adductors'],
    ['Deadlift', 'glutes+hamstrings+lower-back / quads+traps+forearms'],
    ['DB Romanian Deadlift', 'hamstrings+glutes / lower-back'],
    ['Rear-Delt Fly', 'shoulders+upper-back / traps'],
    ['Low-to-High Cable Fly', 'chest / shoulders'],
    ['Copenhagen Plank', 'adductors / '],
    ['Cable Abductor', 'glutes / '],
    ['Weighted Pull-Up', 'upper-back / biceps+forearms'],
    ['Chest-Supported DB Row', 'upper-back / biceps+shoulders'],
    ['Seated Neutral-Grip DB Press', 'shoulders+triceps / chest+traps'],
    ['Incline DB Bench Press', 'chest+triceps / shoulders'],
    ['Hang Power Clean', 'glutes+hamstrings+traps / quads+shoulders'],
    ['Dead Hang', 'forearms / upper-back'],
    ['Seated leg curl', 'hamstrings / calves'],
    ['Hammer curl', 'biceps / forearms'],
    ['Cable glute kickback', 'glutes / hamstrings'],
    ['Dumbbell kickback', 'triceps / '],
    ['Muscle-up progression: high pull-up + transition drill', 'upper-back / biceps+triceps'],
    ['Pike push-up', 'shoulders+triceps / traps'],
  ];
  it.each(table)('%s → %s', (name, want) => {
    const h = musclesForName(name)!;
    expect(`${h.primary.join('+')} / ${h.secondary.join('+')}`).toBe(want);
  });

  it('leaves names it cannot place unmapped instead of guessing', () => {
    for (const n of ['FOUR-WAY', 'THE YARD', 'Rowing stroke rate', 'Double-Unders', 'DELOAD', 'Bear crawl', 'Sled push']) {
      expect(musclesForName(n), n).toBeUndefined();
    }
  });

  it('keeps conditioning and ambiguous names off the map', () => {
    for (const n of ['Jump rope', 'Row 500 m', 'Easy row', 'Assault bike', 'Hamstring stretch', 'Kickback', 'Cable kickback']) {
      expect(musclesForName(n), n).toBeUndefined();
    }
    expect(musclesForName('Donkey kickback')?.primary).toEqual(['glutes']);
    expect(musclesForName('Triceps kickback')?.primary).toEqual(['triceps']);
  });

  it('fixes names that share a word with something else', () => {
    const p = (n: string) => musclesForName(n)?.primary.join('+');
    expect(p('Reverse fly')).toBe('shoulders+upper-back');
    expect(p('Wrist curl')).toBe('forearms');
    expect(p('Curl-up')).toBe('abs');
    expect(p('Upright row')).toBe('shoulders+traps');
    expect(p('Sled calf press on leg press')).toBe('calves');
    expect(p('Straight-arm pulldown')).toBe('upper-back');
  });

  it('agrees with the exercise library on the main muscle for most named lifts', async () => {
    const { ROWS } = await import('@/library/rows');
    let placed = 0;
    let agree = 0;
    for (const [, name, , , primary] of ROWS) {
      const h = musclesForName(name);
      if (!h || !primary) continue;
      placed++;
      if (h.primary.includes(primary as never)) agree++;
    }
    // The ~5% left are judgement calls: the dataset files Olympic lifts, planches and Pallof presses
    // under one muscle; the rules name the muscles that move the weight.
    expect(placed).toBeGreaterThan(850);
    expect(agree / placed).toBeGreaterThan(0.93);
  });

  it('places every exercise the offline coach can write the same way every time', () => {
    const names = [...readFileSync('src/coach/engine.ts', 'utf8').matchAll(/\bm\('([^']+)'/g)].map((m) => m[1]);
    const table = Object.fromEntries(
      [...new Set(names)].sort().map((n) => {
        const h = musclesForName(n);
        return [n, h ? `${h.primary.join('+')} / ${h.secondary.join('+')}` : '—'];
      }),
    );
    expect(table).toMatchSnapshot();
  });

  it('only counts strength log types', () => {
    expect(musclesForExercise({ name: 'Broad Jump', log: 'distance' })).toBeUndefined();
    expect(musclesForExercise({ name: 'Dead Bug', log: 'check' })).toBeUndefined();
    expect(musclesForExercise({ name: 'Push-Up', log: 'reps' })?.primary).toEqual(['chest', 'triceps']);
  });

  it('places every strength exercise in the built-in program', () => {
    const missing = ALL_SESSIONS.flatMap((r) => r.session.sections.flatMap((s) => s.exercises))
      .filter((e) => ['lift', 'load', 'reps', 'hold'].includes(e.log) && !musclesForExercise(e))
      .map((e) => e.name);
    expect([...new Set(missing)]).toEqual([]);
  });
});

describe('sets per muscle', () => {
  const ref = ALL_SESSIONS.find((r) => r.session.sections.some((s) => s.exercises.some((e) => e.name === 'Front Squat')))!;
  const squat = ref.session.sections.flatMap((s) => s.exercises).find((e) => e.name === 'Front Squat')!;
  const state = (date: string, sets: SessionLog['exercises'][string]['sets']): LockInState => ({
    ...initialState,
    settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30', devDate: '2026-12-10' },
    sessions: { [ref.session.id]: { status: 'complete', date, warmup: {}, exercises: { [squat.id]: { sets } } } },
  });

  it('counts ticked sets: full for main muscles, half for helpers', () => {
    const v = muscleVolume(
      state('2026-12-09', [{ load: '80', reps: '5', done: true }, { done: true }, { load: '80', reps: '5', done: false }, { load: '85' }, { done: true }]),
      '2026-12-04',
      '2026-12-10',
    );
    expect(v.sets.quads).toBe(3);
    expect(v.sets.glutes).toBe(3);
    expect(v.sets.adductors).toBe(1.5);
    expect(v.sets.chest).toBe(0);
    expect(v.sessions).toBe(1);
    expect(v.lastHit.quads).toBe('2026-12-09');
    expect(recentlyHit(v, '2026-12-10')).toEqual(['glutes', 'quads']);
    expect(recentlyHit(v, '2026-12-12')).toEqual([]);
  });

  it('only counts typed-in numbers when the log has no ticks at all (older or imported data)', () => {
    expect(doneSets([{ load: '80', reps: '5' }, { reps: '5' }, {}])).toBe(2);
    expect(doneSets([{ load: '80', reps: '5' }, { done: false, reps: '5' }])).toBe(0);
    expect(doneSets([{ distance: '2.5' }])).toBe(1);
    expect(doneSets()).toBe(0);
  });

  it('ignores sessions outside the window', () => {
    const v = muscleVolume(state('2026-12-01', [{ done: true }]), '2026-12-04', '2026-12-10');
    expect(v.sets.quads).toBe(0);
    expect(v.sessions).toBe(0);
  });

  it('bands the shade by weekly sets', () => {
    expect([0, 1, 5.5, 6, 11.5, 12, 20].map(volumeLevel)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

describe('credits screen', () => {
  it('shows each licence in full, without repo paths or markdown', () => {
    const text = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    const blocks = creditBlocks(text);
    expect(blocks.filter((b) => b.heading).map((b) => b.heading)).toEqual([
      'MuscleMap: body outlines',
      'exercises-dataset: exercise text',
      'PHQ-2 and GAD-2',
      'Liquid Glass: glass buttons, tabs and slide to confirm',
      'UI SDK: behaviour of the glass tabs and buttons',
      'Open-Meteo: weather on the welcome page',
      'Model Context Protocol SDK: tests only',
    ]);
    const body = blocks.map((b) => b.body ?? '').join('\n');
    expect(body).not.toMatch(/src\/|scripts\/|`|^#/m);
    expect(body).toContain('Copyright (c) 2026 Melih Colpan');
    expect(body).toContain('Copyright (c) 2026 Hasan Emir Yıldırım');
    expect(body).toContain('Copyright (c) bilalgursen');
    expect(body).toContain('Copyright 2026 Vercel, Inc.');
    expect(body.match(/THE SOFTWARE IS PROVIDED "AS IS"/g)).toHaveLength(3);
    expect(body).toContain('Apache License');
  });
});

describe('session figure', () => {
  it('lists main muscles and helpers for a planned session', async () => {
    const { sessionMuscles } = await import('./volume');
    const ref = ALL_SESSIONS.find((r) => r.session.sections.some((s) => s.exercises.some((e) => e.name === 'Front Squat')))!;
    const m = sessionMuscles(ref.session);
    expect(m.main).toContain('quads');
    expect(m.helpers.every((h) => !m.main.includes(h))).toBe(true);
  });
});
