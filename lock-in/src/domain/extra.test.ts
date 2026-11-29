import { describe, expect, it } from 'vitest';
import { initialState, type ExtraActivity, type LockInState, type SessionLog } from '@/store/store';
import { calcActivity, dayLoad, guidanceFor, loadSignal } from './extra';
import { totalXp } from './metrics';
import { combineReadiness } from './devices';

const st = (extra: Partial<LockInState> = {}): LockInState => ({
  ...initialState,
  ...extra,
  settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30' },
});
const act = (p: Partial<ExtraActivity>): ExtraActivity => ({ id: 'a', sport: 'football', kind: 'match', minutes: 90, rpe: 8, timing: 'separate', source: 'manual', ...p });
const done = (date: string): SessionLog => ({ status: 'complete', date, warmup: { __done: true }, exercises: {}, elapsedSec: 2400 });

describe('extra sport calculations', () => {
  it('session-RPE load and net energy for a football match', () => {
    const c = calcActivity(act({}), 80);
    expect(c.load).toBe(720); // 90 min × RPE 8
    expect(c.kcal).toBe(1080); // (10 − 1) MET × 80 kg × 1.5 h
    expect(c.kcalSource).toBe('estimate');
    expect(c.hard).toBe(true);
  });

  it('uses the watch’s calories when Apple Health has them', () => {
    const c = calcActivity(act({ sport: 'kickboxing', kind: 'pads', minutes: 60, rpe: 7, deviceKcal: 612 }), 80);
    expect(c.kcal).toBe(610);
    expect(c.kcalSource).toBe('device');
  });

  it('adds extra load to the day without touching XP', () => {
    const base = st({ sessions: { 'w1-tue-am': done('2026-12-01') } });
    const withFootball = { ...base, extras: { '2026-12-01': [act({})] } };
    expect(dayLoad(withFootball, '2026-12-01').extra).toBe(720);
    expect(dayLoad(withFootball, '2026-12-01').program).toBe(280); // 40 min × est. RPE 7
    expect(totalXp(withFootball)).toBe(totalXp(base));
  });

  it('flags football on a lower day using the program’s own recovery rule', () => {
    const g = guidanceFor(st(), '2026-12-01', act({ kind: 'casual', rpe: 6, minutes: 60 })); // W1 Tue — Lower Hinge
    expect(g.some((x) => x.level === 'caution' && x.text.includes('clean night’s recovery'))).toBe(true);
  });

  it('warns before a re-test and in deload week', () => {
    const g = guidanceFor(st(), '2026-12-23', act({})); // W4 Wed — quad re-test is Thursday
    expect(g.some((x) => x.text.includes('QUAD re-test'))).toBe(true);
    expect(g.some((x) => x.text.startsWith('Deload week'))).toBe(true);
  });

  it('a hard session yesterday lowers GREEN to YELLOW, never to RED', () => {
    const s = st({ extras: { '2026-12-01': [act({})] } });
    const sig = loadSignal(s, '2026-12-02');
    expect(sig?.reasons[0]).toContain('match football');
    expect(combineReadiness('GREEN', { zone: 'YELLOW', reasons: sig!.reasons })).toBe('YELLOW');
  });
});
