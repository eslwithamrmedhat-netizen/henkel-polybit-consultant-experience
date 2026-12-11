import { describe, expect, it } from 'vitest';
import { initialState, type ExtraActivity, type LockInState, type SessionLog } from '@/store/store';
import { activityDef, activityForWorkout, ACTIVITY_CATALOG, calcActivity, dayLoad, guidanceFor, kindOf, loadSignal, myActivities, sportsBase, usualKind, usualSportsOn } from './extra';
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
    expect(sig?.reasons[0]).toContain('football (match)');
    expect(combineReadiness('GREEN', { zone: 'YELLOW', reasons: sig!.reasons })).toBe('YELLOW');
  });
});

describe('any activity', () => {
  it('older saves with kickboxing / football load exactly as before', () => {
    const saved = st({ extras: { '2026-12-01': [act({ sport: 'kickboxing', kind: 'sparring', minutes: 60, rpe: 8 }), act({ id: 'b' })] } });
    expect(kindOf(saved.extras['2026-12-01'][0]).label).toBe('Sparring');
    expect(dayLoad(saved, '2026-12-01').extra).toBe(480 + 720);
    // No activities setting yet: the ones logged before are "yours".
    expect(myActivities(saved).sort()).toEqual(['football', 'kickboxing']);
    expect(Object.keys(sportsBase(saved)).sort()).toEqual(['football', 'kickboxing']);
  });

  it('a new user starts with no activities until they pick some', () => {
    expect(myActivities(st())).toEqual([]);
  });

  it('every catalogue activity has a sensible usual kind and a valid load', () => {
    for (const d of Object.values(ACTIVITY_CATALOG)) {
      const k = usualKind(d);
      expect(d.kinds).toContain(k);
      for (const x of d.kinds) expect(x.met).toBeGreaterThan(1);
      const c = calcActivity(act({ sport: d.id, kind: k.id, minutes: 60, rpe: k.rpe }), 75);
      expect(c.load).toBe(60 * k.rpe);
      expect(c.kcal).toBeGreaterThan(0);
    }
  });

  it('custom activities use their own intensity, and still read after being removed', () => {
    const custom = { id: 'c-hyrox', label: 'Hyrox', intensity: 'vigorous' as const, legs: true };
    const s = { ...st(), settings: { ...st().settings, customActivities: [custom] } };
    const a = act({ sport: 'c-hyrox', label: 'Hyrox', kind: 'normal', minutes: 60, rpe: 7 });
    expect(calcActivity(a, 80, s).kcal).toBe(560); // (8 − 1) × 80 × 1
    expect(guidanceFor(s, '2026-12-01', a).some((g) => g.text.includes('Hyrox stacks leg load'))).toBe(true);
    // Removed later: still has its name and a moderate estimate, never a crash.
    expect(activityDef('c-hyrox', [], 'Hyrox').label).toBe('Hyrox');
    expect(calcActivity(a, 80, st()).kcal).toBe(400);
  });

  it('guidance names the activity, not football or kickboxing', () => {
    const g = guidanceFor(st(), '2026-12-01', act({ sport: 'padel', kind: 'match', minutes: 60, rpe: 7 }));
    const text = g.map((x) => x.text).join(' ');
    expect(text).toContain('Padel stacks leg load');
    expect(text).not.toMatch(/football|kickboxing/i);
    const sig = loadSignal({ ...st(), extras: { '2026-12-01': [act({ sport: 'muay_thai', kind: 'sparring', minutes: 60, rpe: 8 })] } }, '2026-12-02');
    expect(sig?.reasons[0]).toContain('Muay Thai');
  });

  it('matches Apple Health workouts from any app, never lifting', () => {
    expect(activityForWorkout(79)).toBe('pickleball');
    expect(activityForWorkout(41)).toBe('football');
    expect(activityForWorkout(65)).toBe('kickboxing');
    expect(activityForWorkout(31)).toBe('padel');
    expect(activityForWorkout(50)).toBeUndefined(); // traditional strength = the program
    expect(activityForWorkout(20)).toBeUndefined();
    expect(activityForWorkout(2)).toBeUndefined(); // archery: offered, user picks or adds it
  });

  it('usual days work for any activity id', () => {
    const s = { ...st(), settings: { ...st().settings, sports: { padel: { enabled: true, days: [2] }, yoga: { enabled: false, days: [2] } } } };
    expect(usualSportsOn(s, '2026-12-01')).toEqual(['padel']); // Tue
  });
});
