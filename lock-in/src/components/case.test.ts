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
    ['HIT A 1RM · 2K ROW', 'Hit a 1RM · 2K row'],
    ['GHD SIT-UP + TRX ROW', 'GHD sit-up + TRX row'],
    ['SKI / ROW BATTLE: 14 × 1:00, 30s transition (21 min).', 'Ski / row battle: 14 × 1:00, 30s transition (21 min).'],
    ['Warm-up: hip length. THE HUNDREDS: FOR TIME, cap 50.', 'Warm-up: hip length. The hundreds: For time, cap 50.'],
    ['Night session · Machine-led · ~30 MIN (8 skill)', 'Night session · Machine-led · ~30 min (8 skill)'],
    ['LOCK IN Sync', 'Lock In Sync'],
    ['Upper — Pull + machines — SKI / ROW BATTLE not logged yet.', 'Upper — Pull + machines — Ski / row battle not logged yet.'],
    ['Lower body with FOR TIME finisher', 'Lower body with for time finisher'],
  ])('%s', (a, b) => {
    expect(sentence(a)).toBe(b);
  });
  it.each([
    "I felt strong. Did HIIT at Gold's Gym, iPhone died",
    'Felt GREAT today',
    'Squat with JOHN',
    'Do it, NOT more',
    'I think you should keep RPE at 8 and I would add a PR attempt.',
    'Hit a 1RM, then EMOM 10',
    'Amr',
    'e.g. 82.5 kg',
    'name@example.com',
    'https://x.com/ABC',
  ])('leaves written text alone: %s', (a) => {
    expect(sentence(a)).toBe(a);
  });
  it('is idempotent and passes non-strings', () => {
    expect(sentence(sentence('UPPER · PULL · 40 MIN'))).toBe(sentence('UPPER · PULL · 40 MIN'));
    expect(sc(5)).toBe(5);
    expect(sc(null)).toBe(null);
  });
});
