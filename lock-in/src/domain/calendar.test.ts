import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATIONS, initialState, type LockInState } from '@/store/store';
import { buildIcs, calendarEvents } from './calendar';

const st = (): LockInState => ({
  ...initialState,
  settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30', notifications: { ...DEFAULT_NOTIFICATIONS } },
});

describe('calendar export', () => {
  it('creates an event with an alarm for every planned session of the loaded block', () => {
    const ev = calendarEvents(st(), 'https://x.test/app/');
    expect(ev.filter((e) => e.uid.startsWith('session-'))).toHaveLength(28);
    const mon = ev.find((e) => e.uid === 'session-w1-mon-am')!;
    expect(mon.date).toBe('2026-11-30');
    expect(mon.time).toBe('17:30');
    expect(mon.description).toContain('A1: DB Bench Press 4 × 10–12');
    expect(mon.url).toBe('https://x.test/app/#/session/w1-mon-am');
  });

  it('includes the program follow-ups on the right days', () => {
    const ev = calendarEvents(st(), 'https://x.test/');
    expect(ev.find((e) => e.uid.startsWith('fu-overhead'))?.date).toBe('2026-12-22');
    expect(ev.filter((e) => e.uid.startsWith('fu-quad')).map((e) => e.date)).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
    expect(ev.find((e) => e.uid.startsWith('fu-running'))?.date).toBe('2026-12-20');
  });

  it('produces valid, folded iCalendar text with floating local times', () => {
    const ics = buildIcs(st(), 'https://x.test/', new Date('2026-11-29T12:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect(ics).toContain('DTSTART:20261130T173000');
    expect(ics).not.toMatch(/DTSTART:\d{8}T\d{6}Z/);
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe((ics.match(/BEGIN:VALARM/g) ?? []).length);
  });
});

describe('health text from a Shortcut', async () => {
  const { parseHealthText } = await import('./healthText');
  it('reads key=value pairs with comma decimals and sleep in seconds', () => {
    expect(parseHealthText('LOCKIN rhr=52 hrv=61,5 kg=84.6 sleep=26400')).toEqual({ restingHR: 52, hrvSDNN: 61.5, bodyMassKg: 84.6, sleepHours: 7.3, recovery: undefined, hrvRmssd: undefined });
    expect(parseHealthText('sleep=432')?.sleepHours).toBe(7.2); // minutes
    expect(parseHealthText('nothing here')).toBeUndefined();
  });
});
