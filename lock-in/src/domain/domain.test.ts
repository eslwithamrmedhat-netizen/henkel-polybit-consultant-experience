import { describe, expect, it } from 'vitest';
import { initialState, type LockInState, type SessionLog } from '@/store/store';
import { fmtTime, parseTime } from './dates';
import { consistency, levelFor, planStreak, prEvents, scoreValue, totalXp, XP } from './metrics';
import { readinessState } from './readiness';
import { moveWarnings, sessionsOn } from './schedule';
import { parseTempo } from './tempo';
import { findSession } from '@/program/program';
import { overheadResult } from './review';

const base = (devDate: string, sessions: Record<string, SessionLog> = {}): LockInState => ({
  ...initialState,
  settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30', devDate },
  sessions,
});
const done = (date: string, extra: Partial<SessionLog> = {}): SessionLog => ({ status: 'complete', date, warmup: { __done: true }, exercises: {}, ...extra });

describe('time parsing', () => {
  it('reads splits with tenths and race times', () => {
    expect(parseTime('1:58.0')).toBeCloseTo(118);
    expect(parseTime('7:18')).toBe(438);
    expect(parseTime('43:26')).toBe(2606);
    expect(parseTime('7.18')).toBe(438);
    expect(fmtTime(2606)).toBe('43:26');
  });
});

describe('tempo coach', () => {
  it('explains 32X1 without altering it', () => {
    const t = parseTempo('32X1')!;
    expect(t.map((p) => p.digit).join('')).toBe('32X1');
    expect(t[0].text).toBe('3 SEC DOWN');
    expect(t[1].text).toBe('2 SEC PAUSE');
    expect(t[2].text).toBe('EXPLODE UP');
    expect(t[3].text).toBe('1 SEC RESET');
  });
});

describe('readiness', () => {
  it('maps to GREEN / YELLOW / RED and illness forces RED', () => {
    expect(readinessState({ sleep: 5, energy: 4, stress: 2, soreness: 2, motivation: 5 })).toBe('GREEN');
    expect(readinessState({ sleep: 3, energy: 3, stress: 3, soreness: 3, motivation: 3 })).toBe('YELLOW');
    expect(readinessState({ sleep: 1, energy: 2, stress: 5, soreness: 5, motivation: 2 })).toBe('RED');
    expect(readinessState({ sleep: 5, energy: 5, stress: 1, soreness: 1, motivation: 5, concern: true })).toBe('RED');
  });
});

describe('plan adherence streak', () => {
  const week1 = {
    'w1-mon-am': done('2026-11-30'),
    'w1-mon-pm': done('2026-11-30'),
    'w1-tue-am': done('2026-12-01'),
    'w1-wed-am': done('2026-12-02'),
    'w1-wed-pm': done('2026-12-02'),
    'w1-thu-am': done('2026-12-03'),
    'w1-sat-am': done('2026-12-05'),
  };
  it('rest days preserve the streak', () => {
    expect(planStreak(base('2026-12-06', week1)).current).toBe(7);
  });
  it('an unfinished today does not break it', () => {
    expect(planStreak(base('2026-12-07', week1)).current).toBe(7);
  });
  it('a missed planned session resets it', () => {
    const s = { ...week1 } as Record<string, SessionLog>;
    delete s['w1-tue-am'];
    expect(planStreak(base('2026-12-06', s)).current).toBe(5); // Wed, Thu, Fri, Sat, Sun
  });
  it('choosing recovery keeps it alive', () => {
    const s = { ...week1, 'w1-tue-am': { status: 'recovery', date: '2026-12-01', warmup: {}, exercises: {} } as SessionLog };
    expect(planStreak(base('2026-12-06', s)).current).toBe(7);
  });
});

describe('XP', () => {
  it('rewards planned work only', () => {
    const s = base('2026-12-01', { 'w1-mon-am': done('2026-11-30'), 'w1-mon-pm': done('2026-11-30', { warmup: {} }) });
    // lift + its warm-up + night (night warm-ups are not rehab tracks)
    expect(totalXp(s)).toBe(XP.lift + XP.mobility + XP.night);
  });
  it('levels', () => {
    expect(levelFor(0).name).toBe('ROOKIE');
    expect(levelFor(13000).name).toBe('LOCKED IN');
  });
});

describe('consistency', () => {
  it('is 100% when everything due is handled', () => {
    const s = base('2026-12-01', { 'w1-mon-am': done('2026-11-30'), 'w1-mon-pm': done('2026-11-30') });
    expect(consistency(s).score).toBe(100);
  });
});

describe('scores', () => {
  it('slowest round is the score', () => {
    const ref = findSession('w1-wed-pm')!;
    const v = scoreValue(ref.session, done('x', { score: { parts: ['3:05', '3:20', '3:10'] } }));
    expect(v?.display).toBe('3:20');
  });
});

describe('PRs', () => {
  it('detects a heavier deadlift as a PR', () => {
    const set = (load: string) => ({ sets: [{ load, reps: '5', done: true }] });
    const s = base('2026-12-09', {
      'w1-tue-am': done('2026-12-01', { exercises: { 'w1-tue-am-A1-0': set('130') } }),
      'w2-tue-am': done('2026-12-08', { exercises: { 'w2-tue-am-A1-0': set('135') } }),
    });
    expect(prEvents(s).find((p) => p.kpi === 'deadlift')?.display).toBe('135 KG × 5');
  });
});

describe('reschedule warnings', () => {
  it('warns when Lower Hinge lands beside Lower Squat', () => {
    const w = moveWarnings(base('2026-11-30'), 'w1-tue-am', '2026-12-02');
    expect(w.some((x) => x.includes('beside') && x.includes('recovery spacing'))).toBe(true);
  });
  it('warns when a night session leaves its upper day', () => {
    const w = moveWarnings(base('2026-11-30'), 'w1-mon-pm', '2026-12-01');
    expect(w.some((x) => x.startsWith('Night sessions sit on upper days'))).toBe(true);
  });
  it('honors overrides in the schedule', () => {
    const s = { ...base('2026-11-30'), reschedule: { 'w1-tue-am': '2026-12-04' } };
    expect(sessionsOn(s, '2026-12-04').map((r) => r.session.id)).toContain('w1-tue-am');
  });
});

describe('overhead re-test', () => {
  it('passes only at 2/10 or less both times', () => {
    const s = (d: number, m: number) => ({ ...base('2026-12-22'), retests: { ...initialState.retests, overhead: { painDuring: d, painMorning: m } } });
    expect(overheadResult(s(2, 2))).toBe('PASS');
    expect(overheadResult(s(2, 3))).toBe('FAIL');
  });
});

describe('device readiness', async () => {
  const { combineReadiness, deviceSnapshot, whoopZone } = await import('./devices');
  it('uses WHOOP recovery bands', () => {
    expect(whoopZone(70)).toBe('GREEN');
    expect(whoopZone(50)).toBe('YELLOW');
    expect(whoopZone(20)).toBe('RED');
  });
  it('a red WHOOP day caps GREEN at YELLOW, never forces RED', () => {
    const snap = deviceSnapshot({ devices: { '2026-12-09': { date: '2026-12-09', whoop: { recovery: 22 } } } }, '2026-12-09');
    expect(snap?.zone).toBe('YELLOW');
    expect(combineReadiness('GREEN', snap)).toBe('YELLOW');
    expect(combineReadiness('RED', snap)).toBe('RED');
  });
  it('flags a resting HR well above the 7-day baseline (Garmin via Apple Health)', () => {
    const devices: Record<string, { date: string; health: { restingHR: number } }> = {};
    for (let i = 1; i <= 7; i++) {
      const d = `2026-12-0${i}`;
      devices[d] = { date: d, health: { restingHR: 52 } };
    }
    devices['2026-12-08'] = { date: '2026-12-08', health: { restingHR: 61 } };
    const snap = deviceSnapshot({ devices }, '2026-12-08');
    expect(snap?.zone).toBe('YELLOW');
    expect(snap?.reasons[0]).toContain('9 above');
  });
});
