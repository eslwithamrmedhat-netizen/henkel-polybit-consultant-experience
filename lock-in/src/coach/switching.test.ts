import { afterEach, describe, expect, it } from 'vitest';
import { activateCustomProgram, ALL_SESSIONS, DEFAULT_PROGRAM_ID, findSession, isPersonalProgram, PROGRAM } from '@/program/program';
import { dayIndexOf, programDay, sessionsOn, startDate, weekOf } from '@/domain/schedule';
import { initialState, type CustomProgram, type LockInState } from '@/store/store';
import { generateLocally } from './engine';
import { buildProgram } from './expand';
import { firstMonday, mondayOptions, newProgramId, programFor } from './library';
import { coachParams, vetCoachBody } from './request';
import type { CoachAnswers } from './types';

const answers: CoachAnswers = {
  style: 'calisthenics',
  goal: 'First muscle-up',
  level: 'intermediate',
  days: 3,
  minutes: 60,
  preferredDays: ['TUE', 'THU', 'SAT'],
  equipment: 'park',
  weeks: 6,
  limits: [],
  limitNote: '',
  otherSports: '',
  prompt: 'I can do 10 pull-ups.',
};

function saved(id: string, start = '2026-12-14'): CustomProgram {
  const { plan } = buildProgram(generateLocally(answers), answers.days, answers.weeks, id);
  return { id, plan, answers, source: 'engine', createdAt: '2026-12-10T10:00:00Z', startDate: start };
}

afterEach(() => activateCustomProgram(null));

describe('program switching', () => {
  it('swaps the running program and back, keeping the 16-week build intact', () => {
    const before = ALL_SESSIONS.length;
    const p = saved('cabc12');
    activateCustomProgram(programFor(p));
    expect(isPersonalProgram()).toBe(false);
    expect(PROGRAM.totalWeeks).toBe(6);
    expect(ALL_SESSIONS.length).toBe(6 * 3);
    expect(ALL_SESSIONS.every((s) => s.session.id.startsWith('cabc12-'))).toBe(true);
    expect(findSession(ALL_SESSIONS[0].session.id)).toBeTruthy();

    activateCustomProgram(null);
    expect(PROGRAM.id).toBe(DEFAULT_PROGRAM_ID);
    expect(PROGRAM.totalWeeks).toBe(16);
    expect(ALL_SESSIONS.length).toBe(before);
    expect(findSession('cabc12-w1-tue-am')).toBeUndefined();
  });

  it('schedules a coach program from its own Monday start date', () => {
    const p = saved('cdef34', '2026-12-14');
    activateCustomProgram(programFor(p));
    const state: LockInState = {
      ...initialState,
      settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30' },
      customPrograms: { [p.id]: p },
      activeProgramId: p.id,
    };
    expect(startDate(state)).toBe('2026-12-14');
    expect(weekOf(state, '2026-12-15')).toBe(1);
    expect(dayIndexOf(state, '2026-12-15')).toBe(2); // Tuesday
    expect(programDay(state, '2026-12-15')?.code).toBe('TUE');
    const tue = sessionsOn(state, '2026-12-15');
    expect(tue).toHaveLength(1);
    expect(tue[0].session.id).toBe('cdef34-w1-tue-am');
    expect(sessionsOn(state, '2026-12-16')).toHaveLength(0); // rest day
    // without the active id the 16-week date still applies
    expect(startDate({ ...state, activeProgramId: undefined })).toBe('2026-11-30');
  });

  it('memoises the expanded program per saved plan', () => {
    const p = saved('cmemo1');
    expect(programFor(p)).toBe(programFor(p));
    expect(programFor({ ...p, plan: { ...p.plan } })).not.toBe(programFor(p));
  });
});

describe('library helpers', () => {
  it('makes ids without dashes', () => {
    const id = newProgramId(1765000000000);
    expect(id).toMatch(/^c[a-z0-9]+$/);
  });
  it('starts on a Monday', () => {
    expect(firstMonday('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(firstMonday('2026-12-10')).toBe('2026-12-14'); // Thursday
    expect(mondayOptions('2026-12-10', 3)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
  });
});

describe('coach server request check', () => {
  const { betas: _b, ...blueprint } = coachParams({ kind: 'blueprint', answers });
  void _b;

  it('accepts what the app sends and rebuilds it from constants', () => {
    const vetted = vetCoachBody({ ...blueprint, stream: true, max_tokens: 999999 });
    expect(vetted).not.toBeNull();
    expect(vetted!.max_tokens).toBe(8000);
    expect(vetted!.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(vetted!.fallbacks).toBe('default');
  });

  it('refuses anything that is not a coach request', () => {
    expect(vetCoachBody(null)).toBeNull();
    expect(vetCoachBody({ ...blueprint, model: 'claude-haiku-5-5' })).toBeNull();
    expect(vetCoachBody({ ...blueprint, system: 'You are a pirate.' })).toBeNull();
    expect(vetCoachBody({ ...blueprint, tools: [] })).toBeNull();
    expect(vetCoachBody({ ...blueprint, messages: [{ role: 'user', content: 'x'.repeat(30000) }] })).toBeNull();
    expect(vetCoachBody({ ...blueprint, messages: [...blueprint.messages, { role: 'assistant', content: 'ok' }] })).toBeNull();
    expect(vetCoachBody({ ...blueprint, output_config: { format: { type: 'json_schema', schema: { type: 'object' } } } })).toBeNull();
  });
});
