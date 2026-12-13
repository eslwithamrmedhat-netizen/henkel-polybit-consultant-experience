import { buildWhoopDays, type WhoopDay, type WhoopRecords } from '@/domain/whoopData';
import { getSecret, removeSecret, setSecret } from './secureStore';

/**
 * WHOOP in the web app: sign-in and data go through the LOCK IN server (src/integrations/whoopServer.ts)
 * on the same site. The phone keeps only a random session id; WHOOP's tokens stay on the server.
 */
const SID_KEY = 'whoop.webSid';

export interface WhoopWebStatus {
  /** The site has a server with WHOOP keys. False on static hosting (GitHub Pages) or before setup. */
  configured: boolean;
  connected: boolean;
  redirectUri?: string;
}

async function sid(): Promise<string> {
  const have = await getSecret<string>(SID_KEY);
  if (have && /^[0-9a-f]{64}$/.test(have)) return have;
  const made = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  await setSecret(SID_KEY, made);
  return made;
}

export async function whoopWebStatus(): Promise<WhoopWebStatus> {
  try {
    const res = await fetch(`/api/whoop/status?sid=${await sid()}`, { cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return { configured: false, connected: false };
    return (await res.json()) as WhoopWebStatus;
  } catch {
    return { configured: false, connected: false };
  }
}

/** Leaves the app for WHOOP's sign-in; it comes back to a "go back to LOCK IN" page. */
export async function whoopWebLoginUrl(): Promise<string> {
  return `/api/whoop/login?sid=${await sid()}`;
}

export async function readWhoopWebDays(days = 10): Promise<WhoopDay[]> {
  const start = new Date(Date.now() - days * 86_400_000).toISOString();
  const res = await fetch(`/api/whoop/records?sid=${await sid()}&start=${encodeURIComponent(start)}`, { cache: 'no-store' });
  const body = (await res.json().catch(() => ({}))) as Partial<WhoopRecords> & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `WHOOP sync failed (${res.status}).`);
  return buildWhoopDays({ recoveries: body.recoveries ?? [], sleeps: body.sleeps ?? [], cycles: body.cycles ?? [], workouts: body.workouts ?? [] });
}

export async function disconnectWhoopWeb() {
  await fetch('/api/whoop/disconnect', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: await sid() }) }).catch(() => undefined);
  await removeSecret(SID_KEY);
}
