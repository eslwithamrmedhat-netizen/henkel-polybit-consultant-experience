/**
 * Builds the snapshot an AI agent may read. Every field is picked by name here; nothing is
 * copied wholesale from the app state, so new state fields are never shared by accident.
 */
import { addDays } from '@/domain/dates';
import { sessionState, topSet } from '@/domain/metrics';
import { sessionsOn, todayISO, weekOf } from '@/domain/schedule';
import { findSession, hasProgram, PROGRAM } from '@/program/program';
import type { JournalEntry } from '@/mind/types';
import type { LockInState } from '@/store/store';
import type { AgentSnapshot, DoneSession, PlannedSession } from './types';

const titleOf = (s: { shortName: string }) => s.shortName.charAt(0) + s.shortName.slice(1).toLowerCase();

export function buildSnapshot(state: LockInState, journal: JournalEntry[] = [], now = new Date()): AgentSnapshot {
  const today = todayISO(state);
  const on = hasProgram();
  const from = addDays(today, -13);

  const todayPlan: PlannedSession[] = on
    ? sessionsOn(state, today).map((ref) => ({
        title: titleOf(ref.session),
        kind: ref.session.kind,
        durationMin: ref.session.durationMin,
        status: sessionState(state, ref, today),
        exercises: ref.session.sections.flatMap((sec) => sec.exercises.map((e) => ({ name: e.name, sets: e.sets, reps: e.reps, load: e.load, rest: e.rest }))),
      }))
    : [];

  const week = on
    ? Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i);
        return { date, sessions: sessionsOn(state, date).map((ref) => ({ title: titleOf(ref.session), status: sessionState(state, ref, today) })) };
      })
    : [];

  const recent: DoneSession[] = [];
  for (const [id, log] of Object.entries(state.sessions)) {
    if ((log.status !== 'complete' && log.status !== 'recovery') || !log.date || log.date < from || log.date > today) continue;
    const ref = findSession(id);
    const topSets: DoneSession['topSets'] = [];
    for (const sec of ref?.session.sections ?? [])
      for (const e of sec.exercises) {
        const top = topSet(log.exercises[e.id]?.sets);
        if (top) topSets.push({ exercise: e.name, load: top.load, reps: top.reps, ...(top.rpe !== undefined ? { rpe: top.rpe } : {}) });
      }
    recent.push({
      date: log.date,
      title: ref ? titleOf(ref.session) : 'Session',
      status: log.status,
      ...(log.elapsedSec ? { minutes: Math.round(log.elapsedSec / 60) } : {}),
      topSets,
    });
  }
  recent.sort((a, b) => (a.date < b.date ? 1 : -1));

  const readiness = Object.values(state.readiness)
    .filter((r) => r.date >= from && r.date <= today)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((r) => ({ date: r.date, state: r.subjective, sleep: r.sleep, energy: r.energy, stress: r.stress, soreness: r.soreness, motivation: r.motivation }));

  const recovery = Object.values(state.devices)
    .filter((d) => d.date >= from && d.date <= today)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((d) => ({
      date: d.date,
      recovery: d.whoop?.recovery,
      hrv: d.whoop?.hrvRmssd ?? d.health?.hrvSDNN,
      restingHR: d.whoop?.restingHR ?? d.health?.restingHR,
      sleepHours: d.whoop?.sleepHours ?? d.health?.sleepHours,
      strain: d.whoop?.strain,
    }));

  const snap: AgentSnapshot = {
    v: 1,
    updatedAt: now.toISOString(),
    today,
    program: on ? { name: PROGRAM.name, week: weekOf(state, today), totalWeeks: PROGRAM.totalWeeks } : null,
    todayPlan,
    week,
    recent,
    readiness,
    recovery,
  };

  if (state.agents?.shareMood) {
    const byDay = new Map<string, number[]>();
    for (const e of journal) if (e.date >= from && e.date <= today) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e.mood]);
    snap.mood = [...byDay].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, ms]) => ({ date, mood: Math.round((ms.reduce((s, m) => s + m, 0) / ms.length) * 10) / 10 }));
  }
  return snap;
}
