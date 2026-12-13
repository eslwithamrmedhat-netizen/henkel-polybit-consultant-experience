/** What the site's server reports about its own setup (cloudflare/worker.ts → /api/health). No secrets. */
export interface SiteHealth {
  server: boolean;
  /** worker: deployed from GitHub with wrangler.jsonc (settings apply at once). pages: uploaded zip. */
  host: 'worker' | 'pages';
  storage: boolean;
  nodeCompat: boolean;
  coach: boolean;
  whoop: boolean;
  lastReminderRun: string | null;
}

export const NO_SERVER: SiteHealth = { server: false, host: 'pages', storage: false, nodeCompat: false, coach: false, whoop: false, lastReminderRun: null };

/** Reads /api/health. Anything that isn't the server's JSON (the app's own page, a 404, offline) means no server. */
export async function siteHealth(fetchImpl: typeof fetch = fetch): Promise<SiteHealth> {
  try {
    const res = await fetchImpl('/api/health', { cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return NO_SERVER;
    const j = (await res.json()) as Partial<SiteHealth>;
    if (j.server !== true) return NO_SERVER;
    return { ...NO_SERVER, ...j, server: true };
  } catch {
    return NO_SERVER;
  }
}

/** The reminder clock counts as running if reminders went out in the last 15 minutes (it runs every 5). */
export const clockRunning = (last: string | null, now = Date.now()) => !!last && now - Date.parse(last) < 15 * 60_000;
