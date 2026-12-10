import { describe, expect, it } from 'vitest';
import { sc, sentence } from './case';

describe('sentence case', () => {
  it.each([
    ['START SESSION', 'Start session'],
    ['UPPER · PULL', 'Upper · Pull'],
    ['UPPER · Push', 'Upper · Push'],
    ['WED 9 DEC', 'Wed 9 Dec'],
    ['LOCK IN · Wed 9 Dec', 'Lock In · Wed 9 Dec'],
    ['72.5 KG', '72.5 kg'],
    ['KG', 'kg'],
    ['REST 2:00 MIN', 'Rest 2:00 min'],
    ['AI COACH', 'AI coach'],
    ['YOUR PRs', 'Your PRs'],
    ['EXPORT PDF', 'Export PDF'],
    ['WHAT’S THE GOAL?', 'What’s the goal?'],
    ['A1 DB BENCH', 'A1 DB bench'],
    ['DO A ROUND', 'Do a round'],
    ['A ROUND', 'A round'],
    ['MAY 4', 'May 4'],
    ['YOU MAY REST', 'You may rest'],
    ['WEEK 2 · DAY 3', 'Week 2 · Day 3'],
    ['RPE 8 · TEMPO 32X1', 'RPE 8 · Tempo 32X1'],
    ['CONNECT APPLE HEALTH', 'Connect Apple Health'],
    ['Already sentence case.', 'Already sentence case.'],
    ['NO DATA YET', 'No data yet'],
    ['WARM-UP', 'Warm-up'],
    ['CONTENDER · 3/7 EARNED', 'Contender · 3/7 earned'],
    ['12 SETS DONE', '12 sets done'],
  ])('%s', (a, b) => {
    expect(sentence(a)).toBe(b);
  });
  it('is idempotent and passes non-strings', () => {
    expect(sentence(sentence('UPPER · PULL · 40 MIN'))).toBe(sentence('UPPER · PULL · 40 MIN'));
    expect(sc(5)).toBe(5);
    expect(sc(null)).toBe(null);
  });
});
