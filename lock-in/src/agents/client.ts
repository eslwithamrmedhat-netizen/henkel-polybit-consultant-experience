/**
 * The device side of agent sharing. The token is made here and kept in this device's own storage,
 * outside the app state, so it never goes into backups, exports or cloud sync.
 */
import { useEffect } from 'react';
import { loadMind } from '@/mind/store';
import { snapshot, useStore } from '@/store/store';
import { buildSnapshot } from './share';

const TOKEN_KEY = 'lockin.agentToken';
const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const CONFIGURED = (env.VITE_AGENTS_URL || '').replace(/\/+$/, '');

/** Absolute base of the agents API, or null when the app runs somewhere a relative path can't reach it. */
export function agentsBase(origin = typeof location !== 'undefined' ? location.origin : ''): string | null {
  if (CONFIGURED) return CONFIGURED;
  return /^https?:\/\//.test(origin) ? `${origin}/api/agents` : null;
}

export function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked: the link still works until the app is closed */
  }
}

/** 32 random bytes, base64url (43 characters). */
export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export const mcpLink = (base: string, token: string) => `${base}/mcp/${token}`;

const NOT_SET_UP = 'The agents server isn’t set up where this app is hosted.';

async function call(base: string, token: string, method: 'POST' | 'DELETE', body?: unknown) {
  let res: Response;
  try {
    res = await fetch(`${base}/sync`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Couldn’t reach the server. Check your connection and try again.');
  }
  // A host without the function can answer 200 with its HTML page, so only a real reply counts.
  const reply = (await res.json().catch(() => null)) as { ok?: boolean } | null;
  if (res.ok && reply?.ok === true) return;
  throw new Error(res.status === 404 || !reply ? NOT_SET_UP : `The server said ${res.status}.`);
}

/** Sharing is on only where this device also holds the link (a restored or synced copy may not). */
export function agentsConnected(agents: { enabled: boolean } | undefined): boolean {
  return !!agents?.enabled && !!readToken();
}

async function currentSnapshot() {
  const st = useStore.getState();
  const journal = st.agents?.shareMood ? (await loadMind()).entries : [];
  return buildSnapshot(snapshot(), journal);
}

/** Upload what's shared now. Returns false (and records why) when it couldn't. */
export async function pushNow(): Promise<boolean> {
  const st = useStore.getState();
  const base = agentsBase();
  const token = readToken();
  if (!st.agents?.enabled || !base || !token) return false;
  try {
    await call(base, token, 'POST', { snapshot: await currentSnapshot() });
    st.setAgents({ lastPush: new Date().toISOString(), error: undefined });
    return true;
  } catch (e) {
    st.setAgents({ error: e instanceof Error ? e.message : 'Couldn’t reach the server.' });
    return false;
  }
}

/**
 * Turn sharing on with a fresh link. Sharing only switches on once the first upload has worked;
 * any previous link is then deleted.
 */
export async function connect(): Promise<string> {
  const base = agentsBase();
  if (!base) throw new Error(NOT_SET_UP);
  const token = newToken();
  await call(base, token, 'POST', { snapshot: await currentSnapshot() });
  const old = readToken();
  writeToken(token);
  if (old && old !== token) await call(base, old, 'DELETE').catch(() => undefined);
  useStore.getState().setAgents({ enabled: true, id: newToken().slice(0, 6), lastPush: new Date().toISOString(), error: undefined });
  return token;
}

/** Turn sharing off: the server deletes the snapshot and the link stops working. */
export async function disconnect(): Promise<void> {
  const base = agentsBase();
  const token = readToken();
  if (base && token) {
    try {
      await call(base, token, 'DELETE');
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Couldn’t reach the server.';
      throw new Error(`${why} Sharing is still on; try again. A link that stops updating expires on its own after 30 days.`);
    }
  }
  writeToken(null);
  useStore.getState().setAgents({ enabled: false, id: undefined, lastPush: undefined, error: undefined });
}

const MIN_GAP_MS = 5 * 60_000;

/** Keeps the shared snapshot fresh while sharing is on: at launch, when the app returns, and after changes. */
export function useAgentSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    const soon = (delay: number) => {
      if (!useStore.getState().agents?.enabled) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (Date.now() - last < MIN_GAP_MS) return soon(MIN_GAP_MS - (Date.now() - last));
        last = Date.now();
        void pushNow();
      }, delay);
    };
    soon(3000);
    const onShow = () => document.visibilityState === 'visible' && soon(1000);
    document.addEventListener('visibilitychange', onShow);
    const unsub = useStore.subscribe((s, p) => {
      if (s.sessions !== p.sessions || s.readiness !== p.readiness || s.devices !== p.devices || s.agents?.shareMood !== p.agents?.shareMood) soon(30_000);
    });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
      unsub();
    };
  }, []);
}
