import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import type { HealthDay } from '@/native/health';
import type { WhoopDay } from '@/native/whoop';
import type { ISODate } from '@/domain/dates';
import type { ReadinessState } from '@/domain/readiness';
import type { Block } from '@/program/types';
import { syncImportedBlocks } from '@/program/program';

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
  returnDate?: ISODate;
  startDate?: ISODate;
  maxes: { deadlift?: string; clean?: string; frontSquat?: string };
  sound: boolean;
  /** Developer time-travel override. */
  devDate?: ISODate;
  showDev: boolean;
  /** Show affirmation lines in the app and in notifications. */
  affirmations?: boolean;
  /** Other sports you do alongside the program, and the days you usually do them (1 = Mon … 7 = Sun). */
  sports?: Record<Sport, { enabled: boolean; days: number[] }>;
  notifications?: NotificationSettings;
}

export type Sport = 'kickboxing' | 'football';

/** Kickboxing / football on top of the program. Tracked for load & fuel — never for XP. */
export interface ExtraActivity {
  id: string;
  sport: Sport;
  kind: string;
  minutes: number;
  rpe: number;
  timing: 'before' | 'after' | 'separate';
  /** Calories from the watch (Apple Health / Garmin), when available. */
  deviceKcal?: number;
  source: 'manual' | 'health';
  healthStart?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  /** "HH:MM" local times */
  morning: string;
  session: string;
  night: string;
  evening: string;
  weekly: string; // Sundays
  types: {
    mission: boolean;
    session: boolean;
    night: boolean;
    evening: boolean;
    followups: boolean;
    weekly: boolean;
    rest: boolean;
  };
}

export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  enabled: false,
  morning: '07:00',
  session: '17:30',
  night: '19:30',
  evening: '21:00',
  weekly: '19:00',
  types: { mission: true, session: true, night: true, evening: true, followups: true, weekly: true, rest: false },
};

export interface ImportedBlock {
  block: Block;
  rawText: string;
  fileName: string;
  importedAt: string;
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
}

export const initialState: LockInState = {
  version: 1,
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
  importState: (s: LockInState) => void;
  reset: () => void;
}

const emptySession = (): SessionLog => ({ status: 'in_progress', warmup: {}, exercises: {} });

export const useStore = create<LockInState & Actions>()(
  persist(
    (set) => ({
      ...initialState,
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      setMax: (k, v) => set((s) => ({ settings: { ...s.settings, maxes: { ...s.settings.maxes, [k]: v } } })),
      startSession: (id, date) =>
        set((s) => {
          const existing = s.sessions[id];
          if (existing && existing.status !== 'recovery') return s;
          return { sessions: { ...s.sessions, [id]: { ...emptySession(), startedAt: Date.now(), date } } };
        }),
      updateSession: (id, fn) =>
        set((s) => ({ sessions: { ...s.sessions, [id]: fn(s.sessions[id] ?? emptySession()) } })),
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
      acknowledgeWeek: (w) =>
        set((s) => ({ weeksAcknowledged: Array.from(new Set([...s.weeksAcknowledged, w])) })),
      acknowledgeBlock: (b) =>
        set((s) => ({ blockAcknowledged: Array.from(new Set([...s.blockAcknowledged, b])) })),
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
      setIntegration: (k, p) =>
        set((s) => ({ integrations: { ...s.integrations, [k]: { enabled: false, ...s.integrations[k], ...p } } })),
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
      importState: (incoming) =>
        set(() => {
          syncImportedBlocks(Object.values(incoming.importedBlocks ?? {}).map((x) => x.block));
          return { ...initialState, ...incoming };
        }),
      reset: () =>
        set(() => {
          syncImportedBlocks([]);
          return { ...initialState };
        }),
    }),
    {
      name: 'lockin.v1',
      storage: createJSONStorage(() => (Capacitor.isNativePlatform() ? nativeStorage : localStorage)),
      version: 1,
      partialize: (s) => {
        // Persist data only (actions are recreated).
        const { version, settings, sessions, readiness, retests, reschedule, physique, photoKeys, nutrition, weeksAcknowledged, blockAcknowledged, hswRestricted, importedBlocks, devices, integrations, extras } = s;
        return { version, settings, sessions, readiness, retests, reschedule, physique, photoKeys, nutrition, weeksAcknowledged, blockAcknowledged, hswRestricted, importedBlocks, devices, integrations, extras };
      },
      // imported programs must be registered before anything reads the schedule
      onRehydrateStorage: () => (s) => {
        if (s) syncImportedBlocks(Object.values(s.importedBlocks ?? {}).map((x) => x.block));
      },
    },
  ),
);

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
