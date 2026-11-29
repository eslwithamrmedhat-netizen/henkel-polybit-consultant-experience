import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { checkExercise, checkSources } from './validation';
import { allExercises, ALL_SESSIONS, PROGRAM } from './program';

const pdfText = readFileSync(path.resolve(__dirname, '../../source/block1-pdf.txt'), 'utf8');

describe('Block 1 program integrity', () => {
  it('every verbatim source string exists in the PDF text', () => {
    const failed = checkSources(pdfText).filter((c) => !c.ok);
    expect(failed).toEqual([]);
  });

  it('every structured exercise field is traceable to its source line', () => {
    const failed = allExercises()
      .map(({ exercise }) => ({ id: exercise.id, bad: checkExercise(exercise).filter((c) => !c.ok) }))
      .filter((r) => r.bad.length);
    expect(failed).toEqual([]);
  });

  it('has 4 loaded weeks and 12 locked weeks', () => {
    const loaded = PROGRAM.blocks.flatMap((b) => b.weeks).length;
    expect(loaded).toBe(4);
    expect(PROGRAM.blocks.filter((b) => b.status === 'locked').flatMap((b) => b.weekNumbers)).toHaveLength(12);
  });

  it('each week has 4 lifts, 2 nights and 1 long day', () => {
    for (const w of PROGRAM.blocks[0].weeks) {
      const s = ALL_SESSIONS.filter((x) => x.week.number === w.number).map((x) => x.session.kind);
      expect(s.filter((k) => k === 'lift')).toHaveLength(4);
      expect(s.filter((k) => k === 'night')).toHaveLength(2);
      expect(s.filter((k) => k === 'long')).toHaveLength(1);
    }
  });

  it('has unique ids', () => {
    const ids = allExercises().map((e) => e.exercise.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contains no direct arm work and no bike', () => {
    const names = allExercises().map((e) => e.exercise.name.toLowerCase());
    for (const banned of ['curl', 'pushdown', 'skull', 'tricep extension', 'bike']) {
      expect(names.some((n) => n.includes(banned))).toBe(false);
    }
  });

  it('has exactly three week-4 re-tests', () => {
    const r = ALL_SESSIONS.filter((x) => x.session.retest).map((x) => x.session.retest);
    expect(r.sort()).toEqual(['engine', 'overhead', 'quad']);
  });
});
