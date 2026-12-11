import type { SessionRef } from '@/domain/schedule';
import { isPersonalProgram } from '@/program/program';

export function sessionTitle(r: SessionRef): string {
  const s = r.session;
  if (s.kind === 'lift') return s.shortName.replace(' · ', ' — ');
  if (s.kind === 'night') return s.deload ? `${s.shortName} — DELOAD` : `${s.shortName} — ${s.workout?.name ?? ''}`;
  return s.workout?.name ?? s.shortName;
}

export function missionLine(refs: SessionRef[]): string[] {
  return refs.map((r) => {
    const s = r.session;
    if (s.kind === 'lift') return `${s.durationMin} MIN LIFT`;
    if (s.kind === 'night') return s.deload ? '30 MIN NIGHT · EASY' : '30 MIN NIGHT ENGINE';
    return '45–60 MIN LONG DAY';
  });
}

/** Key objectives, derived from the session content (never invented). */
export function objectives(refs: SessionRef[]): string[] {
  const out: string[] = [];
  for (const r of refs) {
    const s = r.session;
    if (s.kind === 'lift') {
      const a1 = s.sections.find((x) => x.type === 'A')?.exercises[0];
      const power = s.sections.find((x) => x.type === 'power')?.exercises[0];
      const b1 = s.sections.find((x) => x.type === 'B')?.exercises[0];
      if (a1) out.push(a1.retest ? `${a1.retest.toUpperCase()} RE-TEST` : a1.name.toUpperCase());
      if (power) out.push(power.name.replace(/\s*\(.*\)/, '').toUpperCase());
      else if (isPersonalProgram()) out.push('GLUTE ACTIVATION PRIME');
      if (b1) out.push(b1.name.toUpperCase());
      if (!isPersonalProgram() && s.workout) out.push(s.workout.name.toUpperCase());
    } else if (s.kind === 'night') {
      if (s.skill) out.push(`SKILL: ${s.skill.name.toUpperCase()}`);
      if (s.workout) out.push(s.workout.name === 'DELOAD' ? 'EASY ENGINE' : s.workout.name);
    }
  }
  return out.slice(0, 6);
}

/** Today's plan as plain rows: what you'll do, and how much of it. */
export function planRows(refs: SessionRef[]): { label: string; dose: string; tag: string }[] {
  const rows: { label: string; dose: string; tag: string }[] = [];
  for (const r of refs) {
    const s = r.session;
    for (const sec of s.sections ?? []) {
      if (sec.type === 'warmup' || !sec.exercises.length) continue;
      const names = sec.exercises.map((e) => e.name.replace(/\s*\(.*?\)/g, ''));
      const sets = sec.exercises[0].sets;
      const dose = sets ? `${sets} ${sec.exercises.length > 1 ? (sets === 1 ? 'round' : 'rounds') : sets === 1 ? 'set' : 'sets'}` : sec.durationMin ? `${sec.durationMin} min` : '';
      const tag = sec.type === 'power' ? 'P' : sec.type === 'skill' ? 'S' : sec.type === 'piece' ? '' : sec.type;
      rows.push({ label: names.join(' + '), dose, tag });
    }
    if (s.workout && s.kind !== 'lift') rows.push({ label: s.workout.name, dose: s.workout.format, tag: '' });
  }
  return rows;
}
