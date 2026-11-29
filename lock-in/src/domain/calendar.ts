/**
 * Calendar export (.ics) — native iPhone alerts without an Apple developer account.
 * Every planned session, the morning mission, the evening check, the program's follow-up
 * readings and the Sunday review become Calendar events with alarms.
 *
 * Times are "floating" (no time zone) so they fire at the same clock time wherever the phone is.
 */
import { ALL_SESSIONS, getWeek, lastLoadedWeek } from '@/program/program';
import type { LockInState } from '@/store/store';
import { affirmation } from './affirmations';
import { addDays, type ISODate } from './dates';
import { settingsOf } from './notifications';
import { dayIndexOf, plannedDate, sessionsOn, startDate, weekOf, type SessionRef } from './schedule';

interface CalEvent {
  uid: string;
  date: ISODate;
  time: string; // HH:MM
  minutes: number;
  title: string;
  description: string;
  url?: string;
  alarm: boolean;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (date: ISODate, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

function addMinutes(date: ISODate, time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const dayShift = Math.floor(total / 1440);
  const t = total % 1440;
  return { date: addDays(date, dayShift), time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` };
}

/** RFC 5545 line folding at 75 octets. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 74) {
    let cut = 74;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

const name = (r: SessionRef) =>
  r.session.kind === 'lift' ? r.session.shortName.replace(' · ', ' — ') : r.session.kind === 'night' ? `Night · ${r.session.shortName}` : (r.session.workout?.name ?? 'Long day');

function firstMove(r: SessionRef) {
  const a1 = r.session.sections.find((x) => x.type === 'A')?.exercises[0];
  if (a1) return `${a1.label === '★' ? 'RE-TEST' : (a1.label ?? 'A1')}: ${a1.name}${a1.sets && a1.reps ? ` ${a1.sets} × ${a1.reps}` : ''}${a1.percentage ? ` @ ${a1.percentage}` : ''}`;
  if (r.session.workout) return `${r.session.workout.name}: ${r.session.workout.format}`;
  return '';
}

export function calendarEvents(state: LockInState, appUrl: string): CalEvent[] {
  const cfg = settingsOf(state);
  const affirm = state.settings.affirmations !== false;
  const start = startDate(state);
  const days = lastLoadedWeek() * 7;
  const ev: CalEvent[] = [];
  const link = (route: string) => `${appUrl}#${route}`;

  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const refs = sessionsOn(state, date);
    const week = weekOf(state, date);
    const dayIdx = dayIndexOf(state, date);
    const w = getWeek(week);

    if (refs.length && cfg.types.mission) {
      const mission = refs.map((r) => (r.session.kind === 'lift' ? `${r.session.durationMin} min lift` : r.session.kind === 'night' ? '30 min night engine' : '45–60 min long day')).join(' + ');
      const ctx = refs.some((r) => r.session.retest) ? 'retest' : w?.deload ? 'deload' : refs.some((r) => r.session.kind === 'long') ? 'saturday' : w?.name === 'HEAVIEST' ? 'heavy' : 'train';
      ev.push({
        uid: `mission-${date}`,
        date,
        time: cfg.morning,
        minutes: 5,
        title: `LOCK IN · W${week} D${dayIdx} — ${name(refs[0])}`,
        description: `Today’s mission: ${mission}. Check in first — 15 seconds.${affirm ? `\n${affirmation(ctx, date)}` : ''}\n${link('/checkin')}`,
        url: link('/checkin'),
        alarm: true,
      });
    } else if (!refs.length && cfg.types.rest) {
      ev.push({ uid: `rest-${date}`, date, time: cfg.morning, minutes: 5, title: 'LOCK IN · Recovery day', description: `Part of the program.${affirm ? `\n${affirmation('rest', date)}` : ''}`, alarm: true });
    }

    for (const r of refs) {
      const night = r.session.kind === 'night';
      if (night ? !cfg.types.night : !cfg.types.session) continue;
      ev.push({
        uid: `session-${r.session.id}`,
        date,
        time: night ? cfg.night : cfg.session,
        minutes: r.session.durationMin,
        title: `LOCK IN · ${name(r)}`,
        description: `${r.session.header}\n${firstMove(r)}\nOpen the session: ${link(`/session/${r.session.id}`)}`,
        url: link(`/session/${r.session.id}`),
        alarm: true,
      });
    }

    if (refs.length && cfg.types.evening)
      ev.push({ uid: `evening-${date}`, date, time: cfg.evening, minutes: 5, title: 'LOCK IN · Log today', description: `If it’s not logged yet: log it, move it, or choose recovery.\n${link('/')}`, url: link('/'), alarm: true });

    if (cfg.types.weekly && dayIdx === 7)
      ev.push({ uid: `weekly-${week}`, date, time: cfg.weekly, minutes: 10, title: `LOCK IN · Week ${week} review`, description: `See the week: sessions, consistency, PRs.\n${link(`/week-complete/${week}`)}`, url: link(`/week-complete/${week}`), alarm: true });
  }

  // program follow-ups (the PDF asks for these readings)
  if (cfg.types.followups) {
    for (const r of ALL_SESSIONS) {
      const d = plannedDate(state, r);
      if (r.session.retest === 'overhead')
        ev.push({ uid: `fu-overhead-${r.session.id}`, date: addDays(d, 1), time: cfg.morning, minutes: 5, title: 'LOCK IN · Overhead re-test — morning score', description: `Score yesterday’s press 0–10. Pass = 2/10 or less both times.\n${link('/review')}`, url: link('/review'), alarm: true });
      if (r.session.retest === 'quad')
        (['tonight', '24 hours', '48 hours'] as const).forEach((label, k) =>
          ev.push({ uid: `fu-quad-${k}-${r.session.id}`, date: addDays(d, k), time: cfg.evening, minutes: 5, title: `LOCK IN · Quad re-test — ${label}`, description: `Rate quad tightness 0–10 against how week 1 felt.\n${link('/review')}`, url: link('/review'), alarm: true }),
        );
      if (r.session.workout?.secondaryScore)
        ev.push({ uid: `fu-running-${r.session.id}`, date: addDays(d, 1), time: cfg.morning, minutes: 5, title: 'LOCK IN · Calves & achilles after the run?', description: `This decides Block 2’s run volume.\n${link('/review')}`, url: link('/review'), alarm: true });
    }
  }
  return ev;
}

export function buildIcs(state: LockInState, appUrl: string, now = new Date()): string {
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LOCK IN//16-Week Build//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:LOCK IN'];
  for (const e of calendarEvents(state, appUrl)) {
    const end = addMinutes(e.date, e.time, e.minutes);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@lockin.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(e.date, e.time)}`,
      `DTEND:${stamp(end.date, end.time)}`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.description)}`,
    );
    if (e.url) lines.push(`URL:${e.url}`);
    if (e.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT0M', 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
