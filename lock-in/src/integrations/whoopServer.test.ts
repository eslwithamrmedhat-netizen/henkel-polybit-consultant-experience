import { describe, expect, it } from 'vitest';
import { buildWhoopDays } from '../domain/whoopData';
import { handleWhoop, type WhoopStore } from './whoopServer';

const SID = 'a'.repeat(64);
const SITE = 'https://lockin.example';

function memStore(): WhoopStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return { data, get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), delete: async (k) => void data.delete(k) };
}

/** A stand-in for api.prod.whoop.com. */
function fakeWhoop() {
  const calls: string[] = [];
  let tokenN = 0;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    if (url.pathname === '/oauth/oauth2/token') {
      const body = new URLSearchParams(String(init?.body));
      if (body.get('client_secret') !== 'secret') return new Response('{}', { status: 401 });
      if (body.get('grant_type') === 'authorization_code' && body.get('code') !== 'good-code') return new Response('{}', { status: 400 });
      tokenN++;
      return Response.json({ access_token: `tok${tokenN}`, refresh_token: `ref${tokenN}`, expires_in: 3600 });
    }
    const auth = (init?.headers as Record<string, string>)?.authorization;
    if (!auth?.startsWith('Bearer tok')) return new Response('{}', { status: 401 });
    const rec: Record<string, unknown[]> = {
      '/developer/v2/recovery': [{ score_state: 'SCORED', sleep_id: 's1', created_at: '2026-12-13T05:00:00Z', score: { recovery_score: 71, hrv_rmssd_milli: 64.2, resting_heart_rate: 52 } }],
      '/developer/v2/activity/sleep': [
        {
          id: 's1',
          end: '2026-12-13T05:00:00Z',
          score_state: 'SCORED',
          score: { sleep_performance_percentage: 88, stage_summary: { total_light_sleep_time_milli: 3 * 3.6e6, total_slow_wave_sleep_time_milli: 2 * 3.6e6, total_rem_sleep_time_milli: 2 * 3.6e6 } },
        },
      ],
      '/developer/v2/cycle': [{ start: '2026-12-13T04:00:00Z', score_state: 'SCORED', score: { strain: 9.4 } }],
      '/developer/v2/activity/workout': [{ start: '2026-12-13T10:00:00Z', end: '2026-12-13T11:00:00Z', sport_name: 'running', score_state: 'SCORED', score: { strain: 11, kilojoule: 2000 } }],
    };
    return Response.json({ records: rec[url.pathname] ?? [], next_token: null });
  }) as typeof fetch;
  return { f, calls };
}

const opts = (store: WhoopStore, f: typeof fetch, configured = true) => ({
  clientId: configured ? 'client' : undefined,
  clientSecret: configured ? 'secret' : undefined,
  store,
  fetch: f,
  baseUrl: 'https://whoop.test',
});

describe('WHOOP server (web sign-in)', () => {
  it('reports not configured without keys, and refuses to start sign-in', async () => {
    const store = memStore();
    const { f } = fakeWhoop();
    const st = await (await handleWhoop(new Request(`${SITE}/api/whoop/status?sid=${SID}`), opts(store, f, false))).json();
    expect(st).toMatchObject({ configured: false, connected: false });
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/login?sid=${SID}`), opts(store, f, false))).status).toBe(503);
  });

  it('signs in, stores tokens under the session, and returns records the app turns into days', async () => {
    const store = memStore();
    const { f } = fakeWhoop();
    const o = opts(store, f);

    expect(await (await handleWhoop(new Request(`${SITE}/api/whoop/status?sid=${SID}`), o)).json()).toMatchObject({ configured: true, connected: false, redirectUri: `${SITE}/api/whoop/callback` });

    const login = await handleWhoop(new Request(`${SITE}/api/whoop/login?sid=${SID}`), o);
    expect(login.status).toBe(302);
    const to = new URL(login.headers.get('location')!);
    expect(to.origin + to.pathname).toBe('https://whoop.test/oauth/oauth2/auth');
    expect(to.searchParams.get('redirect_uri')).toBe(`${SITE}/api/whoop/callback`);
    expect(to.searchParams.get('scope')).toContain('read:recovery');
    const state = to.searchParams.get('state')!;

    const cb = await handleWhoop(new Request(`${SITE}/api/whoop/callback?code=good-code&state=${state}`), o);
    expect(cb.status).toBe(200);
    expect(await cb.text()).toContain('WHOOP is connected');
    expect(store.data.get(`tokens:${SID}`)).toMatchObject({ access: 'tok1', refresh: 'ref1' });
    // the state is single use
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/callback?code=good-code&state=${state}`), o)).status).toBe(400);

    expect(await (await handleWhoop(new Request(`${SITE}/api/whoop/status?sid=${SID}`), o)).json()).toMatchObject({ connected: true });

    const rec = await handleWhoop(new Request(`${SITE}/api/whoop/records?sid=${SID}&start=2026-12-01T00:00:00Z`), o);
    expect(rec.status).toBe(200);
    const days = buildWhoopDays(await rec.json());
    const day = days.find((d) => d.recovery !== undefined)!;
    expect(day.recovery).toBe(71);
    expect(day.sleepHours).toBeCloseTo(7);
    expect(days.flatMap((d) => d.workouts ?? [])[0]).toMatchObject({ sport: 'running', minutes: 60 });

    await handleWhoop(new Request(`${SITE}/api/whoop/disconnect`, { method: 'POST', body: JSON.stringify({ sid: SID }) }), o);
    expect(await (await handleWhoop(new Request(`${SITE}/api/whoop/status?sid=${SID}`), o)).json()).toMatchObject({ connected: false });
  });

  it('refreshes an expired token before reading', async () => {
    const store = memStore();
    const { f, calls } = fakeWhoop();
    await store.set(`tokens:${SID}`, { access: 'old', refresh: 'ref0', expiresAt: Date.now() - 1000 });
    const rec = await handleWhoop(new Request(`${SITE}/api/whoop/records?sid=${SID}`), opts(store, f));
    expect(rec.status).toBe(200);
    expect(calls[0]).toBe('/oauth/oauth2/token');
    expect(store.data.get(`tokens:${SID}`)).toMatchObject({ access: 'tok1' });
  });

  it('starts a sign-in only from the app itself', async () => {
    const store = memStore();
    const { f } = fakeWhoop();
    const from = (site: string) => new Request(`${SITE}/api/whoop/login?sid=${SID}`, { headers: { 'sec-fetch-site': site } });
    expect((await handleWhoop(from('cross-site'), opts(store, f))).status).toBe(403);
    expect((await handleWhoop(from('none'), opts(store, f))).status).toBe(403);
    expect((await handleWhoop(from('same-origin'), opts(store, f))).status).toBe(302);
  });

  it('rejects a bad session id and an unknown state', async () => {
    const store = memStore();
    const { f } = fakeWhoop();
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/login?sid=short`), opts(store, f))).status).toBe(400);
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/records?sid=short`), opts(store, f))).status).toBe(400);
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/callback?code=x&state=nope`), opts(store, f))).status).toBe(400);
    expect((await handleWhoop(new Request(`${SITE}/api/whoop/records?sid=${SID}`), opts(store, f))).status).toBe(401);
  });
});
