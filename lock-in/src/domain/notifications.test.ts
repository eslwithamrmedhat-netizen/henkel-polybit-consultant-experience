import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATIONS, initialState, type LockInState, type SessionLog } from '@/store/store';
import { planNotifications } from './notifications';
import { affirmation } from './affirmations';

const st = (extra: Partial<LockInState> = {}, n = {}): LockInState => ({
  ...initialState,
  ...extra,
  settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30', notifications: { ...DEFAULT_NOTIFICATIONS, enabled: true, ...n } },
});
const done = (date: string): SessionLog => ({ status: 'complete', date, warmup: { __done: true }, exercises: {} });
const mon = new Date(2026, 10, 30, 6, 0); // Mon 30 Nov 2026, 06:00 — Week 1 Day 1

describe('notification planner', () => {
  it('is empty when notifications are off', () => {
    expect(planNotifications({ ...st(), settings: { ...st().settings, notifications: { ...DEFAULT_NOTIFICATIONS } } }, mon)).toEqual([]);
  });

  it('plans the day: mission, lift, night, evening check', () => {
    const p = planNotifications(st(), mon).filter((n) => n.key.includes('2026-11-30'));
    expect(p.map((n) => n.kind)).toEqual(['mission', 'session', 'night', 'evening']);
    expect(p[0].title).toBe('Week 1 · Day 1 — Upper — Push');
    expect(p[0].body).toContain('40 min lift + 30 min night engine');
    expect(p[0].body).toContain('Check in first');
    expect(p[1].body).toContain('A1: DB Bench Press 4 × 10–12');
    expect(p[1].route).toBe('/session/w1-mon-am');
  });

  it('drops reminders whose job is done', () => {
    const s = st({ sessions: { 'w1-mon-am': done('2026-11-30'), 'w1-mon-pm': done('2026-11-30') } });
    const p = planNotifications(s, mon).filter((n) => n.key.includes('2026-11-30'));
    expect(p).toEqual([]);
  });

  it('never schedules in the past', () => {
    const late = new Date(2026, 10, 30, 22, 0);
    expect(planNotifications(st(), late).every((n) => n.at > late)).toBe(true);
  });

  it('asks for the program’s follow-up readings', () => {
    const tue = new Date(2026, 11, 22, 5, 0); // W4 Tue, the morning after the overhead re-test
    const p = planNotifications(st({ sessions: { 'w4-mon-am': done('2026-12-21') } }), tue);
    expect(p.some((n) => n.title === 'Overhead re-test · Morning score')).toBe(true);
  });

  it('sends a Sunday progress summary and a rest-day note only when enabled', () => {
    const p = planNotifications(st(), mon);
    expect(p.find((n) => n.kind === 'weekly')?.title).toBe('Week 1 · 0/7 sessions');
    expect(p.some((n) => n.kind === 'rest')).toBe(false);
    expect(planNotifications(st({}, { types: { ...DEFAULT_NOTIFICATIONS.types, rest: true } }), mon).some((n) => n.kind === 'rest')).toBe(true);
  });

  it('counts down before the block starts', () => {
    const p = planNotifications(st(), new Date(2026, 10, 27, 6, 0));
    expect(p.filter((n) => n.kind === 'countdown').map((n) => n.title)).toEqual(['3 days until Lock In', '2 days until Lock In', '1 day until Lock In']);
  });

  it('stays within the iOS pending limit with unique ids', () => {
    const p = planNotifications(st({}, { types: { ...DEFAULT_NOTIFICATIONS.types, rest: true } }), mon, 30);
    expect(p.length).toBeLessThanOrEqual(60);
    expect(new Set(p.map((n) => n.id)).size).toBe(p.length);
  });

  it('affirmations are stable for a given day', () => {
    expect(affirmation('train', '2026-12-01')).toBe(affirmation('train', '2026-12-01'));
  });
});

describe('sleep & recovery reminders from devices', () => {
  const day = (date: string, whoop?: object, health?: object) => ({ [date]: { date, ...(whoop && { whoop }), ...(health && { health }) } });
  const today = (n: ReturnType<typeof planNotifications>) => n.filter((x) => x.key.includes('2026-11-30'));
  const with_ = (devices: LockInState['devices'], extra: Partial<LockInState> = {}, n = {}) => st({ devices, ...extra }, n);

  it('leads today’s reminders with the reason on a flagged day, and never says skip', () => {
    const p = today(planNotifications(with_(day('2026-11-30', { recovery: 31, sleepHours: 5.2 })), mon));
    const mission = p.find((x) => x.kind === 'mission')!;
    const lift = p.find((x) => x.kind === 'session')!;
    for (const n of [mission, lift]) {
      expect(n.body.startsWith('WHOOP recovery 31% · 5.2 h sleep. Go steady')).toBe(true);
      expect(n.body.toLowerCase()).not.toMatch(/skip|\bred\b/);
    }
    expect(lift.body).toContain('A1: DB Bench Press');
  });

  it('says green light only on a good day with real numbers', () => {
    const p = today(planNotifications(with_(day('2026-11-30', { recovery: 82, sleepHours: 7.6 })), mon));
    expect(p.find((x) => x.kind === 'mission')!.body.startsWith('WHOOP recovery 82% · 7.6 h sleep. Green light')).toBe(true);
    // WHOOP 34–66% is its yellow band: go steady, not green.
    const mid = today(planNotifications(with_(day('2026-11-30', { recovery: 60, sleepHours: 7.6 })), mon));
    expect(mid.find((x) => x.kind === 'mission')!.body.startsWith('WHOOP recovery 60%. Go steady')).toBe(true);
    // 6.8 h with no recovery score: not short enough to flag, not enough for a green light.
    const meh = today(planNotifications(with_(day('2026-11-30', undefined, { sleepHours: 6.8 })), mon));
    expect(meh.find((x) => x.kind === 'mission')!.body).not.toMatch(/Green light|Go steady/);
  });

  it('says nothing without data, while WHOOP calibrates, or for days not synced yet', () => {
    const none = planNotifications(st(), mon);
    expect(none.some((x) => /Go steady|Green light/.test(x.body))).toBe(false);
    expect(none.some((x) => x.kind === 'recovery')).toBe(false);
    const calib = today(planNotifications(with_(day('2026-11-30', { recovery: 20, calibrating: true })), mon));
    expect(calib.some((x) => /Go steady|Green light/.test(x.body))).toBe(false);
    const future = planNotifications(with_(day('2026-11-30', { recovery: 31, sleepHours: 5.2 })), mon).filter((x) => x.key.includes('2026-12-01'));
    expect(future.length).toBeGreaterThan(0);
    expect(future.some((x) => /Go steady|Green light/.test(x.body))).toBe(false);
  });

  it('uses Apple Health (Garmin) resting HR against the 7-day baseline', () => {
    const devices = {
      ...day('2026-11-30', undefined, { restingHR: 62, sleepHours: 7.4 }),
      ...Object.assign({}, ...[1, 2, 3, 4].map((k) => day(`2026-11-${30 - k}`, undefined, { restingHR: 53, sleepHours: 7.5 }))),
    };
    const m = today(planNotifications(with_(devices), mon)).find((x) => x.kind === 'mission')!;
    expect(m.body.startsWith('Resting HR 62 — 9 above your 7-day baseline. Go steady')).toBe(true);
  });

  it('sends a wind-down 30 minutes before lights out after short sleep', () => {
    const p = planNotifications(with_(day('2026-11-30', { recovery: 70, sleepHours: 5.4 })), mon);
    const w = p.find((x) => x.kind === 'recovery' && x.key.startsWith('winddown'))!;
    expect(w.title).toBe('Wind down · Lights out 22:30');
    expect([w.at.getHours(), w.at.getMinutes()]).toEqual([22, 0]);
    expect(w.body).toMatch(/^5\.4 h sleep last night\. .*before tomorrow’s /);
    const late = planNotifications(with_(day('2026-11-30', { sleepHours: 5.4 }), {}, { bedtime: '23:15' }), mon).find((x) => x.key.startsWith('winddown'))!;
    expect([late.at.getHours(), late.at.getMinutes()]).toEqual([22, 45]);
    expect(planNotifications(with_(day('2026-11-30', { sleepHours: 5.4 })), new Date(2026, 10, 30, 22, 10)).some((x) => x.key.startsWith('winddown'))).toBe(false);
  });

  it('counts a 3-night sleep debt, not one good night', () => {
    const debt = { ...day('2026-11-30', { sleepHours: 7.1 }), ...day('2026-11-29', { sleepHours: 6.4 }), ...day('2026-11-28', { sleepHours: 6.6 }) };
    const w = planNotifications(with_(debt), mon).find((x) => x.key.startsWith('winddown'))!;
    expect(w.body).toContain('7.1 h sleep last night, 6.7 h over 3 nights');
    const rested = { ...day('2026-11-30', { sleepHours: 7.5 }), ...day('2026-11-29', { sleepHours: 7.2 }) };
    expect(planNotifications(with_(rested), mon).some((x) => x.key.startsWith('winddown'))).toBe(false);
  });

  it('nudges a sync when a connected watch has gone quiet for 2+ days', () => {
    const integrations = { whoop: { enabled: true }, health: { enabled: true } };
    const stale = planNotifications(with_(day('2026-11-27', { recovery: 50 }), { integrations }), mon).find((x) => x.key.startsWith('stale'))!;
    expect(stale.title).toBe('No watch data since 27/11');
    expect(stale.body).toContain('Open WHOOP and Garmin Connect / Apple Health');
    expect(stale.at.getDate()).toBe(1); // tomorrow morning: today they are in the app
    expect(stale.route).toBe('/more/devices');
    expect(planNotifications(with_(day('2026-11-29', { recovery: 50 }), { integrations }), mon).some((x) => x.key.startsWith('stale'))).toBe(false);
    expect(planNotifications(with_(day('2026-11-20', { recovery: 50 })), mon).some((x) => x.key.startsWith('stale'))).toBe(false);
  });

  it('turns off with its toggle and keeps old saved settings working', () => {
    const devices = day('2026-11-30', { recovery: 31, sleepHours: 5.2 });
    const off = planNotifications(with_(devices, {}, { types: { ...DEFAULT_NOTIFICATIONS.types, recovery: false } }), mon);
    expect(off.some((x) => x.kind === 'recovery' || /Go steady/.test(x.body))).toBe(false);
    const { recovery: _r, ...oldTypes } = DEFAULT_NOTIFICATIONS.types;
    const { bedtime: _b, ...oldCfg } = DEFAULT_NOTIFICATIONS;
    const old = planNotifications(with_(devices, {}, { ...oldCfg, enabled: true, types: oldTypes }), mon);
    expect(old.find((x) => x.key.startsWith('winddown'))?.title).toBe('Wind down · Lights out 22:30');
  });

  it('stays under the pending limit with everything on', () => {
    const integrations = { whoop: { enabled: true } };
    const p = planNotifications(with_(day('2026-11-30', { recovery: 31, sleepHours: 5.2 }), { integrations }, { types: { ...DEFAULT_NOTIFICATIONS.types, rest: true } }), mon, 30);
    expect(p.length).toBeLessThanOrEqual(60);
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
  });
});
