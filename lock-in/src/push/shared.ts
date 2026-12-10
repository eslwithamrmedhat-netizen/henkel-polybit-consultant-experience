/**
 * Web push, shared by the app and the Netlify functions (netlify/functions/push*.mts).
 *
 * The phone plans its own reminders (domain/notifications.ts) and sends the next few days of them
 * to the server with its push subscription. A scheduled function delivers each one when it's due,
 * so they arrive with the app closed. The server stores nothing else, and only what passes here.
 */

export interface PushKeys {
  p256dh: string;
  auth: string;
}
export interface PushSubscriptionJSON {
  endpoint: string;
  keys: PushKeys;
}

export interface PushReminder {
  key: string;
  /** When to deliver, epoch ms (UTC). */
  at: number;
  title: string;
  body: string;
  route: string;
}

export interface StoredReminder extends PushReminder {
  sent?: boolean;
}

export interface PushRecord {
  sub: PushSubscriptionJSON;
  reminders: StoredReminder[];
  updatedAt: number;
}

/** What the notification itself carries (encrypted end to end by the push service). */
export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  route: string;
}

export const LIMITS = {
  reminders: 60,
  title: 120,
  body: 400,
  key: 160,
  aheadMs: 15 * 24 * 3600_000,
  /** A reminder this late is dropped rather than sent (phone was off, server was down). */
  staleMs: 45 * 60_000,
  /** A subscription that hasn't synced for this long, with nothing left to send, is deleted. */
  idleMs: 30 * 24 * 3600_000,
  bodyBytes: 64 * 1024,
};

/**
 * Browsers' push services. The server only ever sends to these, so it can't be used to send
 * requests anywhere else.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function pushHostAllowed(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

const B64URL = /^[A-Za-z0-9_-]+=*$/;
const KEY = /^[A-Za-z0-9_:.\-/]+$/;
const ROUTE = /^\/[A-Za-z0-9_\-/.:~]{0,160}$/;
// Control characters and bidi overrides have no place in a reminder.
const BAD_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !BAD_TEXT.test(v);

export function vetSubscription(v: unknown): PushSubscriptionJSON | string {
  if (!isObj(v)) return 'Missing subscription.';
  const { endpoint, keys } = v;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !pushHostAllowed(endpoint)) return 'Unknown push service.';
  if (!isObj(keys)) return 'Missing subscription keys.';
  const { p256dh, auth } = keys;
  if (typeof p256dh !== 'string' || p256dh.length < 40 || p256dh.length > 200 || !B64URL.test(p256dh)) return 'Bad subscription key.';
  if (typeof auth !== 'string' || auth.length < 8 || auth.length > 64 || !B64URL.test(auth)) return 'Bad subscription key.';
  return { endpoint, keys: { p256dh, auth } };
}

/** Checks a sync request: { subscription, reminders }. Returns the clean data or an error message. */
export function vetSync(body: unknown, now = Date.now()): { sub: PushSubscriptionJSON; reminders: PushReminder[] } | string {
  if (!isObj(body)) return 'Bad request.';
  const sub = vetSubscription(body.subscription);
  if (typeof sub === 'string') return sub;
  const list = body.reminders;
  if (!Array.isArray(list) || list.length > LIMITS.reminders) return `Send at most ${LIMITS.reminders} reminders.`;
  const reminders: PushReminder[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    if (!isObj(r)) return 'Bad reminder.';
    const { key, at, title, body: b, route } = r;
    if (typeof key !== 'string' || key.length > LIMITS.key || !KEY.test(key) || seen.has(key)) return 'Bad reminder key.';
    if (typeof at !== 'number' || !Number.isFinite(at) || at < now - LIMITS.staleMs || at > now + LIMITS.aheadMs) return 'Reminder time out of range.';
    if (!text(title, LIMITS.title) || !text(b, LIMITS.body)) return 'Bad reminder text.';
    if (typeof route !== 'string' || !ROUTE.test(route) || route.includes('//')) return 'Bad reminder link.';
    seen.add(key);
    reminders.push({ key, at: Math.round(at), title: title as string, body: b as string, route });
  }
  reminders.sort((a, b) => a.at - b.at);
  return { sub, reminders };
}

/** A new sync replaces the reminders but remembers which of them were already delivered. */
export function mergeSync(prev: PushRecord | null | undefined, sub: PushSubscriptionJSON, reminders: PushReminder[], now = Date.now()): PushRecord {
  const sent = new Set((prev?.reminders ?? []).filter((r) => r.sent).map((r) => `${r.key}@${r.at}`));
  return { sub, reminders: reminders.map((r) => (sent.has(`${r.key}@${r.at}`) ? { ...r, sent: true } : r)), updatedAt: now };
}

/** The reminders to send now (due, not sent, not stale). */
export function dueReminders(rec: PushRecord, now = Date.now()): StoredReminder[] {
  return rec.reminders.filter((r) => !r.sent && r.at <= now && r.at > now - LIMITS.staleMs);
}

/**
 * The record after a send run: delivered keys marked sent, old ones dropped.
 * Applied to a fresh read of the record, so a sync that landed during the run isn't lost.
 * Returns null when the record should be deleted (idle and empty).
 */
export function afterSend(rec: PushRecord, delivered: Set<string>, now = Date.now()): PushRecord | null {
  const reminders = rec.reminders
    .map((r) => (delivered.has(`${r.key}@${r.at}`) ? { ...r, sent: true } : r))
    .filter((r) => r.at > now - LIMITS.staleMs);
  if (!reminders.length && now - rec.updatedAt > LIMITS.idleMs) return null;
  return { ...rec, reminders };
}

/**
 * The phone's planned reminders, cleaned so they always pass vetSync: text clipped, odd
 * characters removed, keys and links made safe, at most LIMITS.reminders, soonest first.
 */
export function toPushReminders(plan: { key: string; at: Date; title: string; body: string; route?: string }[], now = Date.now()): PushReminder[] {
  const strip = (s: string, max: number) => {
    const t = s.replace(new RegExp(BAD_TEXT.source, 'g'), '').trim();
    return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
  };
  const seen = new Set<string>();
  const out: PushReminder[] = [];
  for (const n of [...plan].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const at = n.at.getTime();
    if (!(at > now && at < now + LIMITS.aheadMs)) continue;
    const key = n.key.replace(/[^A-Za-z0-9_:.\-/]/g, '_').slice(0, LIMITS.key);
    const title = strip(n.title, LIMITS.title) || 'LOCK IN';
    const body = strip(n.body, LIMITS.body) || 'Open LOCK IN for today’s mission.';
    const route = n.route && ROUTE.test(n.route) && !n.route.includes('//') ? n.route : '/';
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, at, title, body, route });
    if (out.length === LIMITS.reminders) break;
  }
  return out;
}

export const payloadOf =(r: PushReminder): PushPayload => ({ title: r.title, body: r.body, tag: r.key, route: r.route });

/** Store key for a subscription: a hash of its endpoint (the endpoint itself is never a key). */
export async function recordKey(endpoint: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
