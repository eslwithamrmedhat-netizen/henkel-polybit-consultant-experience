/**
 * Web push in the browser / home-screen app (not the iOS app, which schedules local notifications).
 *
 * Turning it on (from a tap): ask permission → subscribe with the server's public key → send the
 * next 7 days of planned reminders. After that the plan is re-sent whenever it changes, so a
 * reminder disappears from the server as soon as its job is done. Turning it off deletes
 * everything stored for this browser on the server.
 */
import { planNotifications } from '@/domain/notifications';
import { isArtifact } from '@/native/artifactEnv';
import { isNative } from '@/native/platform';
import { DEFAULT_NOTIFICATIONS, useStore } from '@/store/store';
import { toPushReminders, type PushSubscriptionJSON } from './shared';

const env = import.meta.env as Record<string, string | undefined>;
export const PUSH_URL = (env.VITE_PUSH_URL || '/api/push').replace(/\/+$/, '');

export type PushSupport = 'native' | 'ok' | 'ios-install' | 'unsupported';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (isNative()) return 'native';
  if (typeof window === 'undefined' || isArtifact() || !('serviceWorker' in navigator)) return 'unsupported';
  // iPhone and iPad only allow web push for an app added to the Home Screen (iOS 16.4+).
  if (isIOS() && !standalone()) return 'ios-install';
  if (!('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export const pushPermission = (): NotificationPermission | 'unsupported' => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PUSH_URL}/${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch {
    throw new Error('Couldn’t reach the LOCK IN server. Check your connection.');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (res.status === 404) throw new Error('Notifications aren’t set up on this site yet.');
  if (!res.ok) throw new Error(data.error || `The server answered ${res.status}.`);
  return data;
}

async function registration(timeoutMs = 8000): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('The app’s background worker isn’t running. Reload the app and try again.')), timeoutMs));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

const subJSON = (s: PushSubscription) => s.toJSON() as unknown as PushSubscriptionJSON;

function keyBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const LAST = 'lockin.push.last';
const remember = (v: string | null) => {
  try {
    if (v) localStorage.setItem(LAST, v);
    else localStorage.removeItem(LAST);
  } catch {
    /* private mode: just re-send next time */
  }
};

/** Send the current plan. Skips the request when nothing changed since the last send (within 6 h). */
export async function syncWebPush(force = false): Promise<number | null> {
  const state = useStore.getState();
  // A live subscription already means permission was granted.
  if (!state.settings.notifications?.enabled) return null;
  const sub = await currentSubscription();
  if (!sub) return null;
  const reminders = toPushReminders(planNotifications(state, new Date(), 7));
  const json = subJSON(sub);
  const sig = `${json.endpoint}|${JSON.stringify(reminders)}`;
  let last: { sig: string; t: number } | null = null;
  try {
    last = JSON.parse(localStorage.getItem(LAST) ?? 'null');
  } catch {
    last = null;
  }
  if (!force && last?.sig === sig && Date.now() - last.t < 6 * 3600_000) return reminders.length;
  await api('sync', { method: 'POST', body: JSON.stringify({ subscription: json, reminders }) });
  remember(JSON.stringify({ sig, t: Date.now() }));
  return reminders.length;
}

const setEnabled = (on: boolean) => {
  const s = useStore.getState();
  s.setSettings({ notifications: { ...DEFAULT_NOTIFICATIONS, ...s.settings.notifications, enabled: on } });
};

/** Call straight from a tap: iOS only shows the permission prompt for a user gesture. */
export async function enableWebPush(): Promise<number> {
  if (pushSupport() !== 'ok') throw new Error('This browser can’t receive notifications.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.' : 'Notifications weren’t allowed.');
  const { publicKey } = await api<{ publicKey: string }>('key');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource });
  setEnabled(true);
  return (await syncWebPush(true)) ?? 0;
}

/** Turns reminders off and deletes this browser's subscription and reminders from the server. */
export async function disableWebPush(): Promise<void> {
  setEnabled(false);
  remember(null);
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    await api('unsubscribe', { method: 'POST', body: JSON.stringify({ subscription: subJSON(sub) }) });
  } finally {
    await sub.unsubscribe().catch(() => false);
  }
}

export async function testWebPush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) throw new Error('Turn notifications on first.');
  await api('test', { method: 'POST', body: JSON.stringify({ subscription: subJSON(sub) }) });
}

let timer: ReturnType<typeof setTimeout> | undefined;
function syncSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => syncWebPush().catch(() => undefined), 3000);
}

/** Keep the server's copy of the plan current: on launch, on every change, and on return to the app. */
export function initWebPush() {
  if (pushSupport() !== 'ok') return;
  const start = () => {
    useStore.subscribe(syncSoon);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncSoon());
    syncSoon();
  };
  if (useStore.persist.hasHydrated()) start();
  else useStore.persist.onFinishHydration(start);
}
