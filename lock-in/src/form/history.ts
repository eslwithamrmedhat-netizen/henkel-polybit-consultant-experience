/**
 * Saved form checks, on this device only (IndexedDB: the stills are too big for the app store).
 * The video itself is never kept.
 */
import { createStore, del, get, set, values } from 'idb-keyval';
import type { FormNotes } from '@/coach/ai';
import type { FormContext } from '@/coach/formPrompt';
import type { Still } from './pose';
import type { ExerciseId, FormAnalysis, PoseTrack } from './types';

export interface SavedCheck {
  id: string;
  createdAt: string;
  exercise: ExerciseId;
  context: FormContext;
  analysis: FormAnalysis;
  stills: Still[];
  /** Pose model used: heavy (most accurate) or full (faster phones fallback). */
  model: 'heavy' | 'full';
  notes?: FormNotes;
  /** The tracked points (image positions only), for the replay. */
  track?: PoseTrack;
}

/** Videos analysed since the app opened, for the replay over the real footage. Never stored. */
export const sessionVideos = new Map<string, Blob>();

/** Keeps a track small enough to save: image points only. */
export const slimTrack = (t: PoseTrack): PoseTrack => ({ ...t, frames: t.frames.map((f) => ({ t: f.t, img: f.img, world: null })) });

const MAX_SAVED = 30;
let store: ReturnType<typeof createStore> | null = null;
const db = () => (store ??= createStore('lockin-form', 'checks'));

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
  for (const old of all.slice(MAX_SAVED)) await del(old.id, db());
}

export async function deleteCheck(id: string): Promise<void> {
  await del(id, db());
}
