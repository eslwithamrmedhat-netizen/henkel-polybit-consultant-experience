import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { EXPIRE_MS, handleAgents, tokenKey, type AgentRecord, type AgentStore } from './server';
import { buildSnapshot } from './share';
import { newToken } from './client';
import { initialState, type LockInState } from '@/store/store';
import type { AgentSnapshot } from './types';
import { generateLocally } from '@/coach/engine';
import { buildProgram } from '@/coach/expand';
import { programFor } from '@/coach/library';
import type { CoachAnswers } from '@/coach/types';
import { activateCustomProgram } from '@/program/program';
import { sessionsOn } from '@/domain/schedule';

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

  it('deletes a shared copy that has not been updated for 30 days', async () => {
    const { m, store } = memory();
    const token = newToken();
    await upload(store, token);
    const later = Date.now() + EXPIRE_MS + 60_000;
    const res = await handleAgents(
      new Request(`${ORIGIN}/api/agents/mcp/${token}`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }),
      store,
      { allowedOrigins: [] },
      later,
    );
    expect(res.status).toBe(404);
    expect(m.size).toBe(0);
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

  it('stops serving mood once a snapshot without it is uploaded', async () => {
    const { store } = memory();
    const token = newToken();
    await upload(store, token, buildSnapshot({ ...state, agents: { enabled: true, shareMood: true } }, journal));
    const client = await connectClient(store, `${ORIGIN}/api/agents/mcp/${token}`);
    const before = JSON.stringify(await client.callTool({ name: 'get_recovery', arguments: {} }));
    expect(before).toContain('mood');
    await upload(store, token, buildSnapshot({ ...state, agents: { enabled: true, shareMood: false } }, journal));
    const after = JSON.stringify(await client.callTool({ name: 'get_recovery', arguments: {} }));
    expect(after).not.toContain('mood');
    await client.close();
  });
});

describe('what agents see with a program running', () => {
  const answers: CoachAnswers = {
    style: 'hypertrophy',
    goal: 'Build muscle',
    level: 'intermediate',
    days: 4,
    minutes: 60,
    preferredDays: [],
    equipment: 'full_gym',
    weeks: 8,
    limits: [],
    limitNote: '',
    otherSports: '',
    prompt: '',
  };
  afterEach(() => activateCustomProgram(null));

  it('shares the plan, exercises and best sets, but no notes or source text', () => {
    const { plan } = buildProgram(generateLocally(answers), answers.days, answers.weeks, 'cagt01');
    const p = { id: 'cagt01', plan, answers, source: 'engine' as const, createdAt: '2026-12-01T10:00:00Z', startDate: '2026-12-07' };
    activateCustomProgram(programFor(p));
    const base: LockInState = { ...initialState, settings: { ...initialState.settings, onboarded: true, devDate: '2026-12-11' }, customPrograms: { [p.id]: p }, activeProgramId: p.id };
    // Log the first session of the week with one heavy set.
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];
    const done = days.flatMap((d) => sessionsOn(base, d).map((ref) => ({ d, ref })))[0];
    const ex = done.ref.session.sections.flatMap((x) => x.exercises).find((e) => e.sets)!;
    const state: LockInState = {
      ...base,
      sessions: {
        [done.ref.session.id]: {
          status: 'complete',
          date: done.d,
          elapsedSec: 3000,
          warmup: {},
          exercises: { [ex.id]: { sets: [{ load: '100', reps: '5', rpe: '8', note: 'secret set note' } as never] } },
        } as never,
      },
    };
    const snap = buildSnapshot(state);
    expect(snap.program?.totalWeeks).toBe(8);
    expect(snap.week).toHaveLength(7);
    expect(snap.week.some((d) => d.sessions.length > 0)).toBe(true);
    expect(snap.recent).toHaveLength(1);
    expect(snap.recent[0].topSets[0]).toEqual({ exercise: ex.name, load: 100, reps: 5, rpe: 8 });
    expect(snap.recent[0].minutes).toBe(50);
    const text = JSON.stringify(snap);
    expect(text).not.toContain('secret set note');
    const sources = done.ref.session.sections
      .flatMap((x) => x.exercises)
      .map((e) => (e as { source?: string }).source)
      .filter((t): t is string => !!t && t.length > 25);
    for (const src of sources) expect(text).not.toContain(src);
    const notes = done.ref.session.sections
      .flatMap((x) => x.exercises)
      .map((e) => e.notes)
      .filter((t): t is string => !!t && t.length > 12);
    for (const n of notes) expect(text).not.toContain(n);
  });
});
