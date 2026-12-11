/**
 * LOCK IN program files (.lockin.json): how a coach hands a program to a client, or anyone moves a
 * program to another phone. The file carries the cleaned plan and its intake; on import the plan
 * is cleaned again with the same rules the AI coach's output goes through, so a hand-edited or
 * broken file can't put bad data in the app.
 */
import { buildProgram } from '@/coach/expand';
import type { CoachAnswers, GeneratedPlan } from '@/coach/types';

export const PROGRAM_FILE_FORMAT = 'lockin-program';

export interface ProgramFile {
  format: typeof PROGRAM_FILE_FORMAT;
  v: 1;
  name: string;
  /** Who wrote it, e.g. the coach's name. Optional. */
  by?: string;
  /** Who it's for, e.g. a client's first name. Optional. */
  for?: string;
  plan: GeneratedPlan;
  answers: CoachAnswers;
}

export function programFileName(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'program';
  return `${slug}.lockin.json`;
}

export function exportProgramFile(p: { plan: GeneratedPlan; answers: CoachAnswers }, meta: { by?: string; for?: string } = {}): string {
  const file: ProgramFile = {
    format: PROGRAM_FILE_FORMAT,
    v: 1,
    name: p.plan.blueprint.name,
    ...(meta.by?.trim() ? { by: meta.by.trim().slice(0, 60) } : {}),
    ...(meta.for?.trim() ? { for: meta.for.trim().slice(0, 60) } : {}),
    plan: p.plan,
    // The intake's free text can hold personal notes; a shared file keeps only the structure.
    answers: { ...p.answers, prompt: '', limitNote: '' },
  };
  return JSON.stringify(file, null, 1);
}

export class ProgramFileProblem extends Error {}

const clampInt = (v: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);

/** Reads a .lockin.json file and returns a clean plan + intake, ready for saveCustomProgram. */
export function parseProgramFile(text: string, idPrefix: string): { plan: GeneratedPlan; answers: CoachAnswers; by?: string; for?: string } {
  let raw: Partial<ProgramFile>;
  try {
    raw = JSON.parse(text) as Partial<ProgramFile>;
  } catch {
    throw new ProgramFileProblem('That file isn’t a LOCK IN program.');
  }
  if (!raw || raw.format !== PROGRAM_FILE_FORMAT) throw new ProgramFileProblem('That file isn’t a LOCK IN program.');
  if (raw.v !== 1) throw new ProgramFileProblem('That program was made by a newer LOCK IN. Update the app and try again.');
  const plan = raw.plan;
  if (!plan || typeof plan !== 'object' || !plan.blueprint || !Array.isArray(plan.phases) || !plan.phases.length) throw new ProgramFileProblem('That program file is incomplete.');
  const a = (raw.answers ?? {}) as Partial<CoachAnswers>;
  const split = Array.isArray(plan.blueprint.split) ? plan.blueprint.split : [];
  const trainingDays = split.filter((d) => d && d.focus !== 'OFF').length;
  const phaseWeeks = Array.isArray(plan.blueprint.phases) ? plan.blueprint.phases.reduce((s, p) => s + (Number(p?.weeks) || 0), 0) : 0;
  const days = clampInt(trainingDays || a.days, 2, 6, 4);
  const weeks = clampInt(phaseWeeks || a.weeks, 1, 24, 8);
  const answers: CoachAnswers = {
    style: a.style ?? 'hybrid',
    goal: String(a.goal ?? '').slice(0, 200),
    level: a.level ?? 'intermediate',
    days,
    minutes: clampInt(a.minutes, 20, 150, 60),
    preferredDays: Array.isArray(a.preferredDays) ? a.preferredDays : [],
    equipment: a.equipment ?? 'full_gym',
    weeks,
    limits: Array.isArray(a.limits) ? a.limits : [],
    limitNote: '',
    otherSports: String(a.otherSports ?? '').slice(0, 200),
    prompt: '',
  };
  let built: ReturnType<typeof buildProgram>;
  try {
    built = buildProgram({ ...plan, source: plan.source === 'engine' ? 'engine' : 'ai' }, days, weeks, idPrefix);
  } catch {
    throw new ProgramFileProblem('That program file is damaged.');
  }
  if (!built.program.blocks.some((b) => b.weeks.some((w) => w.days.some((d) => d.sessions.length)))) throw new ProgramFileProblem('That program file has no sessions.');
  return { plan: built.plan, answers, by: typeof raw.by === 'string' ? raw.by.slice(0, 60) : undefined, for: typeof raw.for === 'string' ? raw.for.slice(0, 60) : undefined };
}
