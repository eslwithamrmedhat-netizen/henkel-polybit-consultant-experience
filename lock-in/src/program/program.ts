import { BLOCK1 } from './block1';
import type { Block, Day, Program, Session, Week } from './types';

/**
 * Future blocks plug in here: add a `blockN.ts` built with the same builders,
 * then replace the locked placeholder below. No UI changes required.
 */
function lockedBlock(number: number): Block {
  const first = (number - 1) * 4 + 1;
  return {
    number,
    name: `BLOCK ${number}`,
    weekNumbers: [first, first + 1, first + 2, first + 3],
    status: 'locked',
    principles: [],
    warmupTracks: [],
    stopRules: [],
    atAGlance: [],
    decisionRules: [],
    weeks: [],
  };
}

export const PROGRAM: Program = {
  id: '16-week-hybrid-build',
  name: '16-WEEK HYBRID BUILD',
  totalWeeks: 16,
  blocks: [BLOCK1, lockedBlock(2), lockedBlock(3), lockedBlock(4)],
};

export const LOCKED_LABEL = 'LOCKED — PROGRAM NOT YET LOADED';

export function blockForWeek(week: number): Block {
  return PROGRAM.blocks.find((b) => b.weekNumbers.includes(week)) ?? PROGRAM.blocks[0];
}

export function getWeek(week: number): Week | undefined {
  return blockForWeek(week).weeks.find((w) => w.number === week);
}

export function isWeekLoaded(week: number): boolean {
  return !!getWeek(week);
}

/** Last week that has programming loaded. */
export function lastLoadedWeek(): number {
  return Math.max(...PROGRAM.blocks.flatMap((b) => b.weeks.map((w) => w.number)));
}

export const ALL_SESSIONS: { session: Session; day: Day; week: Week; block: Block }[] = PROGRAM.blocks.flatMap(
  (block) =>
    block.weeks.flatMap((week) =>
      week.days.flatMap((day) => day.sessions.map((session) => ({ session, day, week, block }))),
    ),
);

const SESSION_INDEX = new Map(ALL_SESSIONS.map((s) => [s.session.id, s]));

export function findSession(id: string) {
  return SESSION_INDEX.get(id);
}

export function allExercises() {
  return ALL_SESSIONS.flatMap(({ session, day, week }) =>
    session.sections.flatMap((section) => section.exercises.map((exercise) => ({ exercise, section, session, day, week }))),
  );
}

export function warmupTrack(id: string) {
  for (const b of PROGRAM.blocks) {
    const t = b.warmupTracks.find((t) => t.id === id);
    if (t) return t;
  }
  return undefined;
}
