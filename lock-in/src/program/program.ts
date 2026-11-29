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

type SessionEntry = { session: Session; day: Day; week: Week; block: Block };

/** Flat session index. Mutated in place when blocks are (un)registered so imports stay live. */
export const ALL_SESSIONS: SessionEntry[] = [];
const SESSION_INDEX = new Map<string, SessionEntry>();

function rebuildIndex() {
  ALL_SESSIONS.length = 0;
  SESSION_INDEX.clear();
  for (const block of PROGRAM.blocks)
    for (const week of block.weeks)
      for (const day of week.days)
        for (const session of day.sessions) {
          const e = { session, day, week, block };
          ALL_SESSIONS.push(e);
          SESSION_INDEX.set(session.id, e);
        }
}
rebuildIndex();

/** Load an imported block (2–4). Block 1 is built in and hand-verified; it can't be replaced. */
export function registerBlock(block: Block) {
  if (block.number < 2 || block.number > 4) return;
  PROGRAM.blocks[block.number - 1] = { ...block, status: 'loaded' };
  rebuildIndex();
}

export function unregisterBlock(n: number) {
  if (n < 2 || n > 4) return;
  PROGRAM.blocks[n - 1] = lockedBlock(n);
  rebuildIndex();
}

/** Make the registry match the set of imported blocks in the store. */
export function syncImportedBlocks(blocks: Block[]) {
  for (const n of [2, 3, 4]) {
    const b = blocks.find((x) => x.number === n);
    if (b) PROGRAM.blocks[n - 1] = { ...b, status: 'loaded' };
    else PROGRAM.blocks[n - 1] = lockedBlock(n);
  }
  rebuildIndex();
}

export function findSession(id: string) {
  return SESSION_INDEX.get(id);
}

export function allExercises() {
  return ALL_SESSIONS.flatMap(({ session, day, week }) =>
    session.sections.flatMap((section) => section.exercises.map((exercise) => ({ exercise, section, session, day, week }))),
  );
}

export function warmupTrack(id: string, blockNumber?: number) {
  const own = PROGRAM.blocks.find((b) => b.number === blockNumber)?.warmupTracks.find((t) => t.id === id);
  if (own) return own;
  for (const b of PROGRAM.blocks) {
    const t = b.warmupTracks.find((t) => t.id === id);
    if (t) return t;
  }
  return undefined;
}
