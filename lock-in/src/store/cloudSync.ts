/**
 * claude.ai Artifact mode: mirror the whole store into the viewer's PRIVATE db subtree
 * (data/users/<id>/…), so training logs survive a cleared browser and follow the
 * viewer across devices. Browser storage stays the fast local copy.
 *
 * Layout: data/users/<id>/meta {parts, savedAt, v} + data/users/<id>/p0…pN {s: chunk}.
 * Chunks stay well under the 256 KiB document cap; only changed chunks are rewritten.
 */
import { snapshot, useStore, type LockInState } from './store';

type Doc = { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>): Promise<void> };
type Db = { doc(path: string): Doc };
type User = { id(): Promise<string | null> };
type ClaudeUse = { use(name: string): Promise<unknown> };

const CHUNK = 90_000;
const LOCAL_SAVED = 'lockin.cloud.savedAt';
let db: Db | null = null;
let uid: string | null = null;
const written = new Map<number, string>();
let writing = false;
let pending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let applyingRemote = false;

export const cloudStatus = { available: false, lastSync: 0, error: '' };

const base = () => `data/users/${uid}`;
const localSavedAt = () => Number(localStorage.getItem(LOCAL_SAVED) ?? 0);

async function readRemote(): Promise<{ state: LockInState; savedAt: number } | undefined> {
  const meta = await db!.doc(`${base()}/meta`).get();
  if (!meta.exists) return undefined;
  const m = meta.data() as { parts: number; savedAt: number };
  const parts: string[] = [];
  for (let i = 0; i < m.parts; i++) {
    const p = await db!.doc(`${base()}/p${i}`).get();
    if (!p.exists) return undefined; // interrupted write — keep local
    parts.push(String((p.data() as { s: string }).s));
  }
  parts.forEach((s, i) => written.set(i, s));
  return { state: JSON.parse(parts.join('')) as LockInState, savedAt: m.savedAt };
}

async function flush() {
  if (!db || !uid) return;
  if (writing) {
    pending = true;
    return;
  }
  writing = true;
  try {
    const json = JSON.stringify(snapshot());
    const chunks: string[] = [];
    for (let i = 0; i < json.length; i += CHUNK) chunks.push(json.slice(i, i + CHUNK));
    for (let i = 0; i < chunks.length; i++) {
      if (written.get(i) === chunks[i]) continue;
      await db.doc(`${base()}/p${i}`).set({ s: chunks[i] });
      written.set(i, chunks[i]);
    }
    const savedAt = Date.now();
    await db.doc(`${base()}/meta`).set({ parts: chunks.length, savedAt, v: 1 });
    localStorage.setItem(LOCAL_SAVED, String(savedAt));
    cloudStatus.lastSync = savedAt;
    cloudStatus.error = '';
  } catch (e) {
    cloudStatus.error = (e as { code?: string })?.code ?? 'error';
  } finally {
    writing = false;
    if (pending) {
      pending = false;
      schedule();
    }
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(flush, 4000);
}

async function pullIfNewer() {
  try {
    const remote = await readRemote();
    if (remote && remote.savedAt > localSavedAt()) {
      applyingRemote = true;
      useStore.getState().importState(remote.state);
      applyingRemote = false;
      localStorage.setItem(LOCAL_SAVED, String(remote.savedAt));
      cloudStatus.lastSync = remote.savedAt;
    }
  } catch (e) {
    cloudStatus.error = (e as { code?: string })?.code ?? 'error';
  }
}

/** Resolves once the cloud copy (if any) has been applied — or after 6 s, whichever first. */
export function initCloudSync(): Promise<void> {
  const claude = (window as unknown as { claude?: ClaudeUse }).claude;
  if (!claude?.use) return Promise.resolve();
  const ready = (async () => {
    const [d, u] = await Promise.all([claude.use('db') as Promise<Db | null>, claude.use('user') as Promise<User | null>]);
    if (!d || !u) return;
    uid = await u.id();
    if (!uid) return;
    db = d;
    cloudStatus.available = true;
    await pullIfNewer();
    useStore.subscribe(() => {
      if (!applyingRemote) schedule();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        clearTimeout(timer);
        flush();
      } else pullIfNewer();
    });
    // first visit with existing local data: upload it
    if (!localSavedAt() && useStore.getState().settings.onboarded) schedule();
  })().catch(() => undefined);
  return Promise.race([ready, new Promise<void>((r) => setTimeout(r, 6000))]);
}
