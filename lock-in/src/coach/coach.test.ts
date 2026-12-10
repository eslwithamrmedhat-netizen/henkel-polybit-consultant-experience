import { describe, expect, it } from 'vitest';
import { generateLocally } from './engine';
import { buildProgram, normaliseSplit, sanitiseBlueprint } from './expand';
import type { CoachAnswers, Equipment, GeneratedPlan, Level, Style } from './types';

const STYLES: Style[] = ['hypertrophy', 'strength', 'calisthenics', 'crossfit', 'hybrid', 'running', 'combat', 'sport', 'fatloss', 'mobility'];
const KIT: Equipment[] = ['full_gym', 'home_gym', 'dumbbells', 'bodyweight', 'park', 'box'];
const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];

const base: CoachAnswers = {
  style: 'hypertrophy',
  goal: 'Build muscle',
  level: 'intermediate',
  days: 4,
  minutes: 60,
  preferredDays: [],
  equipment: 'full_gym',
  weeks: 8,
  limits: [],
  limitNote: '',
  otherSports: '',
  prompt: '',
};

function check(a: CoachAnswers) {
  const { program } = buildProgram(generateLocally(a), a.days, a.weeks, 'gtest');
  expect(program.totalWeeks).toBe(a.weeks);
  const weeks = program.blocks.flatMap((b) => b.weeks);
  expect(weeks.map((w) => w.number)).toEqual(Array.from({ length: a.weeks }, (_, i) => i + 1));
  const ids = new Set<string>();
  for (const w of weeks) {
    expect(w.days).toHaveLength(7);
    const training = w.days.filter((d) => d.sessions.length);
    expect(training).toHaveLength(Math.max(2, Math.min(6, a.days)));
    for (const d of training)
      for (const s of d.sessions) {
        expect(ids.has(s.id)).toBe(false);
        ids.add(s.id);
        expect(s.sections.length + (s.workout ? 1 : 0)).toBeGreaterThan(0);
        for (const sec of s.sections)
          for (const e of sec.exercises) {
            expect(ids.has(e.id)).toBe(false);
            ids.add(e.id);
            expect(e.sets).toBeGreaterThanOrEqual(1);
            expect(e.name.length).toBeGreaterThan(2);
          }
      }
  }
  return program;
}

describe('on-device engine', () => {
  it('builds a valid program for every style × equipment × level', () => {
    for (const style of STYLES) for (const equipment of KIT) for (const level of LEVELS) check({ ...base, style, equipment, level });
  });

  it('handles every day count and program length', () => {
    for (const style of STYLES) for (const days of [2, 3, 4, 5, 6]) for (const weeks of [4, 6, 8, 12]) check({ ...base, style, days, weeks });
  });

  it('respects preferred days', () => {
    const p = check({ ...base, days: 3, preferredDays: ['TUE', 'THU', 'SAT'] });
    const codes = p.blocks[0].weeks[0].days.filter((d) => d.sessions.length).map((d) => d.code);
    expect(codes).toEqual(['TUE', 'THU', 'SAT']);
  });

  it('avoids exercises that clash with injuries', () => {
    const p = check({ ...base, style: 'strength', limits: ['lower_back', 'knee'] });
    const names = p.blocks.flatMap((b) => b.weeks).flatMap((w) => w.days).flatMap((d) => d.sessions).flatMap((s) => s.sections).flatMap((x) => x.exercises).map((e) => e.name);
    expect(names).not.toContain('Back squat');
    expect(names).not.toContain('Conventional deadlift');
  });

  it('deloads at the end of each phase', () => {
    const p = check({ ...base, weeks: 8 });
    const deloads = p.blocks.flatMap((b) => b.weeks).filter((w) => w.deload).map((w) => w.number);
    expect(deloads).toEqual([4, 8]);
    const w3 = p.blocks[0].weeks[2].days.find((d) => d.sessions.length)!.sessions[0].sections[0].exercises[0];
    const w4 = p.blocks[0].weeks[3].days.find((d) => d.sessions.length)!.sessions[0].sections[0].exercises[0];
    expect(w4.sets!).toBeLessThan(w3.sets!);
  });
});

describe('expander hardening (model output is untrusted)', () => {
  it('fixes a split with the wrong number of training days', () => {
    const split = normaliseSplit(
      [
        { day: 'MON', title: 'A', focus: 'FULL' },
        { day: 'MON', title: 'dup', focus: 'FULL' },
        { day: 'TUE', title: 'B', focus: 'FULL' },
        { day: 'WED', title: 'C', focus: 'FULL' },
        { day: 'THU', title: 'D', focus: 'FULL' },
        { day: 'FRI', title: 'E', focus: 'FULL' },
      ],
      3,
    );
    expect(split.map((d) => d.day)).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
    expect(split.filter((d) => d.focus !== 'OFF')).toHaveLength(3);
    expect(normaliseSplit([], 4).filter((d) => d.focus !== 'OFF')).toHaveLength(4);
  });

  it('makes phase weeks add up to the program length', () => {
    const plan = generateLocally(base);
    const b = sanitiseBlueprint({ ...plan.blueprint, phases: [{ ...plan.blueprint.phases[0], weeks: 9 }, { ...plan.blueprint.phases[0], weeks: 9 }] }, 4, 8);
    expect(b.phases.reduce((a, p) => a + p.weeks, 0)).toBe(8);
  });

  it('survives garbage from the model', () => {
    const junk = {
      blueprint: { name: '', split: null, phases: [{ weeks: -3 }], principles: [{}] },
      phases: [{ days: [{ day: 'XYZ', blocks: [{ exercises: [{ name: 'Squat', sets: 999, log: 'nope' }, { name: '' }] }] }], weeks: null }],
      source: 'ai',
    } as unknown as GeneratedPlan;
    const { program } = buildProgram(junk, 3, 4, 'gjunk');
    expect(program.totalWeeks).toBe(4);
    const sessions = program.blocks.flatMap((b) => b.weeks).flatMap((w) => w.days).flatMap((d) => d.sessions);
    expect(sessions.length).toBe(12);
    for (const s of sessions) for (const sec of s.sections) for (const e of sec.exercises) expect(e.sets).toBeLessThanOrEqual(10);
  });
});
