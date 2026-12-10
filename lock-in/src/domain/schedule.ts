import { ALL_SESSIONS, findSession, getWeek, PROGRAM } from '@/program/program';
import type { Day, Session } from '@/program/types';
import type { LockInState } from '@/store/store';
import { addDays, diffDays, dowLabel, fmtShort, mondayOf, nextMonday, toISO, type ISODate } from './dates';

export type SessionRef = (typeof ALL_SESSIONS)[number];

export function todayISO(state: Pick<LockInState, 'settings'>): ISODate {
  return state.settings.devDate ?? toISO(new Date());
}

export function startDate(state: Pick<LockInState, 'settings'> & Partial<Pick<LockInState, 'activeProgramId' | 'customPrograms'>>): ISODate {
  // A coach-written program keeps its own start date (always a Monday).
  const custom = state.activeProgramId ? state.customPrograms?.[state.activeProgramId] : undefined;
  if (custom) return custom.startDate;
  if (state.settings.startDate) return state.settings.startDate;
  if (state.settings.returnDate) return nextMonday(state.settings.returnDate);
  return nextMonday(toISO(new Date()));
}

export function defaultDate(start: ISODate, week: number, dayIdx: number): ISODate {
  return addDays(start, (week - 1) * 7 + (dayIdx - 1));
}

export function plannedDate(state: Pick<LockInState, 'settings' | 'reschedule'>, ref: SessionRef): ISODate {
  return state.reschedule[ref.session.id] ?? defaultDate(startDate(state), ref.week.number, ref.day.index);
}

/** Program week for a calendar date (1-based). ≤0 before the start, >16 after. */
export function weekOf(state: Pick<LockInState, 'settings'>, date: ISODate): number {
  return Math.floor(diffDays(date, startDate(state)) / 7) + 1;
}

export function dayIndexOf(state: Pick<LockInState, 'settings'>, date: ISODate): number {
  const d = diffDays(date, startDate(state));
  return (((d % 7) + 7) % 7) + 1;
}

/** Program Day template (Mon–Sun) for the date, if the week is loaded. */
export function programDay(state: Pick<LockInState, 'settings'>, date: ISODate): Day | undefined {
  const w = getWeek(weekOf(state, date));
  return w?.days.find((d) => d.index === dayIndexOf(state, date));
}

/** Sessions scheduled on a date, honoring reschedules. AM before PM. */
export function sessionsOn(state: Pick<LockInState, 'settings' | 'reschedule'>, date: ISODate): SessionRef[] {
  return ALL_SESSIONS.filter((r) => plannedDate(state, r) === date).sort((a, b) =>
    a.session.slot === b.session.slot ? 0 : a.session.slot === 'AM' ? -1 : 1,
  );
}

export function weekSessions(week: number): SessionRef[] {
  return ALL_SESSIONS.filter((r) => r.week.number === week);
}

export function weekDates(state: Pick<LockInState, 'settings'>, week: number): ISODate[] {
  const start = defaultDate(startDate(state), week, 1);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/* ───────────── reschedule warnings ───────────── */

function label(s: Session, d: Day): string {
  if (s.kind === 'night') return `the ${d.code} night session`;
  if (s.kind === 'long') return 'the Saturday long day';
  const p = d.pattern ? ` ${d.pattern}` : '';
  return `${d.focus === 'LOWER' ? 'Lower' : 'Upper'}${p}`;
}

/**
 * Warnings when a move changes the programmed recovery structure.
 * Wording leans on the PDF: night sessions sit on upper days; lower days get a clean night's recovery.
 */
export function moveWarnings(
  state: Pick<LockInState, 'settings' | 'reschedule'>,
  sessionId: string,
  newDate: ISODate,
): string[] {
  const ref = findSession(sessionId);
  if (!ref) return [];
  const sim = { ...state, reschedule: { ...state.reschedule, [sessionId]: newDate } };
  const warnings: string[] = [];
  const me = ref.session;
  const near = (offset: number) => sessionsOn(sim, addDays(newDate, offset)).filter((r) => r.session.id !== sessionId);

  // Lower beside lower
  if (me.kind === 'lift' && ref.day.focus === 'LOWER') {
    for (const off of [-1, 0, 1]) {
      const other = near(off).find((r) => r.session.kind === 'lift' && r.day.focus === 'LOWER');
      if (other) {
        warnings.push(
          `You are moving ${label(me, ref.day)} beside ${label(other.session, other.day)}. This changes the programmed recovery spacing.`,
        );
        break;
      }
    }
  }

  // Two lifts in one day
  const sameDay = near(0);
  if (me.kind !== 'night' && sameDay.some((r) => r.session.kind !== 'night')) {
    warnings.push('This stacks two main sessions on one day. Each is programmed as its own session.');
  }

  // Night sessions belong on upper days
  if (me.kind === 'night') {
    const host = sameDay.find((r) => r.session.kind === 'lift');
    if (!host || host.day.focus !== 'UPPER') {
      warnings.push(
        "Night sessions sit on upper days so your legs are fresh for them; lower days get a clean night's recovery.",
      );
    }
  }
  if (me.kind === 'lift' && ref.day.focus === 'LOWER' && sameDay.some((r) => r.session.kind === 'night')) {
    warnings.push("This puts a night session on a lower day. Lower days get a clean night's recovery.");
  }
  if (me.kind === 'lift' && ref.day.focus === 'UPPER') {
    const myNight = ALL_SESSIONS.find((r) => r.day.id === ref.day.id && r.session.kind === 'night');
    if (myNight && plannedDate(sim, myNight) !== newDate) {
      warnings.push(`This separates ${label(me, ref.day)} from its night session.`);
    }
  }

  // Using a programmed rest day
  const tmpl = programDay(state, newDate);
  if (tmpl && tmpl.focus === 'OFF') {
    warnings.push(`This uses a programmed recovery day (${dowLabel(newDate)}). Recovery is part of the program.`);
  }

  // Leaving the training week
  const targetWeek = weekOf(state, newDate);
  if (targetWeek !== ref.week.number) {
    warnings.push(`This moves the session out of Week ${ref.week.number} (${fmtShort(newDate)} is in Week ${targetWeek}).`);
  }

  return warnings;
}

export function weekRange(state: Pick<LockInState, 'settings'>, week: number) {
  const s = defaultDate(startDate(state), week, 1);
  return { start: s, end: addDays(s, 6) };
}

export { mondayOf, PROGRAM };
