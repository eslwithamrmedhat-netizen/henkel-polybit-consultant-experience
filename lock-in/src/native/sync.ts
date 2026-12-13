import { App } from '@capacitor/app';
import { useStore } from '@/store/store';
import { healthAvailable, readHealthDays } from './health';
import { isNative } from './platform';
import { completeWhoopLogin, readWhoopDays, whoopConnected } from './whoop';
import { readWhoopWebDays, whoopWebStatus } from './whoopWeb';
import { isArtifact } from './artifactEnv';
import { initNotifications, rescheduleSoon } from './notifications';

let running = false;

/** Pull the last `days` days from every enabled source. Safe to call often. */
export async function syncDevices(days = 10) {
  if (running) return;
  if (!isNative()) return syncWeb(days);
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

/** Web: WHOOP through the LOCK IN server on this site, when it has WHOOP keys and this phone signed in. */
async function syncWeb(days: number) {
  if (isArtifact()) return;
  running = true;
  const { integrations, mergeDevices, setIntegration } = useStore.getState();
  try {
    const st = await whoopWebStatus();
    if (!st.connected) return;
    // Sign-in finishes in another window, so a connected session switches WHOOP on when the app comes back.
    if (!integrations.whoop?.enabled) setIntegration('whoop', { enabled: true, error: undefined });
    try {
      mergeDevices('whoop', await readWhoopWebDays(days));
      setIntegration('whoop', { lastSync: new Date().toISOString(), error: undefined });
    } catch (e) {
      setIntegration('whoop', { error: e instanceof Error ? e.message : String(e) });
    }
  } finally {
    running = false;
  }
}

/** Native bootstrap (the status bar follows the theme, see components/theme.ts): OAuth deep links, sync on launch and on every return to the app. */
export function initNative() {
  if (!isNative()) return initWeb();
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

/** Web bootstrap: sync WHOOP on launch and whenever the app comes back to the front. */
function initWeb() {
  if (typeof document === 'undefined' || isArtifact()) return;
  const go = () => void syncDevices(14);
  // Cloudflare KV can take up to a minute to show a new WHOOP sign-in, so after coming back to the front
  // keep checking for a minute while WHOOP isn't on yet.
  let timers: ReturnType<typeof setTimeout>[] = [];
  const back = () => {
    timers.forEach(clearTimeout);
    go();
    timers = [10, 25, 45, 70].map((s) => setTimeout(() => !useStore.getState().integrations.whoop?.enabled && go(), s * 1000));
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && back());
  if (useStore.persist.hasHydrated()) go();
  else useStore.persist.onFinishHydration(go);
}
