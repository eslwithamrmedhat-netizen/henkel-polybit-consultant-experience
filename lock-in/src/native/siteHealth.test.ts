import { describe, expect, it } from 'vitest';
import { clockRunning, NO_SERVER, siteHealth } from './siteHealth';

const res =
  (body: string, type: string, status = 200) =>
  async () =>
    new Response(body, { status, headers: { 'content-type': type } });

describe('site health', () => {
  it('reads the server report', async () => {
    const h = await siteHealth(res(JSON.stringify({ server: true, storage: true, nodeCompat: true, coach: false, whoop: true, lastReminderRun: null }), 'application/json') as typeof fetch);
    expect(h).toMatchObject({ server: true, storage: true, coach: false, whoop: true });
  });
  it('treats the app page, a 404 or a network error as no server', async () => {
    expect(await siteHealth(res('<!doctype html>', 'text/html') as typeof fetch)).toEqual(NO_SERVER);
    expect(await siteHealth(res('{}', 'application/json', 404) as typeof fetch)).toEqual(NO_SERVER);
    expect(await siteHealth((async () => Promise.reject(new Error('offline'))) as typeof fetch)).toEqual(NO_SERVER);
  });
  it('counts the clock as running for 15 minutes after a run', () => {
    const now = Date.parse('2026-12-13T10:00:00Z');
    expect(clockRunning('2026-12-13T09:50:00Z', now)).toBe(true);
    expect(clockRunning('2026-12-13T09:40:00Z', now)).toBe(false);
    expect(clockRunning(null, now)).toBe(false);
  });
});
