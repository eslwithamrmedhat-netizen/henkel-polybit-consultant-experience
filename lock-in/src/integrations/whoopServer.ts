/**
 * WHOOP sign-in for the web app, run on the LOCK IN server (the Cloudflare Worker).
 *
 * WHOOP's token endpoint needs the app's client secret and can't be called from a browser, so the
 * server does the OAuth code exchange and keeps the tokens. The phone keeps only a random session id
 * (`sid`, made on the phone, 64 hex characters) and uses it to ask for its own records. The sign-in can
 * finish in a different browser window (as it does from an iPhone home-screen app): the tokens are
 * stored under the sid either way, and the app checks /status when it comes back to the front.
 *
 *   GET  /api/whoop/status?sid=…           { configured, connected }
 *   GET  /api/whoop/login?sid=…            302 → WHOOP sign-in
 *   GET  /api/whoop/callback?code&state    exchanges the code, then shows "go back to LOCK IN"
 *   GET  /api/whoop/records?sid=…&start=…  raw v2 records (recoveries, sleeps, cycles, workouts)
 *   POST /api/whoop/disconnect {sid}       forgets the tokens
 *
 * Secrets (Cloudflare dashboard): WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET. The redirect URL to register at
 * developer.whoop.com is https://<your site>/api/whoop/callback.
 */
import { WHOOP_COLLECTIONS, type WhoopRecords } from '../domain/whoopData';

export const WHOOP_SCOPES = 'offline read:recovery read:sleep read:cycles read:workout read:profile read:body_measurement';
const DEFAULT_BASE = 'https://api.prod.whoop.com';

export interface WhoopStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}
export interface WhoopServerOpts {
  clientId?: string;
  clientSecret?: string;
  store: WhoopStore;
  fetch?: typeof fetch;
  /** Tests only: a stand-in for api.prod.whoop.com. */
  baseUrl?: string;
}
interface Tokens {
  access: string;
  refresh?: string;
  expiresAt: number;
}

const SID = /^[0-9a-f]{64}$/;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const randomHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, text: string, status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080a;color:#f2f1ec;font:16px/1.5 -apple-system,system-ui,sans-serif;padding:24px;box-sizing:border-box}main{max-width:340px;text-align:center}h1{font-size:22px;margin:0 0 8px}p{color:#a9a8a2;margin:0 0 20px}a{display:inline-block;background:#c8222f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:600}</style></head>
<body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p><a href="/">Open LOCK IN</a></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function handleWhoop(req: Request, o: WhoopServerOpts): Promise<Response> {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/whoop\/?/, '');
  const base = (o.baseUrl || DEFAULT_BASE).replace(/\/$/, '');
  const doFetch = o.fetch ?? fetch;
  const configured = !!(o.clientId && o.clientSecret);
  const redirectUri = `${url.origin}/api/whoop/callback`;
  const tokenKey = (sid: string) => `tokens:${sid}`;

  const tokenRequest = async (params: Record<string, string>): Promise<Tokens> => {
    const res = await doFetch(`${base}/oauth/oauth2/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...params, client_id: o.clientId!, client_secret: o.clientSecret! }),
    });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!res.ok || !body.access_token) throw new Error(`WHOOP token request failed (${res.status}).`);
    return { access: body.access_token, refresh: body.refresh_token, expiresAt: Date.now() + (Number(body.expires_in) || 3600) * 1000 };
  };

  // One refresh per request: WHOOP refresh tokens are single use, and the four reads run at once.
  let refreshing: Promise<string> | undefined;
  const accessToken = async (sid: string): Promise<string> => {
    const t = (await o.store.get(tokenKey(sid))) as Tokens | null;
    if (!t) throw Object.assign(new Error('WHOOP is not connected.'), { status: 401 });
    if (t.expiresAt - 60_000 > Date.now()) return t.access;
    if (!t.refresh) throw Object.assign(new Error('WHOOP session expired. Reconnect.'), { status: 401 });
    refreshing ??= (async () => {
      const next = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh!, scope: 'offline' });
      const saved = { ...next, refresh: next.refresh ?? t.refresh };
      await o.store.set(tokenKey(sid), saved);
      return saved.access;
    })();
    return refreshing;
  };

  const getAll = async (sid: string, path: string, start: string) => {
    const out: Record<string, any>[] = [];
    let next: string | undefined;
    for (let pageNo = 0; pageNo < 6; pageNo++) {
      const q = new URLSearchParams({ limit: '25', start });
      if (next) q.set('nextToken', next);
      const res = await doFetch(`${base}/developer${path}?${q}`, { headers: { authorization: `Bearer ${await accessToken(sid)}` } });
      if (res.status === 401) throw Object.assign(new Error('WHOOP rejected the sign-in. Reconnect.'), { status: 401 });
      if (!res.ok) throw Object.assign(new Error(`WHOOP ${path} failed (${res.status}).`), { status: 502 });
      const body = (await res.json()) as { records?: Record<string, any>[]; next_token?: string | null };
      out.push(...(body.records ?? []));
      next = body.next_token ?? undefined;
      if (!next) break;
    }
    return out;
  };

  try {
    if (route === 'status' && req.method === 'GET') {
      const sid = url.searchParams.get('sid') ?? '';
      return json({ configured, connected: configured && SID.test(sid) && !!(await o.store.get(tokenKey(sid))), redirectUri });
    }

    if (route === 'login' && req.method === 'GET') {
      if (!configured) return page('WHOOP isn’t set up yet', 'The site owner needs to add the WHOOP client ID and secret in Cloudflare.', 503);
      const sid = url.searchParams.get('sid') ?? '';
      if (!SID.test(sid)) return page('Start again from LOCK IN', 'Open LOCK IN → More → Devices and tap Connect WHOOP.', 400);
      // Only the app itself may start a sign-in: a link from elsewhere could carry someone else's session id
      // and collect this person's WHOOP data under it. (Browsers too old to send the header are let through.)
      const site = req.headers.get('sec-fetch-site');
      if (site && site !== 'same-origin') return page('Start again from LOCK IN', 'For your safety, WHOOP sign-in starts only from LOCK IN → More → Devices.', 403);
      const state = randomHex(16);
      await o.store.set(`state:${state}`, { sid, at: Date.now() });
      const q = new URLSearchParams({ client_id: o.clientId!, redirect_uri: redirectUri, response_type: 'code', scope: WHOOP_SCOPES, state });
      return new Response(null, { status: 302, headers: { location: `${base}/oauth/oauth2/auth?${q}`, 'cache-control': 'no-store' } });
    }

    if (route === 'callback' && req.method === 'GET') {
      const err = url.searchParams.get('error');
      if (err) return page('WHOOP didn’t connect', url.searchParams.get('error_description') ?? err, 400);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state') ?? '';
      const pending = (state && ((await o.store.get(`state:${state}`)) as { sid: string; at: number } | null)) || null;
      if (!code || !pending || Date.now() - pending.at > 15 * 60_000) return page('Sign-in expired', 'Go back to LOCK IN and tap Connect WHOOP again.', 400);
      await o.store.delete(`state:${state}`);
      if (!configured) return page('WHOOP isn’t set up yet', 'The site owner needs to add the WHOOP client ID and secret in Cloudflare.', 503);
      await o.store.set(tokenKey(pending.sid), await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }));
      return page('WHOOP is connected', 'Go back to LOCK IN. Your recovery, sleep and workouts appear within a minute.');
    }

    if (route === 'records' && req.method === 'GET') {
      const sid = url.searchParams.get('sid') ?? '';
      if (!configured) return json({ error: 'WHOOP isn’t set up on this site.' }, 503);
      if (!SID.test(sid)) return json({ error: 'Bad session.' }, 400);
      const start = new Date(url.searchParams.get('start') ?? Date.now() - 14 * 86_400_000);
      const since = Number.isNaN(start.getTime()) ? new Date(Date.now() - 14 * 86_400_000) : start;
      const iso = new Date(Math.max(since.getTime(), Date.now() - 60 * 86_400_000)).toISOString();
      const entries = await Promise.all(Object.entries(WHOOP_COLLECTIONS).map(async ([k, path]) => [k, await getAll(sid, path, iso)] as const));
      return json(Object.fromEntries(entries) as unknown as WhoopRecords);
    }

    if (route === 'disconnect' && req.method === 'POST') {
      const { sid } = (await req.json().catch(() => ({}))) as { sid?: string };
      if (sid && SID.test(sid)) await o.store.delete(tokenKey(sid));
      return json({ ok: true });
    }
  } catch (e) {
    const status = (e as { status?: number }).status ?? 502;
    if (route === 'callback') return page('WHOOP didn’t connect', e instanceof Error ? e.message : 'Try again.', status);
    return json({ error: e instanceof Error ? e.message : 'WHOOP failed.' }, status);
  }
  return json({ error: 'Not found.' }, 404);
}
