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

/** The owner's own 16-week build. Not part of the product: it loads only on installs that ran it. */
export const DEFAULT_PROGRAM_ID = '16-week-hybrid-build';
export const DEFAULT_PROGRAM_NAME = '16-WEEK HYBRID BUILD';
export const NO_PROGRAM_ID = 'none';

/**
 * The program the app is running. A mutable singleton so every screen reads the live one.
 * Three states: no program yet (the person picks coach / AI / upload), the personal 16-week
 * build (with any imported blocks), or a program from the coach or an upload.
 */
export const PROGRAM: Program = {
  id: NO_PROGRAM_ID,
  name: '',
  totalWeeks: 0,
  blocks: [],
};

let importedBlocks: Block[] = [];
let customProgram: Program | null = null;
/** Block 1 of the personal build, once its chunk has loaded. */
let personalBlock1: Block | null = null;
let personalOn = false;

/** True while a coach-written or uploaded program is running. */
export function isCustomProgram(): boolean {
  return customProgram !== null;
}

/** The personal build's hand-written block-1 rules (rehab, re-tests, block review) only apply to it. */
export function isPersonalProgram(): boolean {
  return customProgram === null && personalOn && personalBlock1 !== null;
}

/** False until the person has a program: then the app shows the three ways to get one. */
export function hasProgram(): boolean {
  return customProgram !== null || isPersonalProgram();
}

/** Hand block 1 of the personal build to the registry (tests and the lazy loader). */
export function providePersonal(block: Block) {
  personalBlock1 = block;
  apply();
}

let personalLoad: Promise<void> | null = null;

/** Turn the personal build on or off. On loads its chunk; await `programReady()` before reading it. */
export function setPersonalActive(on: boolean) {
  personalOn = on;
  if (on && !personalBlock1 && !personalLoad)
    personalLoad = import('./block1')
      .then((m) => providePersonal(m.BLOCK1))
      .catch(() => undefined)
      .finally(() => {
        personalLoad = null;
      });
  apply();
}

/** Resolves once any program chunk that was asked for has loaded. */
export function programReady(): Promise<void> {
  return personalLoad ?? Promise.resolve();
}

/** The loaded personal block 1, for screens that only exist for the personal build. */
export function personalBlock(): Block | null {
  return personalBlock1;
}

export const LOCKED_LABEL = 'LOCKED — PROGRAM NOT YET LOADED';

const EMPTY_BLOCK: Block = { ...lockedBlock(1), weekNumbers: [] };

export function blockForWeek(week: number): Block {
  return PROGRAM.blocks.find((b) => b.weekNumbers.includes(week)) ?? PROGRAM.blocks[0] ?? EMPTY_BLOCK;
}

export function getWeek(week: number): Week | undefined {
  return blockForWeek(week).weeks.find((w) => w.number === week);
}

export function isWeekLoaded(week: number): boolean {
  return !!getWeek(week);
}

/** Last week that has programming loaded. */
export function lastLoadedWeek(): number {
  return Math.max(0, ...PROGRAM.blocks.flatMap((b) => b.weeks.map((w) => w.number)));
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
  } else if (personalOn && personalBlock1) {
    PROGRAM.id = DEFAULT_PROGRAM_ID;
    PROGRAM.name = DEFAULT_PROGRAM_NAME;
    PROGRAM.totalWeeks = 16;
    PROGRAM.blocks = [
      personalBlock1,
      ...[2, 3, 4].map((n) => {
        const b = importedBlocks.find((x) => x.number === n);
        return b ? { ...b, status: 'loaded' as const } : lockedBlock(n);
      }),
    ];
  } else {
    PROGRAM.id = NO_PROGRAM_ID;
    PROGRAM.name = '';
    PROGRAM.totalWeeks = 0;
    PROGRAM.blocks = [];
  }
  rebuildIndex();
}

/** Load an imported block (2–4) of the personal build. Block 1 is hand-verified; it can't be replaced. */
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

/** Run a coach-written or uploaded program, or with null go back to the personal build (if on) or to no program. */
export function activateCustomProgram(program: Program | null) {
  customProgram = program;
  apply();
}

export function findSession(id: string) {
  return SESSION_INDEX.get(id);
}

export function allExercises() {
  return ALL_SESSIONS.flatMap(({ session, day, week }) => session.sections.flatMap((section) => section.exercises.map((exercise) => ({ exercise, section, session, day, week }))));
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
