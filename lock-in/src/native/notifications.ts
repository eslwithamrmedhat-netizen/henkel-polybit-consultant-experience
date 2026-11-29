import { LocalNotifications } from '@capacitor/local-notifications';
import { planNotifications } from '@/domain/notifications';
import { useStore } from '@/store/store';
import { isNative } from './platform';

export async function notificationPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (!isNative()) return 'unsupported';
  const p = await LocalNotifications.checkPermissions();
  return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt';
}

export async function requestNotificationPermission() {
  if (!isNative()) return false;
  const p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

/** Replace every pending LOCK IN reminder with a freshly planned set. */
export async function rescheduleNow() {
  if (!isNative() || running) return;
  running = true;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    const state = useStore.getState();
    if (!state.settings.notifications?.enabled || (await notificationPermission()) !== 'granted') return;
    const plan = planNotifications(state, new Date());
    if (!plan.length) return;
    await LocalNotifications.schedule({
      notifications: plan.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        schedule: { at: n.at, allowWhileIdle: true },
        extra: { route: n.route ?? '/' },
        threadIdentifier: n.kind,
      })),
    });
  } finally {
    running = false;
  }
}

export function rescheduleSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => rescheduleNow().catch(() => undefined), 1500);
}

/** Tap a reminder → open the right screen. Re-plan whenever the data changes. */
export function initNotifications() {
  if (!isNative()) return;
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const route = (a.notification.extra as { route?: string } | undefined)?.route;
    if (route) window.location.hash = `#${route}`;
  });
  useStore.subscribe(rescheduleSoon);
  rescheduleSoon();
}
