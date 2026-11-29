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
    expect(p[0].title).toBe('WEEK 1 · DAY 1 — UPPER — PUSH');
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
    expect(p.some((n) => n.title === 'OVERHEAD RE-TEST · MORNING SCORE')).toBe(true);
  });

  it('sends a Sunday progress summary and a rest-day note only when enabled', () => {
    const p = planNotifications(st(), mon);
    expect(p.find((n) => n.kind === 'weekly')?.title).toBe('WEEK 1 · 0/7 SESSIONS');
    expect(p.some((n) => n.kind === 'rest')).toBe(false);
    expect(planNotifications(st({}, { types: { ...DEFAULT_NOTIFICATIONS.types, rest: true } }), mon).some((n) => n.kind === 'rest')).toBe(true);
  });

  it('counts down before the block starts', () => {
    const p = planNotifications(st(), new Date(2026, 10, 27, 6, 0));
    expect(p.filter((n) => n.kind === 'countdown').map((n) => n.title)).toEqual(['3 DAYS UNTIL LOCK IN', '2 DAYS UNTIL LOCK IN', '1 DAY UNTIL LOCK IN']);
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
