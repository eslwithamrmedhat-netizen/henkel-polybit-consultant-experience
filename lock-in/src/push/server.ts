/**
 * The push server's logic, kept free of Netlify and web-push imports so it can be tested.
 * netlify/functions/push.mts (the API) and push-send.mts (every 5 minutes) wire it up.
 */
import { afterSend, dueReminders, LIMITS, mergeSync, payloadOf, recordKey, vetSubscription, vetSync, type PushPayload, type PushRecord, type PushSubscriptionJSON } from './shared';

export interface RecordStore {
  get(key: string): Promise<PushRecord | null>;
  set(key: string, rec: PushRecord): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/** Sends one notification. Resolves with the push service's status code (201 = accepted). */
export type Sender = (sub: PushSubscriptionJSON, payload: PushPayload) => Promise<number>;

export interface ServerEnv {
  publicKey?: string;
  privateKey?: string;
  /** Extra origins allowed to call the API (comma list). Same-origin calls are always allowed. */
  allowedOrigins: string[];
}

const GONE = new Set([404, 410]);

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
}

function cors(req: Request, env: ServerEnv): Record<string, string> | null {
  const origin = req.headers.get('origin');
  if (!origin || origin === new URL(req.url).origin) return {};
  if (!env.allowedOrigins.includes(origin)) return null;
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
}

async function readBody(req: Request): Promise<unknown> {
  const raw = await req.text();
  if (raw.length > LIMITS.bodyBytes) throw new Error('too big');
  return JSON.parse(raw);
}

/** /api/push/key · /api/push/sync · /api/push/test · /api/push/unsubscribe */
export async function handleApi(req: Request, store: RecordStore, send: Sender, env: ServerEnv, now = Date.now()): Promise<Response> {
  const h = cors(req, env);
  if (!h) return json(403, { error: 'Origin not allowed.' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  if (!env.publicKey || !env.privateKey) return json(503, { error: 'Push isn’t set up on this server yet (VAPID keys missing).' }, h);

  if (route === 'key' && req.method === 'GET') return json(200, { publicKey: env.publicKey }, h);
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' }, h);

  let body: unknown;
  try {
    body = await readBody(req);
  } catch {
    return json(400, { error: 'Bad request.' }, h);
  }

  if (route === 'sync') {
    const v = vetSync(body, now);
    if (typeof v === 'string') return json(400, { error: v }, h);
    const key = await recordKey(v.sub.endpoint);
    const prev = await store.get(key);
    await store.set(key, mergeSync(prev, v.sub, v.reminders, now));
    return json(200, { ok: true, stored: v.reminders.length }, h);
  }

  const sub = vetSubscription((body as { subscription?: unknown } | null)?.subscription);
  if (typeof sub === 'string') return json(400, { error: sub }, h);
  const key = await recordKey(sub.endpoint);

  if (route === 'unsubscribe') {
    await store.delete(key);
    return json(200, { ok: true }, h);
  }
  if (route === 'test') {
    const status = await send(sub, { title: 'LOCK IN', body: 'Notifications are on. Reminders will arrive here even when the app is closed.', tag: 'test', route: '/more/notifications' });
    if (GONE.has(status)) await store.delete(key);
    if (status >= 200 && status < 300) return json(200, { ok: true }, h);
    return json(502, { error: status ? `The push service answered ${status}.` : 'Couldn’t send. Check VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server.' }, h);
  }
  return json(404, { error: 'Not found.' }, h);
}

export interface SendReport {
  records: number;
  sent: number;
  failed: number;
  removed: number;
}

/** One scheduled run: deliver everything due, mark it sent, drop dead or idle subscriptions. */
export async function sendDue(store: RecordStore, send: Sender, now = Date.now()): Promise<SendReport> {
  const report: SendReport = { records: 0, sent: 0, failed: 0, removed: 0 };
  for (const key of await store.keys()) {
    const rec = await store.get(key);
    if (!rec) continue;
    report.records++;
    const delivered = new Set<string>();
    let gone = false;
    for (const r of dueReminders(rec, now)) {
      let status = 0;
      try {
        status = await send(rec.sub, payloadOf(r));
      } catch {
        status = 0;
      }
      if (GONE.has(status)) {
        gone = true;
        break;
      }
      if (status >= 200 && status < 300) {
        delivered.add(`${r.key}@${r.at}`);
        report.sent++;
      } else report.failed++;
    }
    if (gone) {
      await store.delete(key);
      report.removed++;
      continue;
    }
    // Re-read so a sync that arrived during this run keeps its new reminders.
    const fresh = (await store.get(key)) ?? rec;
    const next = afterSend(fresh, delivered, now);
    if (!next) {
      await store.delete(key);
      report.removed++;
    } else if (delivered.size || next.reminders.length !== fresh.reminders.length) await store.set(key, next);
  }
  return report;
}
