import { describe, expect, it } from 'vitest';
import webpush from 'web-push';
import { handleApi, sendDue, type RecordStore, type Sender } from './server';
import { planNotifications } from '@/domain/notifications';
import { DEFAULT_NOTIFICATIONS, initialState, type LockInState } from '@/store/store';
import { LIMITS, pushHostAllowed, recordKey, toPushReminders, vetSync, type PushPayload, type PushRecord, type PushSubscriptionJSON } from './shared';

const NOW = Date.UTC(2026, 11, 14, 6, 0);
const MIN = 60_000;
const SUB: PushSubscriptionJSON = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
  keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'abcdefghijklmnopqrstuv' },
};
const rem = (key: string, at: number, extra: Partial<{ title: string; body: string; route: string }> = {}) => ({ key, at, title: 'LIFT A — SQUAT', body: 'Warm-up: quad. A1: Back squat 5 × 5.', route: '/session/b1w1-mon', ...extra });

function memStore() {
  const m = new Map<string, PushRecord>();
  const store: RecordStore = {
    get: async (k) => (m.has(k) ? structuredClone(m.get(k)!) : null),
    set: async (k, r) => void m.set(k, structuredClone(r)),
    delete: async (k) => void m.delete(k),
    keys: async () => [...m.keys()],
  };
  return { m, store };
}
function fakeSender(status = 201) {
  const sent: PushPayload[] = [];
  const send: Sender = async (_s, p) => {
    sent.push(p);
    return status;
  };
  return { sent, send };
}
const ENV = { publicKey: 'pub', privateKey: 'priv', allowedOrigins: ['https://me.github.io'] };
const post = (path: string, body: unknown, origin?: string) =>
  new Request(`https://lockin.netlify.app/api/push/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) } });

describe('web push: what the server accepts', () => {
  it('only sends to browser push services', () => {
    expect(pushHostAllowed('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(pushHostAllowed('https://web.push.apple.com/QM')).toBe(true);
    expect(pushHostAllowed('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(pushHostAllowed('https://wns2-db5p.notify.windows.com/w/?token=x')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://169.254.169.254/latest', 'not a url'])
      expect(pushHostAllowed(bad), bad).toBe(false);
  });

  it('accepts a normal sync and refuses bad reminders', () => {
    const ok = vetSync({ subscription: SUB, reminders: [rem('session:2026-12-14', NOW + 60 * MIN), rem('mission:2026-12-15', NOW + 25 * 60 * MIN)] }, NOW);
    expect(typeof ok).not.toBe('string');
    const bad = (r: unknown[]) => vetSync({ subscription: SUB, reminders: r }, NOW);
    expect(bad(Array.from({ length: LIMITS.reminders + 1 }, (_, i) => rem(`k${i}`, NOW + (i + 1) * MIN)))).toMatch(/at most/);
    expect(bad([rem('a', NOW + 20 * 24 * 3600_000)])).toMatch(/out of range/);
    expect(bad([rem('a', NOW - 3 * 3600_000)])).toMatch(/out of range/);
    expect(bad([rem('a', NOW + MIN, { title: 'x'.repeat(LIMITS.title + 1) })])).toMatch(/text/);
    expect(bad([rem('a', NOW + MIN, { body: 'hi ‮ there' })])).toMatch(/text/);
    expect(bad([rem('a', NOW + MIN, { route: 'https://evil.com' })])).toMatch(/link/);
    expect(bad([rem('a', NOW + MIN, { route: '//evil.com' })])).toMatch(/link/);
    expect(bad([rem('a b', NOW + MIN)])).toMatch(/key/);
    expect(bad([rem('a', NOW + MIN), rem('a', NOW + 2 * MIN)])).toMatch(/key/);
    expect(vetSync({ subscription: { ...SUB, endpoint: 'https://example.com/push' }, reminders: [] }, NOW)).toMatch(/push service/);
    expect(vetSync({ subscription: { ...SUB, keys: { p256dh: 'short', auth: SUB.keys.auth } }, reminders: [] }, NOW)).toMatch(/key/);
  });
});

describe('web push: API', () => {
  it('sync stores the reminders under a hash of the endpoint, unsubscribe deletes them', async () => {
    const { m, store } = memStore();
    const { send } = fakeSender();
    const r = await handleApi(post('sync', { subscription: SUB, reminders: [rem('s1', NOW + 5 * MIN)] }), store, send, ENV, NOW);
    expect(r.status).toBe(200);
    const key = await recordKey(SUB.endpoint);
    expect([...m.keys()]).toEqual([key]);
    expect(key).not.toContain('fcm');
    expect(m.get(key)!.reminders).toHaveLength(1);
    expect((await handleApi(post('unsubscribe', { subscription: SUB }), store, send, ENV, NOW)).status).toBe(200);
    expect(m.size).toBe(0);
  });

  it('refuses other origins, answers allowed ones with CORS, and says when keys are missing', async () => {
    const { store } = memStore();
    const { send } = fakeSender();
    expect((await handleApi(post('sync', {}, 'https://evil.com'), store, send, ENV, NOW)).status).toBe(403);
    const ok = await handleApi(post('sync', { subscription: SUB, reminders: [] }, 'https://me.github.io'), store, send, ENV, NOW);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://me.github.io');
    const key = await handleApi(new Request('https://lockin.netlify.app/api/push/key'), store, send, ENV, NOW);
    expect(await key.json()).toEqual({ publicKey: 'pub' });
    const off = await handleApi(new Request('https://lockin.netlify.app/api/push/key'), store, send, { allowedOrigins: [] }, NOW);
    expect(off.status).toBe(503);
    expect((await handleApi(post('sync', 'x'.repeat(LIMITS.bodyBytes + 10)), store, send, ENV, NOW)).status).toBe(400);
  });

  it('test sends one notification and forgets a subscription the browser dropped', async () => {
    const { m, store } = memStore();
    const live = fakeSender(201);
    await handleApi(post('sync', { subscription: SUB, reminders: [] }), store, live.send, ENV, NOW);
    expect((await handleApi(post('test', { subscription: SUB }), store, live.send, ENV, NOW)).status).toBe(200);
    expect(live.sent[0].title).toBe('LOCK IN');
    const gone = fakeSender(410);
    expect((await handleApi(post('test', { subscription: SUB }), store, gone.send, ENV, NOW)).status).toBe(502);
    expect(m.size).toBe(0);
  });
});

describe('web push: scheduled delivery', () => {
  it('sends each reminder once, when due, and a re-sync does not resend it', async () => {
    const { m, store } = memStore();
    const s = fakeSender();
    const body = { subscription: SUB, reminders: [rem('a', NOW + 5 * MIN, { title: 'A' }), rem('b', NOW + 65 * MIN, { title: 'B' })] };
    await handleApi(post('sync', body), store, s.send, ENV, NOW);

    expect((await sendDue(store, s.send, NOW)).sent).toBe(0);
    expect((await sendDue(store, s.send, NOW + 6 * MIN)).sent).toBe(1);
    expect((await sendDue(store, s.send, NOW + 11 * MIN)).sent).toBe(0);
    // The phone syncs again with the same plan (A is still in it): A stays delivered.
    await handleApi(post('sync', body), store, s.send, ENV, NOW + 12 * MIN);
    expect((await sendDue(store, s.send, NOW + 16 * MIN)).sent).toBe(0);
    expect((await sendDue(store, s.send, NOW + 66 * MIN)).sent).toBe(1);
    expect(s.sent.map((p) => p.title)).toEqual(['A', 'B']);
    expect(s.sent[0]).toEqual({ title: 'A', body: body.reminders[0].body, tag: 'a', route: '/session/b1w1-mon' });
    // Old ones are dropped from storage.
    await sendDue(store, s.send, NOW + 3 * 3600_000);
    expect([...m.values()][0].reminders).toHaveLength(0);
  });

  it('a moved reminder (new time) is sent again; a stale one is skipped', async () => {
    const { store } = memStore();
    const s = fakeSender();
    await handleApi(post('sync', { subscription: SUB, reminders: [rem('a', NOW + 5 * MIN), rem('late', NOW + 6 * MIN)] }), store, s.send, ENV, NOW);
    // Server down for an hour: both are past the stale window and never sent.
    expect((await sendDue(store, s.send, NOW + 60 * MIN)).sent).toBe(0);
    await handleApi(post('sync', { subscription: SUB, reminders: [rem('a', NOW + 90 * MIN)] }), store, s.send, ENV, NOW + 61 * MIN);
    expect((await sendDue(store, s.send, NOW + 91 * MIN)).sent).toBe(1);
  });

  it('deletes subscriptions the push service says are gone, and idle empty ones', async () => {
    const { m, store } = memStore();
    await handleApi(post('sync', { subscription: SUB, reminders: [rem('a', NOW + 5 * MIN)] }), store, fakeSender().send, ENV, NOW);
    const r = await sendDue(store, fakeSender(410).send, NOW + 6 * MIN);
    expect(r.removed).toBe(1);
    expect(m.size).toBe(0);

    await handleApi(post('sync', { subscription: SUB, reminders: [] }), store, fakeSender().send, ENV, NOW);
    await sendDue(store, fakeSender().send, NOW + 10 * 24 * 3600_000);
    expect(m.size).toBe(1);
    await sendDue(store, fakeSender().send, NOW + 31 * 24 * 3600_000);
    expect(m.size).toBe(0);
  });

  it('a failed send is retried on the next run', async () => {
    const { store } = memStore();
    await handleApi(post('sync', { subscription: SUB, reminders: [rem('a', NOW + 5 * MIN)] }), store, fakeSender().send, ENV, NOW);
    expect((await sendDue(store, fakeSender(500).send, NOW + 6 * MIN)).failed).toBe(1);
    expect((await sendDue(store, fakeSender(201).send, NOW + 11 * MIN)).sent).toBe(1);
  });
});

describe('web push: encryption with real keys', () => {
  it('web-push builds an encrypted, VAPID-signed request for our payload', async () => {
    const vapid = webpush.generateVAPIDKeys();
    // A real browser-style key pair for the subscription.
    const ecdh = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', ecdh.publicKey));
    const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64url');
    const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: b64u(raw), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } };
    expect(vetSync({ subscription: sub, reminders: [] }, NOW)).not.toBeTypeOf('string');
    const payload = JSON.stringify({ title: 'LIFT A', body: 'x'.repeat(LIMITS.body), tag: 'k'.repeat(LIMITS.key), route: '/session/x' });
    const req = webpush.generateRequestDetails(sub, payload, { vapidDetails: { subject: 'https://lockin.netlify.app', publicKey: vapid.publicKey, privateKey: vapid.privateKey }, TTL: 3600 });
    expect(req.headers['Content-Encoding']).toBe('aes128gcm');
    expect(String(req.headers.Authorization)).toMatch(/^vapid t=.+, k=/);
    expect((req.body as Buffer).length).toBeLessThan(4096);
    expect((req.body as Buffer).includes(Buffer.from('LIFT A'))).toBe(false);
  });
});

describe('web push: the app’s own plan', () => {
  const st = (): LockInState => ({
    ...initialState,
    settings: { ...initialState.settings, onboarded: true, startDate: '2026-11-30', notifications: { ...DEFAULT_NOTIFICATIONS, enabled: true, types: { ...DEFAULT_NOTIFICATIONS.types, rest: true } } },
  });

  it('every week of the program passes the server’s checks', () => {
    for (let day = 0; day < 16 * 7; day += 3) {
      const now = new Date(2026, 10, 30 + day, 5, 30);
      const plan = planNotifications(st(), now, 7);
      const reminders = toPushReminders(plan, now.getTime());
      expect(reminders.length).toBe(Math.min(plan.length, LIMITS.reminders));
      const v = vetSync({ subscription: SUB, reminders }, now.getTime());
      expect(v, `day ${day}`).not.toBeTypeOf('string');
    }
  });

  it('cleans what the server would refuse instead of losing the whole sync', () => {
    const now = NOW;
    const r = toPushReminders(
      [
        { key: 'weird key é', at: new Date(now + MIN), title: 'x'.repeat(300), body: 'a\u202eb', route: 'https://evil.com' },
        { key: 'weird key é', at: new Date(now + 2 * MIN), title: 'dupe', body: 'dupe' },
        { key: 'past', at: new Date(now - MIN), title: 't', body: 'b' },
      ],
      now,
    );
    expect(r).toHaveLength(1);
    expect(r[0].key).toBe('weird_key__');
    expect(r[0].title.length).toBe(LIMITS.title);
    expect(r[0].body).toBe('ab');
    expect(r[0].route).toBe('/');
    expect(vetSync({ subscription: SUB, reminders: r }, now)).not.toBeTypeOf('string');
  });
});
