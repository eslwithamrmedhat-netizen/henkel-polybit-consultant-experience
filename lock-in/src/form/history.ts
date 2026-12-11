/**
 * Saved form checks, on this device only (IndexedDB: the stills are too big for the app store).
 * The clip is kept too, on this device only, so the replay shows the real lift; only the most
 * recent clips are kept, and deleting a check deletes its clip.
 */
import { createStore, del, get, set, values } from 'idb-keyval';
import type { FormNotes } from '@/coach/ai';
import type { FormContext } from '@/coach/formPrompt';
import type { Still } from './pose';
import type { MovementAnalysis } from './movement';
import type { ExerciseId, FormAnalysis, PoseTrack } from './types';

interface CheckBase {
  id: string;
  createdAt: string;
  context: FormContext;
  stills: Still[];
  /** Pose model used: heavy (most accurate) or full (faster phones fallback). */
  model: 'heavy' | 'full';
  notes?: FormNotes;
  /** The tracked points (image positions only), for the replay. */
  track?: PoseTrack;
}

/** A filmed set of a lift: reps, bar speed, graded technique. Older saves have no `kind`. */
export interface LiftCheck extends CheckBase {
  kind?: 'lift';
  exercise: ExerciseId;
  analysis: FormAnalysis;
}

/** Any sport: a kick, a swing, a serve, sprint strides. Measured, never graded. */
export interface MovementCheck extends CheckBase {
  kind: 'movement';
  movement: MovementAnalysis;
}

export type SavedCheck = LiftCheck | MovementCheck;
export const isMovement = (c: SavedCheck): c is MovementCheck => c.kind === 'movement';

/** Videos analysed since the app opened (also used when a clip couldn't be saved). */
export const sessionVideos = new Map<string, Blob>();

/** Clips kept on the phone; older ones fall back to the skeleton replay. */
export const MAX_VIDEOS = 12;
/** Clips over this size aren't kept (the replay still works this session). */
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

/** Keeps a track small enough to save: image points only. */
export const slimTrack = (t: PoseTrack): PoseTrack => ({ ...t, frames: t.frames.map((f) => ({ t: f.t, img: f.img, world: null })) });

const MAX_SAVED = 30;
let store: ReturnType<typeof createStore> | null = null;
const db = () => (store ??= createStore('lockin-form', 'checks'));
let vstore: ReturnType<typeof createStore> | null = null;
const vdb = () => (vstore ??= createStore('lockin-form-video', 'clips'));

export const newCheckId = () => `fc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export async function listChecks(): Promise<SavedCheck[]> {
  const all = (await values<SavedCheck>(db())).filter((c) => c && c.id);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadCheck(id: string): Promise<SavedCheck | undefined> {
  return get<SavedCheck>(id, db());
}

export async function saveCheck(c: SavedCheck): Promise<void> {
  await set(c.id, c, db());
  const all = await listChecks();
  for (const old of all.slice(MAX_SAVED)) await deleteCheck(old.id);
  for (const old of all.slice(MAX_VIDEOS, MAX_SAVED)) await del(old.id, vdb()).catch(() => undefined);
}

export async function deleteCheck(id: string): Promise<void> {
  await del(id, db());
  await del(id, vdb()).catch(() => undefined);
  sessionVideos.delete(id);
}

/**
 * Keeps the clip for the replay. Returns false when it can't be kept (too big, storage full,
 * private browsing): the check still saves and the replay falls back to the tracked points.
 */
export async function saveVideo(id: string, clip: Blob): Promise<boolean> {
  sessionVideos.set(id, clip);
  if (clip.size > MAX_VIDEO_BYTES) return false;
  try {
    await navigator.storage?.persist?.().catch(() => false);
    await set(id, clip, vdb());
    return true;
  } catch {
    return false;
  }
}

export async function loadVideo(id: string): Promise<Blob | undefined> {
  const live = sessionVideos.get(id);
  if (live) return live;
  try {
    const b = await get<Blob>(id, vdb());
    return b instanceof Blob ? b : undefined;
  } catch {
    return undefined;
  }
}
