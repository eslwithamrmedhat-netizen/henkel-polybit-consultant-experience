import type {
  Day,
  DayCode,
  Exercise,
  Section,
  SectionType,
  Session,
  Week,
  Warmup,
  WarmupItem,
  WarmupTrack,
} from './types';

/** Exercise draft — id is assigned when the week is finalized. */
export type ExDraft = Omit<Exercise, 'id'>;
export type SectionDraft = Omit<Section, 'id' | 'exercises'> & { exercises: ExDraft[] };
export type SessionDraft = Omit<Session, 'id' | 'sections'> & { sections: SectionDraft[] };
export type DayDraft = Omit<Day, 'id' | 'sessions' | 'index'> & { sessions: SessionDraft[] };

/** Build an exercise. `source` is the verbatim PDF line. */
export function ex(source: string, f: Omit<ExDraft, 'source'>): ExDraft {
  return { ...f, source };
}

export function section(
  type: SectionType,
  title: string,
  exercises: ExDraft[],
  opts: Partial<Omit<SectionDraft, 'type' | 'title' | 'exercises'>> = {},
): SectionDraft {
  return { type, title, exercises, source: opts.source ?? title, ...opts };
}

export const TITLES = {
  powerPlyo: 'Power — Plyo push',
  powerPulls: 'Power — Pulls & jumps',
  powerCleans: 'Power — Cleans (the one clean day)',
  powerNone: 'Power — None this block',
  A: 'A — Main lift + helper superset (15 min)',
  B: 'B — Hypertrophy superset (12 min, rest 60s between pairs)',
  C: 'C — Finisher (3 min)',
} as const;

export const LIFT_HEADER = 'LIFT · 40 MIN';

export function A(exercises: ExDraft[], restSec?: number): SectionDraft {
  return section('A', TITLES.A, exercises, { durationMin: 15, superset: true, restSec });
}
export function B(exercises: ExDraft[]): SectionDraft {
  return section('B', TITLES.B, exercises, {
    durationMin: 12,
    superset: true,
    restNote: '60s between pairs',
    restSec: 60,
  });
}
export function C(exercises: ExDraft[], restSec?: number, source?: string): SectionDraft {
  return section('C', TITLES.C, exercises, {
    durationMin: 3,
    chained: exercises.length > 1,
    restSec,
    restNote: restSec ? `${restSec}s rest` : undefined,
    source: source ?? TITLES.C,
  });
}

export function warmup(source: string, tracks: Warmup['tracks'], extras: WarmupItem[] = []): Warmup {
  return { source, tracks, extras };
}
export const item = (id: string, name: string, dose: string): WarmupItem => ({ id, name, dose });

export function day(code: DayCode, d: Omit<DayDraft, 'code'>): DayDraft {
  return { code, ...d };
}

export const OFF = (code: DayCode): DayDraft => ({ code, title: 'OFF', focus: 'OFF', sessions: [] });

const DAY_INDEX: Record<DayCode, number> = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 7 };

/** Assign deterministic ids: w1-mon-am, w1-mon-am-A-0 … */
export function finalizeWeek(
  number: number,
  name: string,
  days: DayDraft[],
  extra: Partial<Week> = {},
): Week {
  return {
    number,
    name,
    ...extra,
    days: days.map((d) => {
      const dayId = `w${number}-${d.code.toLowerCase()}`;
      return {
        ...d,
        id: dayId,
        index: DAY_INDEX[d.code],
        sessions: d.sessions.map((s) => {
          const sid = `${dayId}-${s.slot.toLowerCase()}`;
          return {
            ...s,
            id: sid,
            sections: s.sections.map((sec, si) => {
              const secId = `${sid}-${sec.type}${si}`;
              return {
                ...sec,
                id: secId,
                exercises: sec.exercises.map((e, ei) => ({ ...e, id: `${secId}-${ei}` })),
              };
            }),
          };
        }),
      };
    }),
  };
}

export type { WarmupTrack };
