import { Browser } from '@capacitor/browser';
import { CapacitorHttp } from '@capacitor/core';
import { getSecret, removeSecret, setSecret } from './secureStore';

/**
 * WHOOP Developer API (v2) — OAuth 2.0 authorization code flow.
 * Credentials come from YOUR app registration at developer.whoop.com and are stored only on this device.
 */
const AUTH = 'https://api.prod.whoop.com/oauth/oauth2/auth';
const TOKEN = 'https://api.prod.whoop.com/oauth/oauth2/token';
const API = 'https://api.prod.whoop.com/developer';
export const WHOOP_REDIRECT = 'lockin://whoop';
const SCOPES = 'offline read:recovery read:sleep read:cycles read:workout read:profile read:body_measurement';

export interface WhoopCreds {
  clientId: string;
  clientSecret: string;
}
interface WhoopTokens {
  access: string;
  refresh?: string;
  expiresAt: number;
}

export interface WhoopDay {
  date: string;
  recovery?: number;
  hrvRmssd?: number;
  restingHR?: number;
  spo2?: number;
  skinTempC?: number;
  calibrating?: boolean;
  sleepHours?: number;
  sleepPerformance?: number;
  sleepEfficiency?: number;
  strain?: number;
  /** Workouts recorded on the strap (any sport), by local start date. */
  workouts?: WhoopWorkout[];
}

export interface WhoopWorkout {
  start: string;
  minutes: number;
  /** WHOOP's sport name, e.g. "running", "kickboxing", "functional-fitness". */
  sport: string;
  kcal?: number;
  strain?: number;
  avgHR?: number;
  maxHR?: number;
}

export const getWhoopCreds = () => getSecret<WhoopCreds>('whoop.creds');
export const setWhoopCreds = (c: WhoopCreds) => setSecret('whoop.creds', c);
export const whoopConnected = async () => !!(await getSecret<WhoopTokens>('whoop.tokens'));

export async function disconnectWhoop() {
  await removeSecret('whoop.tokens');
}

/** Step 1: open WHOOP sign-in in the system browser. */
export async function startWhoopLogin() {
  const creds = await getWhoopCreds();
  if (!creds?.clientId || !creds.clientSecret) throw new Error('Add your WHOOP client ID and secret first.');
  const state = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  await setSecret('whoop.state', state);
  const url = `${AUTH}?${new URLSearchParams({ client_id: creds.clientId, redirect_uri: WHOOP_REDIRECT, response_type: 'code', scope: SCOPES, state })}`;
  await Browser.open({ url, presentationStyle: 'popover' });
}

/** Step 2: handle lockin://whoop?code=…&state=… */
export async function completeWhoopLogin(url: string) {
  const u = new URL(url.replace('lockin://', 'https://lockin.local/'));
  const err = u.searchParams.get('error');
  if (err) throw new Error(`WHOOP: ${u.searchParams.get('error_description') ?? err}`);
  const code = u.searchParams.get('code');
  const state = u.searchParams.get('state');
  const expected = await getSecret<string>('whoop.state');
  if (!code || !state || state !== expected) throw new Error('WHOOP sign-in could not be verified. Try again.');
  await removeSecret('whoop.state');
  await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: WHOOP_REDIRECT });
  try {
    await Browser.close();
  } catch {
    /* already closed */
  }
}

async function tokenRequest(params: Record<string, string>) {
  const creds = await getWhoopCreds();
  if (!creds) throw new Error('Missing WHOOP credentials.');
  const res = await CapacitorHttp.post({
    url: TOKEN,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: { ...params, client_id: creds.clientId, client_secret: creds.clientSecret },
  });
  if (res.status >= 400 || !res.data?.access_token) throw new Error(`WHOOP token request failed (${res.status}).`);
  const prev = await getSecret<WhoopTokens>('whoop.tokens');
  await setSecret('whoop.tokens', {
    access: res.data.access_token,
    refresh: res.data.refresh_token ?? prev?.refresh,
    expiresAt: Date.now() + (Number(res.data.expires_in) || 3600) * 1000,
  } satisfies WhoopTokens);
}

async function accessToken(): Promise<string> {
  const t = await getSecret<WhoopTokens>('whoop.tokens');
  if (!t) throw new Error('WHOOP is not connected.');
  if (t.expiresAt - 60_000 > Date.now()) return t.access;
  if (!t.refresh) throw new Error('WHOOP session expired. Reconnect.');
  await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh, scope: 'offline' });
  return (await getSecret<WhoopTokens>('whoop.tokens'))!.access;
}

async function getAll(path: string, startISO: string): Promise<Record<string, any>[]> {
  const out: Record<string, any>[] = [];
  let next: string | undefined;
  for (let page = 0; page < 6; page++) {
    const params: Record<string, string> = { limit: '25', start: startISO };
    if (next) params.nextToken = next;
    const res = await CapacitorHttp.get({ url: `${API}${path}`, params, headers: { Authorization: `Bearer ${await accessToken()}` } });
    if (res.status === 401) throw new Error('WHOOP rejected the token. Reconnect.');
    if (res.status >= 400) throw new Error(`WHOOP ${path} failed (${res.status}).`);
    out.push(...(res.data?.records ?? []));
    next = res.data?.next_token ?? undefined;
    if (!next) break;
  }
  return out;
}

const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Recovery, sleep and strain for the last N days, keyed by local wake date. */
export async function readWhoopDays(days = 7): Promise<WhoopDay[]> {
  const start = new Date(Date.now() - days * 86_400_000).toISOString();
  const [recoveries, sleeps, cycles, workouts] = await Promise.all([
    getAll('/v2/recovery', start),
    getAll('/v2/activity/sleep', start),
    getAll('/v2/cycle', start),
    getAll('/v2/activity/workout', start),
  ]);
  const byDate = new Map<string, WhoopDay>();
  const day = (d: string) => byDate.get(d) ?? (byDate.set(d, { date: d }), byDate.get(d)!);

  const sleepById = new Map<string, Record<string, any>>();
  for (const s of sleeps) {
    sleepById.set(String(s.id), s);
    if (s.nap || s.score_state !== 'SCORED' || !s.end) continue;
    const d = day(localDate(s.end));
    const st = s.score?.stage_summary ?? {};
    const asleepMs = (st.total_light_sleep_time_milli ?? 0) + (st.total_slow_wave_sleep_time_milli ?? 0) + (st.total_rem_sleep_time_milli ?? 0);
    if (asleepMs) d.sleepHours = asleepMs / 3_600_000;
    d.sleepPerformance = s.score?.sleep_performance_percentage ?? d.sleepPerformance;
    d.sleepEfficiency = s.score?.sleep_efficiency_percentage ?? d.sleepEfficiency;
  }
  for (const r of recoveries) {
    if (r.score_state !== 'SCORED' || !r.score) continue;
    const sleep = sleepById.get(String(r.sleep_id));
    const d = day(localDate(sleep?.end ?? r.created_at));
    d.recovery = r.score.recovery_score;
    d.hrvRmssd = r.score.hrv_rmssd_milli;
    d.restingHR = r.score.resting_heart_rate;
    d.spo2 = r.score.spo2_percentage;
    d.skinTempC = r.score.skin_temp_celsius;
    d.calibrating = r.score.user_calibrating;
  }
  for (const c of cycles) {
    if (c.score_state !== 'SCORED' || c.score?.strain === undefined || !c.start) continue;
    day(localDate(c.start)).strain = c.score.strain;
  }
  for (const w of workouts) {
    const wk = whoopWorkout(w);
    if (!wk) continue;
    const d = day(localDate(wk.start));
    (d.workouts ??= []).push(wk);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** One record from GET /v2/activity/workout, or null when it has no usable times. */
export function whoopWorkout(w: Record<string, any>): WhoopWorkout | null {
  if (!w?.start || !w.end) return null;
  const minutes = (Date.parse(w.end) - Date.parse(w.start)) / 60_000;
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const sc = w.score_state === 'SCORED' ? w.score ?? {} : {};
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const kj = num(sc.kilojoule);
  return {
    start: new Date(w.start).toISOString(),
    minutes,
    sport: typeof w.sport_name === 'string' && w.sport_name ? w.sport_name : 'activity',
    kcal: kj !== undefined ? kj / 4.184 : undefined,
    strain: num(sc.strain),
    avgHR: num(sc.average_heart_rate),
    maxHR: num(sc.max_heart_rate),
  };
}
