/**
 * LOCK IN for AI agents: a read-only MCP server (Streamable HTTP, stateless, JSON responses)
 * plus the endpoint the app uses to upload what it shares. Kept free of Netlify imports so it
 * can be tested; netlify/functions/agents.mts wires it up.
 *
 *   POST   /api/agents/sync          Bearer <token>, body { snapshot }   the app uploads its snapshot
 *   DELETE /api/agents/sync          Bearer <token>                      disconnect: the snapshot is deleted
 *   POST   /api/agents/mcp/<token>   MCP JSON-RPC (a secret link, for agents that only take a URL)
 *   POST   /api/agents/mcp           MCP JSON-RPC with Authorization: Bearer <token>
 *
 * The server keeps only a SHA-256 of the token; the token itself lives on the person's device and
 * in the agent they gave it to. Anyone holding the link can read the snapshot, so it is a secret.
 */
import { SNAPSHOT_MAX_BYTES, type AgentSnapshot } from './types';

export interface AgentRecord {
  snapshot: AgentSnapshot;
  createdAt: string;
  updatedAt: string;
}

export interface AgentStore {
  get(key: string): Promise<AgentRecord | null>;
  set(key: string, rec: AgentRecord): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AgentEnv {
  /** Extra origins allowed to upload (comma list). Same-origin calls are always allowed. */
  allowedOrigins: string[];
}

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** A shared copy that hasn't been updated for this long is deleted. */
export const EXPIRE_MS = 30 * 24 * 3600_000;

export async function tokenKey(token: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...(body === null ? {} : { 'content-type': 'application/json' }), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...headers },
  });
}

function cors(req: Request, env: AgentEnv): Record<string, string> | null {
  const origin = req.headers.get('origin');
  if (!origin || origin === new URL(req.url).origin) return {};
  if (!env.allowedOrigins.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization, mcp-protocol-version',
    vary: 'origin',
  };
}

function bearer(req: Request): string | null {
  const m = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(\S+)$/i);
  return m && TOKEN.test(m[1]) ? m[1] : null;
}

async function readJson(req: Request): Promise<unknown> {
  const raw = await req.text();
  if (raw.length > SNAPSHOT_MAX_BYTES + 1000) throw new Error('too big');
  return JSON.parse(raw);
}

/** A snapshot from the app: checked for shape, never trusted beyond that. */
export function vetSnapshot(x: unknown): AgentSnapshot | null {
  const s = x as AgentSnapshot;
  if (!s || typeof s !== 'object' || s.v !== 1 || typeof s.today !== 'string' || typeof s.updatedAt !== 'string') return null;
  for (const k of ['todayPlan', 'week', 'recent', 'readiness', 'recovery'] as const) if (!Array.isArray(s[k])) return null;
  if (s.mood !== undefined && !Array.isArray(s.mood)) return null;
  return s;
}

export async function handleAgents(req: Request, store: AgentStore, env: AgentEnv, now = Date.now()): Promise<Response> {
  const h = cors(req, env);
  if (!h) return json(403, { error: 'Origin not allowed.' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const parts = new URL(req.url).pathname.replace(/\/+$/, '').split('/');
  const i = parts.indexOf('agents');
  const route = parts[i + 1];

  if (route === 'sync') {
    const token = bearer(req);
    if (!token) return json(401, { error: 'Missing token.' }, h);
    const key = await tokenKey(token);
    if (req.method === 'DELETE') {
      await store.delete(key);
      return json(200, { ok: true }, h);
    }
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' }, h);
    let body: { snapshot?: unknown };
    try {
      body = (await readJson(req)) as { snapshot?: unknown };
    } catch {
      return json(400, { error: 'Bad request.' }, h);
    }
    const snapshot = vetSnapshot(body?.snapshot);
    if (!snapshot || JSON.stringify(snapshot).length > SNAPSHOT_MAX_BYTES) return json(400, { error: 'Bad snapshot.' }, h);
    const prev = await store.get(key);
    const at = new Date(now).toISOString();
    await store.set(key, { snapshot, createdAt: prev?.createdAt ?? at, updatedAt: at });
    return json(200, { ok: true, updatedAt: at }, h);
  }

  if (route === 'mcp') {
    const token = parts[i + 2] ?? bearer(req);
    if (req.method !== 'POST') return json(405, { error: 'This server answers POST only.' }, { ...h, allow: 'POST' });
    if (!token || !TOKEN.test(token)) return json(404, { error: 'Not found.' }, h);
    const key = await tokenKey(token);
    const rec = await store.get(key);
    // Unknown, revoked and expired links look the same.
    if (!rec) return json(404, { error: 'Not found.' }, h);
    if (now - Date.parse(rec.updatedAt) > EXPIRE_MS) {
      // Not updated for 30 days (the device lost its link, or the app was removed): delete it.
      await store.delete(key);
      return json(404, { error: 'Not found.' }, h);
    }
    const version = req.headers.get('mcp-protocol-version');
    if (version && !PROTOCOL_VERSIONS.includes(version)) return json(400, { error: 'Unsupported protocol version.' }, h);
    let msg: unknown;
    try {
      msg = await readJson(req);
    } catch {
      return json(400, rpcError(null, -32700, 'Parse error'), h);
    }
    const batch = Array.isArray(msg);
    const out = (batch ? (msg as unknown[]) : [msg]).map((m) => answer(m, rec)).filter((r): r is object => r !== null);
    if (!out.length) return json(202, null, h);
    return json(200, batch ? out : out[0], h);
  }

  return json(404, { error: 'Not found.' }, h);
}

/* ---------------------------------------------------------------- MCP */

interface Rpc {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const rpcError = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const rpcResult = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id, result });

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const NO_INPUT = { type: 'object', properties: {}, additionalProperties: false };

const TOOLS: { name: string; title: string; description: string; pick: (s: AgentSnapshot) => unknown }[] = [
  {
    name: 'get_today',
    title: 'Today',
    description: "Today's planned sessions with every exercise (sets, reps, load cues, rest), plus today's check-in and recovery numbers if logged.",
    pick: (s) => ({
      date: s.today,
      program: s.program,
      sessions: s.todayPlan,
      readiness: s.readiness.find((r) => r.date === s.today) ?? null,
      recovery: s.recovery.find((r) => r.date === s.today) ?? null,
    }),
  },
  {
    name: 'get_week',
    title: 'This week',
    description: 'The training plan for today and the next six days, with each session marked done, missed, today or upcoming.',
    pick: (s) => ({ program: s.program, days: s.week }),
  },
  {
    name: 'get_recent_training',
    title: 'Recent training',
    description: 'Sessions finished in the last 14 days, newest first, with the best set per exercise (kg × reps, RPE when logged).',
    pick: (s) => ({ sessions: s.recent }),
  },
  {
    name: 'get_recovery',
    title: 'Recovery',
    description:
      'The last 14 days of morning check-ins (sleep, energy, stress, soreness, motivation, 1–5) and watch or strap numbers (recovery %, HRV, resting heart rate, sleep hours, strain). Includes journal mood (1–5) only if the person chose to share it.',
    pick: (s) => ({ readiness: s.readiness, devices: s.recovery, ...(s.mood ? { mood: s.mood } : {}) }),
  },
];

const INSTRUCTIONS =
  'Training data a person chose to share from LOCK IN, a strength and conditioning app. Read-only: you cannot change their plan or logs. ' +
  'Use it to answer questions about their training, plan their day around it, or encourage them. It is not medical data; do not diagnose.';

function answer(raw: unknown, rec: AgentRecord): object | null {
  const m = raw as Rpc;
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    return m && typeof m === 'object' && 'id' in m && !('method' in m) ? null : rpcError(m?.id, -32600, 'Invalid request');
  }
  const isNote = !('id' in m) || m.id === undefined;
  if (isNote) return null; // notifications/initialized and friends need no answer
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return rpcResult(m.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'lockin', title: 'LOCK IN', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(m.id, {});
    case 'tools/list':
      return rpcResult(m.id, { tools: TOOLS.map(({ name, title, description }) => ({ name, title, description, inputSchema: NO_INPUT, annotations: { title, ...READ_ONLY } })) });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === m.params?.name);
      if (!tool) return rpcError(m.id, -32602, `Unknown tool: ${String(m.params?.name)}`);
      const data = { ...(tool.pick(rec.snapshot) as object), updatedAt: rec.snapshot.updatedAt };
      return rpcResult(m.id, { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data, isError: false });
    }
    default:
      return rpcError(m.id, -32601, `Method not found: ${m.method}`);
  }
}
