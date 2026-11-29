import { ALL_SESSIONS } from '@/program/program';
import type { LockInState } from '@/store/store';
import { plannedDate } from './schedule';
import { scoreValue } from './metrics';

export function downloadText(filename: string, text: string, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function backupJson(state: LockInState, photos?: Record<string, string>) {
  return JSON.stringify({ app: 'lock-in', exportedAt: new Date().toISOString(), state, photos }, null, 2);
}

export function parseBackup(text: string): { state: LockInState; photos?: Record<string, string> } {
  const data = JSON.parse(text);
  if (data?.app !== 'lock-in' || !data.state) throw new Error('Not a LOCK IN backup file.');
  return { state: data.state as LockInState, photos: data.photos };
}

const esc = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per logged set, plus one row per scored piece / skill result. */
export function logsCsv(state: LockInState): string {
  const rows: unknown[][] = [
    ['week', 'day', 'session', 'planned_date', 'performed_date', 'status', 'section', 'label', 'exercise', 'prescription', 'set', 'load', 'reps', 'rpe', 'distance', 'done', 'score', 'feel', 'note'],
  ];
  for (const r of ALL_SESSIONS) {
    const l = state.sessions[r.session.id];
    if (!l) continue;
    const base = [r.week.number, r.day.code, r.session.shortName, plannedDate(state, r), l.date ?? '', l.status];
    for (const sec of r.session.sections) {
      for (const e of sec.exercises) {
        const sets = l.exercises[e.id]?.sets ?? [];
        sets.forEach((s, i) => {
          rows.push([...base, sec.type, e.label ?? '', e.name, e.source, i + 1, s.load, s.reps, s.rpe, s.distance, s.done ? 'yes' : '', '', '', '']);
        });
      }
    }
    if (r.session.skill && l.skill) {
      rows.push([...base, 'skill', '', r.session.skill.name, r.session.skill.source, '', '', '', '', '', '', Object.entries(l.skill).map(([k, v]) => `${k}=${v}`).join('; '), '', '']);
    }
    if (r.session.workout) {
      const sv = scoreValue(r.session, l);
      rows.push([...base, 'piece', '', r.session.workout.name, r.session.workout.source, '', '', '', '', '', '', sv?.display ?? '', '', '']);
    }
    rows.push([...base, 'notes', '', '', '', '', '', '', '', '', '', l.pain !== undefined ? `pain ${l.pain}/10` : '', l.feel ?? '', l.note ?? '']);
  }
  for (const [date, list] of Object.entries(state.extras ?? {})) {
    for (const a of list) {
      rows.push(['', '', 'EXTRA SPORT', date, date, a.source, 'extra', '', `${a.sport} · ${a.kind}`, `${a.minutes} min`, '', '', '', a.rpe, '', '', `load ${a.minutes * a.rpe} AU${a.deviceKcal ? ` · ${Math.round(a.deviceKcal)} kcal (watch)` : ''}`, a.timing, '']);
    }
  }
  for (const rd of Object.values(state.readiness)) {
    rows.push(['', '', 'READINESS', rd.date, rd.date, rd.state, '', '', '', '', '', rd.bodyweight ?? '', '', '', '', '', `sleep ${rd.sleep} energy ${rd.energy} stress ${rd.stress} soreness ${rd.soreness} motivation ${rd.motivation}`, '', rd.concern ? 'concern flagged' : '']);
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}
