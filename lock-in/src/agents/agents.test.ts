import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { handleAgents, tokenKey, type AgentRecord, type AgentStore } from './server';
import { buildSnapshot } from './share';
import { newToken } from './client';
import { initialState, type LockInState } from '@/store/store';
import type { AgentSnapshot } from './types';

const ORIGIN = 'https://lockin.test';

function memory() {
  const m = new Map<string, AgentRecord>();
  const store: AgentStore = { get: async (k) => m.get(k) ?? null, set: async (k, r) => void m.set(k, r), delete: async (k) => void m.delete(k) };
  return { m, store };
}

const serve = (store: AgentStore) => (input: string | URL | Request, init?: RequestInit) => handleAgents(new Request(input, init), store, { allowedOrigins: [] });

const SNAP: AgentSnapshot = {
  v: 1,
  updatedAt: '2026-12-11T08:00:00.000Z',
  today: '2026-12-11',
  program: { name: 'Hypertrophy 8', week: 2, totalWeeks: 8 },
  todayPlan: [{ title: 'Upper · push', kind: 'lift', durationMin: 60, status: 'today', exercises: [{ name: 'Bench press', sets: 4, reps: '6–8' }] }],
  week: [{ date: '2026-12-11', sessions: [{ title: 'Upper · push', status: 'today' }] }],
  recent: [{ date: '2026-12-10', title: 'Lower', status: 'complete', topSets: [{ exercise: 'Back squat', load: 120, reps: 5 }] }],
  readiness: [],
  recovery: [{ date: '2026-12-11', recovery: 71, hrv: 64 }],
};

async function upload(store: AgentStore, token: string, snapshot: unknown = SNAP) {
  return serve(store)(`${ORIGIN}/api/agents/sync`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ snapshot }) });
}

async function connectClient(store: AgentStore, url: string, headers?: Record<string, string>) {
  const client = new Client({ name: 'test-agent', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: serve(store), requestInit: { headers } }));
  return client;
}

describe('agents server', () => {
  it('keeps only a hash of the token', async () => {
    const { m, store } = memory();
    const token = newToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await upload(store, token)).status).toBe(200);
    expect([...m.keys()]).toEqual([await tokenKey(token)]);
    expect(JSON.stringify([...m.entries()])).not.toContain(token);
  });

  it('answers a real MCP client over the secret link, read-only', async () => {
    const { store } = memory();
    const token = newToken();
    await upload(store, token);
    const client = await connectClient(store, `${ORIGIN}/api/agents/mcp/${token}`);
    expect(client.getServerVersion()?.name).toBe('lockin');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['get_today', 'get_week', 'get_recent_training', 'get_recovery']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false)).toBe(true);
    const today = await client.callTool({ name: 'get_today', arguments: {} });
    const data = today.structuredContent as { sessions: { exercises: { name: string }[] }[]; recovery: { recovery: number } };
    expect(data.sessions[0].exercises[0].name).toBe('Bench press');
    expect(data.recovery.recovery).toBe(71);
    await expect(client.callTool({ name: 'delete_everything', arguments: {} })).rejects.toThrow();
    await client.close();
  });

  it('also takes the token as a bearer header', async () => {
    const { store } = memory();
    const token = newToken();
    await upload(store, token);
    const client = await connectClient(store, `${ORIGIN}/api/agents/mcp`, { authorization: `Bearer ${token}` });
    const r = await client.callTool({ name: 'get_recent_training', arguments: {} });
    expect((r.structuredContent as { sessions: unknown[] }).sessions).toHaveLength(1);
    await client.close();
  });

  it('stops answering once disconnected, and unknown links look the same', async () => {
    const { m, store } = memory();
    const token = newToken();
    await upload(store, token);
    const del = await serve(store)(`${ORIGIN}/api/agents/sync`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    expect(del.status).toBe(200);
    expect(m.size).toBe(0);
    await expect(connectClient(store, `${ORIGIN}/api/agents/mcp/${token}`)).rejects.toThrow();
    const res = await serve(store)(`${ORIGIN}/api/agents/mcp/${newToken()}`, { method: 'POST', body: '{}' });
    expect(res.status).toBe(404);
  });

  it('refuses uploads without a token, bad snapshots and other origins', async () => {
    const { store } = memory();
    expect((await serve(store)(`${ORIGIN}/api/agents/sync`, { method: 'POST', body: JSON.stringify({ snapshot: SNAP }) })).status).toBe(401);
    expect((await upload(store, newToken(), { v: 2 })).status).toBe(400);
    const other = await serve(store)(`${ORIGIN}/api/agents/sync`, {
      method: 'POST',
      headers: { origin: 'https://evil.test', authorization: `Bearer ${newToken()}` },
      body: JSON.stringify({ snapshot: SNAP }),
    });
    expect(other.status).toBe(403);
    expect((await serve(store)(`${ORIGIN}/api/agents/mcp/${newToken()}`, { method: 'GET' })).status).toBe(405);
  });
});

describe('what agents can see', () => {
  const state: LockInState = {
    ...initialState,
    settings: { ...initialState.settings, onboarded: true, name: 'Secret Name', devDate: '2026-12-11' },
    coach: { apiKey: 'sk-ant-secret' },
    demoLinks: { 'back squat': 'https://example.com/private-video' },
    physique: [{ date: '2026-12-01', note: 'private physique note' } as never],
    readiness: { '2026-12-11': { date: '2026-12-11', sleep: 4, energy: 4, stress: 2, soreness: 2, motivation: 5, bodyweight: '82.4', concern: true, concernTypes: ['knee'] } as never },
    agents: { enabled: true, shareMood: false },
  };
  const journal = [{ id: 'j1', date: '2026-12-11', at: 0, mood: 2, feelings: ['tired'], text: 'my private journal words' }];

  it('never includes names, keys, notes, links, journal text or body weight', () => {
    const s = JSON.stringify(buildSnapshot(state, journal));
    for (const secret of ['Secret Name', 'sk-ant-secret', 'private-video', 'private physique note', 'my private journal words', 'tired', '82.4', 'knee']) expect(s).not.toContain(secret);
    expect(s).not.toContain('"mood"');
  });

  it('includes the daily mood number only when mood sharing is on', () => {
    const snap = buildSnapshot({ ...state, agents: { enabled: true, shareMood: true } }, journal);
    expect(snap.mood).toEqual([{ date: '2026-12-11', mood: 2 }]);
    expect(JSON.stringify(snap)).not.toContain('my private journal words');
  });
});
