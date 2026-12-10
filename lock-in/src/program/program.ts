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

export const DEFAULT_PROGRAM_ID = '16-week-hybrid-build';
export const DEFAULT_PROGRAM_NAME = '16-WEEK HYBRID BUILD';

/**
 * The program the app is running. A mutable singleton so every screen reads the live one:
 * the built-in 16-week build (with any imported blocks), or a program written by the coach.
 */
export const PROGRAM: Program = {
  id: DEFAULT_PROGRAM_ID,
  name: DEFAULT_PROGRAM_NAME,
  totalWeeks: 16,
  blocks: [BLOCK1, lockedBlock(2), lockedBlock(3), lockedBlock(4)],
};

let importedBlocks: Block[] = [];
let customProgram: Program | null = null;

/** True while a coach-written program is running instead of the 16-week build. */
export function isCustomProgram(): boolean {
  return customProgram !== null;
}

/** The built-in program's hand-written block-1 rules (rehab, re-tests) only apply to it. */
export function isDefaultProgram(): boolean {
  return customProgram === null;
}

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

function apply() {
  if (customProgram) {
    PROGRAM.id = customProgram.id;
    PROGRAM.name = customProgram.name;
    PROGRAM.totalWeeks = customProgram.totalWeeks;
    PROGRAM.blocks = customProgram.blocks;
  } else {
    PROGRAM.id = DEFAULT_PROGRAM_ID;
    PROGRAM.name = DEFAULT_PROGRAM_NAME;
    PROGRAM.totalWeeks = 16;
    PROGRAM.blocks = [BLOCK1, ...[2, 3, 4].map((n) => {
      const b = importedBlocks.find((x) => x.number === n);
      return b ? { ...b, status: 'loaded' as const } : lockedBlock(n);
    })];
  }
  rebuildIndex();
}

/** Load an imported block (2–4). Block 1 is built in and hand-verified; it can't be replaced. */
export function registerBlock(block: Block) {
  if (block.number < 2 || block.number > 4) return;
  importedBlocks = [...importedBlocks.filter((b) => b.number !== block.number), block];
  apply();
}

export function unregisterBlock(n: number) {
  if (n < 2 || n > 4) return;
  importedBlocks = importedBlocks.filter((b) => b.number !== n);
  apply();
}

/** Make the registry match the set of imported blocks in the store. */
export function syncImportedBlocks(blocks: Block[]) {
  importedBlocks = blocks.filter((b) => b.number >= 2 && b.number <= 4);
  apply();
}

/** Run a coach-written program, or go back to the 16-week build with null. */
export function activateCustomProgram(program: Program | null) {
  customProgram = program;
  apply();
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
