/**
 * Movement lab results, on this device only (IndexedDB). Unlike form checks, the 3D estimate is
 * kept: it shapes the 3D view. The clip is kept for the most recent results only.
 */
import { clear, createStore, del, get, set, values } from 'idb-keyval';
import type { LabResult } from './types';

const MAX_SAVED = 40;
const MAX_VIDEOS = 10;
const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

let store: ReturnType<typeof createStore> | null = null;
const db = () => (store ??= createStore('lockin-lab', 'results'));
let vstore: ReturnType<typeof createStore> | null = null;
const vdb = () => (vstore ??= createStore('lockin-lab-video', 'clips'));

/** Clips analysed since the app opened (also when one couldn't be saved). */
const sessionVideos = new Map<string, Blob>();

export const newLabId = () => `lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export async function listLab(): Promise<LabResult[]> {
  const all = (await values<LabResult>(db())).filter((r) => r && r.id);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const loadLab = (id: string) => get<LabResult>(id, db());

export async function saveLab(r: LabResult): Promise<void> {
  await set(r.id, r, db());
  const all = await listLab();
  for (const old of all.slice(MAX_SAVED)) await deleteLab(old.id);
  for (const old of all.slice(MAX_VIDEOS, MAX_SAVED)) await del(old.id, vdb()).catch(() => undefined);
}

/** Saves a changed result (e.g. left and right swapped) without pruning. */
export const updateLab = (r: LabResult) => set(r.id, r, db());

export async function deleteLab(id: string): Promise<void> {
  await del(id, db());
  await del(id, vdb()).catch(() => undefined);
  sessionVideos.delete(id);
}

export async function saveLabVideo(id: string, clip: Blob): Promise<boolean> {
  sessionVideos.set(id, clip);
  if (clip.size > MAX_VIDEO_BYTES) return false;
  try {
    await set(id, clip, vdb());
    return true;
  } catch {
    return false;
  }
}

export async function loadLabVideo(id: string): Promise<Blob | undefined> {
  const live = sessionVideos.get(id);
  if (live) return live;
  try {
    const b = await get<Blob>(id, vdb());
    return b instanceof Blob ? b : undefined;
  } catch {
    return undefined;
  }
}

/** Reset data: every result and clip. */
export async function clearLab(): Promise<void> {
  sessionVideos.clear();
  await clear(db()).catch(() => undefined);
  await clear(vdb()).catch(() => undefined);
}
