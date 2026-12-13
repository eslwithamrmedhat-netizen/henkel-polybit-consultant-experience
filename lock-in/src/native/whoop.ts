import { Browser } from '@capacitor/browser';
import { CapacitorHttp } from '@capacitor/core';
import { getSecret, removeSecret, setSecret } from './secureStore';
import { buildWhoopDays, WHOOP_COLLECTIONS, type WhoopDay } from '@/domain/whoopData';

export { whoopWorkout, type WhoopDay, type WhoopWorkout } from '@/domain/whoopData';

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
  // WHOOP refresh tokens are single use and readWhoopDays reads four collections at once: refresh once.
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh, scope: 'offline' })
    .then(async () => (await getSecret<WhoopTokens>('whoop.tokens'))!.access)
    .finally(() => (refreshing = undefined));
  return refreshing;
}
let refreshing: Promise<string> | undefined;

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

/** Recovery, sleep and strain for the last N days, keyed by local wake date. */
export async function readWhoopDays(days = 7): Promise<WhoopDay[]> {
  const start = new Date(Date.now() - days * 86_400_000).toISOString();
  const [recoveries, sleeps, cycles, workouts] = await Promise.all(Object.values(WHOOP_COLLECTIONS).map((path) => getAll(path, start)));
  return buildWhoopDays({ recoveries, sleeps, cycles, workouts });
}
