import { create } from 'zustand';
import { persist, createJSONStorage, type PersistStorage, type StateStorage } from 'zustand/middleware';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import type { HealthDay } from '@/native/health';
import type { WhoopDay } from '@/native/whoop';
import type { ISODate } from '@/domain/dates';
import type { ReadinessState } from '@/domain/readiness';
import type { Block } from '@/program/types';
import { activateCustomProgram, setPersonalActive, syncImportedBlocks } from '@/program/program';
import type { CoachAnswers, CoachSource, GeneratedPlan } from '@/coach/types';
import { programFor } from '@/coach/library';

/* ─────────── user-log types ─────────── */

export interface SetLog {
  load?: string;
  reps?: string;
  rpe?: string;
  distance?: string;
  done?: boolean;
}

export interface ExerciseLog {
  sets: SetLog[];
}

export interface ScoreLog {
  rounds?: string;
  reps?: string;
  time?: string;
  /** Per-round / per-window values (slowest round, DU windows). */
  parts?: string[];
  total?: string;
  secondary?: string;
  split?: string;
  min1?: string;
  min14?: string;
  capped?: boolean;
}

export type Feel = 'great' | 'normal' | 'hard' | 'bad';
export type SessionStatus = 'in_progress' | 'complete' | 'recovery';

export interface SessionLog {
  status: SessionStatus;
  startedAt?: number;
  completedAt?: number;
  /** ISO date the session was performed on. */
  date?: ISODate;
  elapsedSec?: number;
  warmup: Record<string, boolean>;
  exercises: Record<string, ExerciseLog>;
  skill?: Record<string, string>;
  score?: ScoreLog;
  /** Highest pain reported this session for its stop rule (0–10). */
  pain?: number;
  stopRuleFired?: boolean;
  feel?: Feel;
  note?: string;
}

export interface DeviceSnapshot {
  zone?: ReadinessState;
  reasons: string[];
  recovery?: number;
  hrvRmssd?: number;
  hrvSdnn?: number;
  restingHR?: number;
  sleepHours?: number;
}

export interface DeviceDay {
  date: ISODate;
  whoop?: Omit<WhoopDay, 'date'>;
  health?: Omit<HealthDay, 'date'>;
}

export interface ReadinessLog {
  date: ISODate;
  /** State from the five answers alone (before device data). */
  subjective?: ReadinessState;
  device?: DeviceSnapshot;
  sleep: number;
  energy: number;
  stress: number;
  soreness: number;
  motivation: number;
  bodyweight?: string;
  concern?: boolean;
  concernTypes?: string[];
  state: ReadinessState;
}

export interface RetestLog {
  overhead: { painDuring?: number; painMorning?: number; plateHold?: boolean };
  quad: { tightTonight?: number; tight24?: number; tight48?: number; week1?: number; escalation?: boolean };
  running: { calvesOk?: boolean };
  notes?: string;
}

export interface PhysiqueEntry {
  date: ISODate;
  bodyweight?: string;
  waist?: string;
}

export interface NutritionDay {
  protein?: boolean;
  water?: number;
  meals?: number;
  carbQuality?: 'good' | 'ok' | 'poor';
}

export interface Settings {
  onboarded: boolean;
  /** What the person likes to be called, shown on the welcome page. */
  name?: string;
  /** How they use LOCK IN: training themselves, or coaching others. */
  role?: 'athlete' | 'coach';
  /** Where the welcome page's weather is for (rounded location or a typed city). */
  place?: { lat: number; lon: number; label: string };
  /** Open on the welcome page each time the app starts (default on). */
  welcome?: boolean;
  /** The owner's own 16-week build is loaded (installs that ran it before it left the product, or turned on in Dev). */
  personal?: boolean;
  returnDate?: ISODate;
  startDate?: ISODate;
  maxes: { deadlift?: string; clean?: string; frontSquat?: string };
  sound: boolean;
  /** Developer time-travel override. */
  devDate?: ISODate;
  showDev: boolean;
  /** Show affirmation lines in the app and in notifications. */
  affirmations?: boolean;
  /** Tool ids pinned to Today and the top of More (unset = the default set). */
  quickTools?: string[];
  /** Other activities you do alongside the program (catalogue or your own ids), and the days you usually do them (1 = Mon … 7 = Sun). */
  sports?: Record<Sport, { enabled: boolean; days: number[] }>;
  /** Activities the user added that aren't in the catalogue. */
  customActivities?: CustomActivity[];
  notifications?: NotificationSettings;
  /** Used by the form check to turn pixels into metres. */
  heightCm?: number;
  /** Day or night look; auto follows the phone. */
  theme?: ThemeSetting;
  /** Figure drawn on the muscle map. Chosen by the user, never inferred. */
  bodyShape?: 'male' | 'female';
}

export type ThemeSetting = 'auto' | 'day' | 'night';

/** An activity id: one from the catalogue (src/domain/extra.ts) or a custom one (“c-…”). */
export type Sport = string;

export interface CustomActivity {
  id: string;
  label: string;
  intensity: 'light' | 'moderate' | 'vigorous';
  legs?: boolean;
  shoulders?: boolean;
}

/** Any other activity on top of the program. Tracked for load & fuel — never for XP. */
export interface ExtraActivity {
  id: string;
  sport: Sport;
  /** The activity's name when it was logged, so it still reads right if a custom activity is removed. */
  label?: string;
  kind: string;
  minutes: number;
  rpe: number;
  timing: 'before' | 'after' | 'separate';
  /** Calories from the watch (Apple Health / Garmin), when available. */
  deviceKcal?: number;
  /** Where it was found: Apple Health (Garmin, Strava, the Workout app…) or the WHOOP strap. */
  source: 'manual' | 'health' | 'whoop';
  /** Start of the recorded workout, so it's never offered twice. */
  healthStart?: string;
  /** WHOOP strain and heart rate for the session, when it came from the strap. */
  strain?: number;
  avgHR?: number;
}

export interface NotificationSettings {
  enabled: boolean;
  /** "HH:MM" local times */
  morning: string;
  session: string;
  night: string;
  evening: string;
  weekly: string; // Sundays
  /** Lights-out time; the wind-down reminder comes 30 minutes before. Optional on old saves. */
  bedtime?: string;
  types: {
    mission: boolean;
    session: boolean;
    night: boolean;
    evening: boolean;
    followups: boolean;
    weekly: boolean;
    rest: boolean;
    /** Reminders from WHOOP / Apple Health data. Optional on old saves (defaults on). */
    recovery?: boolean;
  };
}

export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  enabled: false,
  morning: '07:00',
  session: '17:30',
  night: '19:30',
  evening: '21:00',
  weekly: '19:00',
  bedtime: '22:30',
  types: { mission: true, session: true, night: true, evening: true, followups: true, weekly: true, rest: false, recovery: true },
};

export interface ImportedBlock {
  block: Block;
  rawText: string;
  fileName: string;
  importedAt: string;
}

/** A program written by the coach (Claude or the on-device engine). */
export interface CustomProgram {
  id: string;
  /** The cleaned plan; the week-by-week Program is rebuilt from it (see coach/library). */
  plan: GeneratedPlan;
  answers: CoachAnswers;
  source: CoachSource;
  createdAt: string;
  /** The date week 1, day 1 falls on (any weekday). */
  startDate: ISODate;
  /** Why Claude wasn't used, when the on-device coach wrote it. */
  fallbackReason?: string;
  /** Files the coach was given (names only; the files stay in the coach draft on this device). */
  files?: { name: string; kind: 'image' | 'pdf' | 'text'; note: string }[];
}

export interface CoachSettings {
  /** Your own Anthropic API key — stored on this device only. */
  apiKey?: string;
  /** A LOCK IN coach server (overrides the built-in one). */
  serverUrl?: string;
  /** Skip Claude and always use the on-device coach. */
  offline?: boolean;
}

export interface LockInState {
  version: number;
  settings: Settings;
  sessions: Record<string, SessionLog>;
  readiness: Record<ISODate, ReadinessLog>;
  retests: RetestLog;
  reschedule: Record<string, ISODate>;
  physique: PhysiqueEntry[];
  photoKeys: Record<string, ISODate>; // `${week}-${angle}` → date taken
  nutrition: { proteinTarget?: string; calorieTarget?: string; days: Record<ISODate, NutritionDay> };
  /** Extra sport sessions by date. */
  extras: Record<ISODate, ExtraActivity[]>;
  weeksAcknowledged: number[];
  blockAcknowledged: number[];
  /** Daily data from Apple Health (Garmin Instinct etc.) and WHOOP. */
  devices: Record<ISODate, DeviceDay>;
  integrations: {
    health?: { enabled: boolean; lastSync?: string; error?: string };
    whoop?: { enabled: boolean; lastSync?: string; error?: string };
  };
  /** Blocks 2–4 imported from PDFs (reviewed & activated by the user). */
  importedBlocks: Record<number, ImportedBlock>;
  /** HSW long-rule: wall-facing holds only until the week-4 re-test. */
  hswRestricted?: { since: ISODate; reason: string };
  /** Programs written by the coach, by id. */
  customPrograms: Record<string, CustomProgram>;
  /** The coach or uploaded program being followed; unset = the personal build if on, else none. */
  activeProgramId?: string;
  coach: CoachSettings;
  /** AI agents (Claude Duet, Muse, any MCP client) reading LOCK IN. Off until turned on. */
  agents?: AgentSettings;
  /** Your own video link for a movement, by demo key (see demo/match). https only. */
  demoLinks?: Record<string, string>;
}

export interface AgentSettings {
  enabled: boolean;
  /** Public id of the connection; the secret token itself stays in this device's storage only. */
  id?: string;
  /** Share journal moods (never the text). */
  shareMood?: boolean;
  lastPush?: string;
  error?: string;
}

export const initialState: LockInState = {
  version: 2,
  settings: { onboarded: false, maxes: {}, sound: true, showDev: false },
  sessions: {},
  readiness: {},
  retests: { overhead: {}, quad: {}, running: {} },
  reschedule: {},
  physique: [],
  photoKeys: {},
  nutrition: { days: {} },
  weeksAcknowledged: [],
  blockAcknowledged: [],
  importedBlocks: {},
  devices: {},
  integrations: {},
  extras: {},
  customPrograms: {},
  coach: {},
};

interface Actions {
  setSettings: (p: Partial<Settings>) => void;
  setMax: (k: keyof Settings['maxes'], v: string) => void;
  startSession: (id: string, date: ISODate) => void;
  updateSession: (id: string, fn: (s: SessionLog) => SessionLog) => void;
  setSet: (sessionId: string, exerciseId: string, idx: number, patch: Partial<SetLog>) => void;
  addSet: (sessionId: string, exerciseId: string) => void;
  completeSession: (id: string, date: ISODate, elapsedSec: number) => void;
  chooseRecovery: (id: string, date: ISODate) => void;
  clearSession: (id: string) => void;
  saveReadiness: (r: ReadinessLog) => void;
  setRetest: <K extends keyof RetestLog>(k: K, patch: Partial<RetestLog[K]> | RetestLog[K]) => void;
  moveSession: (id: string, date: ISODate | null) => void;
  addPhysique: (e: PhysiqueEntry) => void;
  removePhysique: (date: ISODate) => void;
  setPhotoKey: (key: string, date: ISODate | null) => void;
  setNutrition: (p: Partial<LockInState['nutrition']>) => void;
  setNutritionDay: (date: ISODate, p: Partial<NutritionDay>) => void;
  acknowledgeWeek: (w: number) => void;
  acknowledgeBlock: (b: number) => void;
  setHswRestricted: (v: LockInState['hswRestricted']) => void;
  activateBlock: (b: ImportedBlock) => void;
  saveExtra: (date: ISODate, a: ExtraActivity) => void;
  removeExtra: (date: ISODate, id: string) => void;
  mergeDevices: (src: 'whoop' | 'health', days: (WhoopDay | HealthDay)[]) => void;
  setIntegration: (k: 'whoop' | 'health', p: Partial<NonNullable<LockInState['integrations']['health']>>) => void;
  removeBlock: (n: number) => void;
  saveCustomProgram: (p: CustomProgram) => void;
  /** Start a saved coach program (or the 16-week build with null). */
  activateProgram: (id: string | null, startDate?: ISODate) => void;
  deleteCustomProgram: (id: string) => void;
  setCoach: (p: Partial<CoachSettings>) => void;
  setAgents: (p: Partial<AgentSettings>) => void;
  setDemoLink: (key: string, url: string | null) => void;
  importState: (s: LockInState) => void;
  reset: () => void;
}

const emptySession = (): SessionLog => ({ status: 'in_progress', warmup: {}, exercises: {} });

/**
 * The browser's storage, or a stand-in kept in memory where the browser refuses it (private windows,
 * embedded previews). Without this the store has no persist API and the app shows a blank screen.
 */
export function webStorage(): StateStorage {
  try {
    const ls = window.localStorage;
    const probe = '__lockin_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch (e) {
    if (typeof window === 'undefined') throw e; // not a browser (tests): no storage, as before
    const mem = new Map<string, string>();
    return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  }
}

/**
 * Saves the state at most every few hundred ms instead of on every change. Writing the whole
 * state (JSON of every session) on each keystroke made logging sets lag on slower phones.
 * The latest value is written at once when the page is hidden or closed, so nothing is lost.
 */
export function debouncedStorage<S>(inner: PersistStorage<S> | undefined, ms = 400): PersistStorage<S> | undefined {
  if (!inner || typeof window === 'undefined') return inner;
  let pending: { name: string; value: Parameters<PersistStorage<S>['setItem']>[1] } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!pending) return;
    const p = pending;
    pending = null;
    void inner.setItem(p.name, p.value);
  };
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  return {
    getItem: (name) => {
      flush();
      return inner.getItem(name);
    },
    setItem: (name, value) => {
      pending = { name, value };
      if (timer === undefined) timer = setTimeout(flush, ms);
    },
    removeItem: (name) => {
      pending = null;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      return inner.removeItem(name);
    },
  };
}

export const useStore = create<LockInState & Actions>()(
  persist(
    (set, get) => ({
      ...initialState,
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      setMax: (k, v) => set((s) => ({ settings: { ...s.settings, maxes: { ...s.settings.maxes, [k]: v } } })),
      startSession: (id, date) =>
        set((s) => {
          const existing = s.sessions[id];
          if (existing && existing.status !== 'recovery') return s;
          return { sessions: { ...s.sessions, [id]: { ...emptySession(), startedAt: Date.now(), date } } };
        }),
      updateSession: (id, fn) => set((s) => ({ sessions: { ...s.sessions, [id]: fn(s.sessions[id] ?? emptySession()) } })),
      setSet: (sessionId, exerciseId, idx, patch) =>
        set((s) => {
          const sess = s.sessions[sessionId] ?? emptySession();
          const ex = sess.exercises[exerciseId] ?? { sets: [] };
          const sets = [...ex.sets];
          sets[idx] = { ...(sets[idx] ?? {}), ...patch };
          return {
            sessions: {
              ...s.sessions,
              [sessionId]: { ...sess, exercises: { ...sess.exercises, [exerciseId]: { sets } } },
            },
          };
        }),
      addSet: (sessionId, exerciseId) =>
        set((s) => {
          const sess = s.sessions[sessionId] ?? emptySession();
          const ex = sess.exercises[exerciseId] ?? { sets: [] };
          return {
            sessions: {
              ...s.sessions,
              [sessionId]: {
                ...sess,
                exercises: { ...sess.exercises, [exerciseId]: { sets: [...ex.sets, {}] } },
              },
            },
          };
        }),
      completeSession: (id, date, elapsedSec) =>
        set((s) => ({
          sessions: {
            ...s.sessions,
            [id]: { ...(s.sessions[id] ?? emptySession()), status: 'complete', completedAt: Date.now(), date, elapsedSec },
          },
        })),
      chooseRecovery: (id, date) =>
        set((s) => ({
          sessions: { ...s.sessions, [id]: { ...emptySession(), status: 'recovery', date, completedAt: Date.now() } },
        })),
      clearSession: (id) =>
        set((s) => {
          const next = { ...s.sessions };
          delete next[id];
          return { sessions: next };
        }),
      saveReadiness: (r) => set((s) => ({ readiness: { ...s.readiness, [r.date]: r } })),
      setRetest: (k, patch) =>
        set((s) => ({
          retests: {
            ...s.retests,
            [k]: typeof patch === 'object' && patch !== null ? { ...(s.retests[k] as object), ...patch } : patch,
          },
        })),
      moveSession: (id, date) =>
        set((s) => {
          const next = { ...s.reschedule };
          if (date) next[id] = date;
          else delete next[id];
          return { reschedule: next };
        }),
      addPhysique: (e) =>
        set((s) => ({
          physique: [...s.physique.filter((p) => p.date !== e.date), e].sort((a, b) => a.date.localeCompare(b.date)),
        })),
      removePhysique: (date) => set((s) => ({ physique: s.physique.filter((p) => p.date !== date) })),
      setPhotoKey: (key, date) =>
        set((s) => {
          const next = { ...s.photoKeys };
          if (date) next[key] = date;
          else delete next[key];
          return { photoKeys: next };
        }),
      setNutrition: (p) => set((s) => ({ nutrition: { ...s.nutrition, ...p } })),
      setNutritionDay: (date, p) =>
        set((s) => ({
          nutrition: { ...s.nutrition, days: { ...s.nutrition.days, [date]: { ...s.nutrition.days[date], ...p } } },
        })),
      acknowledgeWeek: (w) => set((s) => ({ weeksAcknowledged: Array.from(new Set([...s.weeksAcknowledged, w])) })),
      acknowledgeBlock: (b) => set((s) => ({ blockAcknowledged: Array.from(new Set([...s.blockAcknowledged, b])) })),
      setHswRestricted: (v) => set(() => ({ hswRestricted: v })),
      saveExtra: (date, a) =>
        set((s) => {
          const list = (s.extras[date] ?? []).filter((x) => x.id !== a.id);
          return { extras: { ...s.extras, [date]: [...list, a] } };
        }),
      removeExtra: (date, id) =>
        set((s) => {
          const list = (s.extras[date] ?? []).filter((x) => x.id !== id);
          const extras = { ...s.extras };
          if (list.length) extras[date] = list;
          else delete extras[date];
          return { extras };
        }),
      mergeDevices: (src, days) =>
        set((s) => {
          const devices = { ...s.devices };
          for (const d of days) {
            const { date, ...rest } = d;
            devices[date] = { ...(devices[date] ?? { date }), [src]: rest };
          }
          return { devices };
        }),
      setIntegration: (k, p) => set((s) => ({ integrations: { ...s.integrations, [k]: { enabled: false, ...s.integrations[k], ...p } } })),
      activateBlock: (b) =>
        set((s) => {
          const importedBlocks = { ...s.importedBlocks, [b.block.number]: b };
          syncImportedBlocks(Object.values(importedBlocks).map((x) => x.block));
          return { importedBlocks };
        }),
      removeBlock: (n) =>
        set((s) => {
          const importedBlocks = { ...s.importedBlocks };
          delete importedBlocks[n];
          syncImportedBlocks(Object.values(importedBlocks).map((x) => x.block));
          return { importedBlocks };
        }),
      saveCustomProgram: (p) => set((s) => ({ customPrograms: { ...s.customPrograms, [p.id]: p } })),
      activateProgram: (id, startDate) =>
        set((s) => {
          const p = id ? s.customPrograms[id] : undefined;
          if (!p) {
            activateCustomProgram(null);
            return { activeProgramId: undefined };
          }
          const next = startDate ? { ...p, startDate } : p;
          activateCustomProgram(programFor(next));
          return { activeProgramId: p.id, customPrograms: { ...s.customPrograms, [p.id]: next } };
        }),
      deleteCustomProgram: (id) =>
        set((s) => {
          const customPrograms = { ...s.customPrograms };
          delete customPrograms[id];
          // Drop the program's session logs too: their ids are unique to it.
          const sessions = Object.fromEntries(Object.entries(s.sessions).filter(([k]) => !k.startsWith(`${id}-`)));
          const reschedule = Object.fromEntries(Object.entries(s.reschedule).filter(([k]) => !k.startsWith(`${id}-`)));
          if (s.activeProgramId === id) activateCustomProgram(null);
          return { customPrograms, sessions, reschedule, activeProgramId: s.activeProgramId === id ? undefined : s.activeProgramId };
        }),
      setCoach: (p) => set((s) => ({ coach: { ...s.coach, ...p } })),
      setAgents: (p) => set((s) => ({ agents: { enabled: false, ...s.agents, ...p } })),
      setDemoLink: (key, url) =>
        set((s) => {
          const next = { ...s.demoLinks };
          if (url) next[key] = url;
          else delete next[key];
          return { demoLinks: next };
        }),
      importState: (incoming) =>
        set(() => {
          const merged = { ...initialState, ...migrateState(incoming) };
          setPersonalActive(!!merged.settings.personal);
          syncImportedBlocks(Object.values(merged.importedBlocks ?? {}).map((x) => x.block));
          const active = merged.activeProgramId ? merged.customPrograms[merged.activeProgramId] : undefined;
          activateCustomProgram(active ? programFor(active) : null);
          // A backup never carries an API key, so keep the one on this device.
          return { ...merged, coach: { ...merged.coach, apiKey: get().coach.apiKey } };
        }),
      reset: () =>
        set(() => {
          setPersonalActive(false);
          syncImportedBlocks([]);
          activateCustomProgram(null);
          return { ...initialState };
        }),
    }),
    {
      name: 'lockin.v1',
      storage: debouncedStorage(createJSONStorage(() => (Capacitor.isNativePlatform() ? nativeStorage : webStorage()))),
      partialize: (s) => {
        // Persist data only (actions are recreated).
        const {
          version,
          settings,
          sessions,
          readiness,
          retests,
          reschedule,
          physique,
          photoKeys,
          nutrition,
          weeksAcknowledged,
          blockAcknowledged,
          hswRestricted,
          importedBlocks,
          devices,
          integrations,
          extras,
          customPrograms,
          activeProgramId,
          coach,
          agents,
          demoLinks,
        } = s;
        return {
          version,
          settings,
          sessions,
          readiness,
          retests,
          reschedule,
          physique,
          photoKeys,
          nutrition,
          weeksAcknowledged,
          blockAcknowledged,
          hswRestricted,
          importedBlocks,
          devices,
          integrations,
          extras,
          customPrograms,
          activeProgramId,
          coach,
          agents,
          demoLinks,
        };
      },
      // Version 2: the 16-week build stopped being everyone's default. Installs that ran it keep it.
      version: 2,
      migrate: (persisted) => migrateState(persisted as Partial<LockInState>) as unknown as LockInState & Actions,
      // imported programs must be registered before anything reads the schedule
      onRehydrateStorage: () => (s) => {
        if (!s) return;
        setPersonalActive(!!s.settings?.personal);
        syncImportedBlocks(Object.values(s.importedBlocks ?? {}).map((x) => x.block));
        const active = s.activeProgramId ? s.customPrograms?.[s.activeProgramId] : undefined;
        activateCustomProgram(active ? programFor(active) : null);
      },
    },
  ),
);

/**
 * Older saves (version 1) ran the 16-week build by default, so a save that was set up keeps it
 * as its personal program. New installs start with no program.
 */
export function migrateState<T extends Partial<LockInState>>(s: T): T {
  if (!s || typeof s !== 'object') return s;
  if ((s.version ?? 1) >= 2 || !s.settings) return { ...s, version: 2 };
  const ranBuild = s.settings.onboarded && s.settings.personal === undefined;
  return { ...s, version: 2, settings: ranBuild ? { ...s.settings, personal: true } : s.settings };
}

/** Plain data snapshot (for exports & pure metric functions). */
export function snapshot(): LockInState {
  const s = useStore.getState();
  return {
    version: s.version,
    settings: s.settings,
    sessions: s.sessions,
    readiness: s.readiness,
    retests: s.retests,
    reschedule: s.reschedule,
    physique: s.physique,
    photoKeys: s.photoKeys,
    nutrition: s.nutrition,
    weeksAcknowledged: s.weeksAcknowledged,
    blockAcknowledged: s.blockAcknowledged,
    hswRestricted: s.hswRestricted,
    importedBlocks: s.importedBlocks,
    devices: s.devices,
    integrations: s.integrations,
    extras: s.extras,
    customPrograms: s.customPrograms,
    activeProgramId: s.activeProgramId,
    // Exports and backups never include the API key.
    coach: { ...s.coach, apiKey: undefined },
    agents: s.agents,
    demoLinks: s.demoLinks,
  };
}

/**
 * On iOS the store lives in native app storage (UserDefaults via Preferences), which the
 * system never evicts — unlike WebView localStorage.
 */
const nativeStorage: StateStorage = {
  getItem: async (k) => (await Preferences.get({ key: k })).value,
  setItem: async (k, v) => {
    await Preferences.set({ key: k, value: v });
  },
  removeItem: async (k) => {
    await Preferences.remove({ key: k });
  },
};
