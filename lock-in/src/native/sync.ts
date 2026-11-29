import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useStore } from '@/store/store';
import { healthAvailable, readHealthDays } from './health';
import { isNative } from './platform';
import { completeWhoopLogin, readWhoopDays, whoopConnected } from './whoop';
import { initNotifications, rescheduleSoon } from './notifications';

let running = false;

/** Pull the last `days` days from every enabled source. Safe to call often. */
export async function syncDevices(days = 10) {
  if (!isNative() || running) return;
  running = true;
  const { integrations, mergeDevices, setIntegration } = useStore.getState();
  try {
    if (integrations.health?.enabled && (await healthAvailable())) {
      try {
        mergeDevices('health', await readHealthDays(days));
        setIntegration('health', { lastSync: new Date().toISOString(), error: undefined });
      } catch (e) {
        setIntegration('health', { error: e instanceof Error ? e.message : String(e) });
      }
    }
    if (integrations.whoop?.enabled && (await whoopConnected())) {
      try {
        mergeDevices('whoop', await readWhoopDays(days));
        setIntegration('whoop', { lastSync: new Date().toISOString(), error: undefined });
      } catch (e) {
        setIntegration('whoop', { error: e instanceof Error ? e.message : String(e) });
      }
    }
  } finally {
    running = false;
  }
}

/** Native bootstrap: status bar, OAuth deep links, sync on launch and on every return to the app. */
export function initNative() {
  if (!isNative()) return;
  StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  App.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith('lockin://whoop')) return;
    try {
      await completeWhoopLogin(url);
      useStore.getState().setIntegration('whoop', { enabled: true, error: undefined });
      await syncDevices(30);
    } catch (e) {
      useStore.getState().setIntegration('whoop', { error: e instanceof Error ? e.message : String(e) });
    }
  });
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      syncDevices();
      rescheduleSoon(); // refresh streak / weekly numbers in upcoming reminders
    }
  });
  const start = () => {
    syncDevices(14);
    initNotifications();
  };
  if (useStore.persist.hasHydrated()) start();
  else useStore.persist.onFinishHydration(start);
}
