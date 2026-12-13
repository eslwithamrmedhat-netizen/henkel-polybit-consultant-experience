/**
 * LOCK IN on Cloudflare: one Worker serves the app (static assets in dist/) and its API.
 *
 *   /api/coach/*        the AI coach (src/coach/coachServer.ts), streamed: no time limit while the phone listens
 *   /api/program-link   fetches a program from a public link (src/program/link.ts)
 *   /api/push/*         web push reminders (src/push/server.ts); a cron trigger sends what is due
 *   /api/agents/*       the read-only MCP server for AI agents (src/agents/server.ts)
 *   /api/whoop/*        WHOOP sign-in and data for the web app (src/integrations/whoopServer.ts)
 *
 * Anything else under /api answers 404, so the app falls back from coach jobs (a Netlify-only route) to
 * streaming. Data (push subscriptions, agent shares, the VAPID key) lives in one KV namespace, by prefix.
 *
 * Secrets, set in the Cloudflare dashboard (Worker → Settings → Variables and Secrets), never in this repo:
 *   ANTHROPIC_API_KEY (the coach). WHOOP_CLIENT_ID + WHOOP_CLIENT_SECRET (WHOOP sign-in; register
 *   https://<site>/api/whoop/callback as the redirect URL at developer.whoop.com). Optional: VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (else one pair is made and
 *   kept in KV), COACH_ALLOWED_ORIGINS (apps hosted on other sites), VAPID_SUBJECT (else the site's own address).
 */
import { handleAgents, type AgentRecord, type AgentStore } from '../src/agents/server';
import { handleCoach, listOf } from '../src/coach/coachServer';
import { handleProgramLink } from '../src/program/link';
import { handleWhoop } from '../src/integrations/whoopServer';
import { handleApi, sendDue, type RecordStore } from '../src/push/server';
import { pushEnv, pushSender } from './push';
import type { PushRecord } from '../src/push/shared';

export interface KV {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts: { prefix: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}
interface RateLimit {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}
export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  /** Missing until the KV binding is added in the dashboard (Pages upload); checked before use. */
  KV: KV;
  COACH_LIMIT?: RateLimit;
  LINK_LIMIT?: RateLimit;
  ANTHROPIC_API_KEY?: string;
  /** Tests only: a stand-in for the Anthropic API. */
  ANTHROPIC_BASE_URL?: string;
  COACH_ALLOWED_ORIGINS?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  WHOOP_CLIENT_ID?: string;
  WHOOP_CLIENT_SECRET?: string;
  /** Tests only: a stand-in for api.prod.whoop.com. */
  WHOOP_BASE_URL?: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const notFound = () => new Response(JSON.stringify({ error: 'Not found.' }), { status: 404, headers: { 'content-type': 'application/json' } });

/** Per-visitor limits, like Netlify's per-IP rate limits. Without the binding (local runs) nothing is limited. */
const limiter = (rl?: RateLimit) => async (req: Request) => {
  if (!rl) return true;
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  return (await rl.limit({ key: ip })).success;
};

/* ───────────── KV stores ───────────── */

function kvStore<T>(kv: KV, prefix: string) {
  return {
    get: async (key: string) => ((await kv.get(prefix + key, 'json')) as T | null) ?? null,
    set: (key: string, value: T) => kv.put(prefix + key, JSON.stringify(value)),
    delete: (key: string) => kv.delete(prefix + key),
    keys: async () => {
      const out: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await kv.list({ prefix, cursor });
        out.push(...page.keys.map((k) => k.name.slice(prefix.length)));
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
      return out;
    },
  };
}

const subjectFor = (env: Env, url: string) => env.VAPID_SUBJECT || new URL(url).origin;

/** The cron has no request to read the site's address from, so the push routes keep it (one KV write, once). */
const ORIGIN_KEY = 'config:origin';
async function rememberOrigin(kv: KV, origin: string) {
  if ((await kv.get(ORIGIN_KEY, 'json')) !== origin) await kv.put(ORIGIN_KEY, JSON.stringify(origin));
}

/* ───────────── routes ───────────── */

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);

    if (path.startsWith('/api/coach/'))
      return handleCoach(req, {
        apiKey: env.ANTHROPIC_API_KEY,
        allowedOrigins: listOf(env.COACH_ALLOWED_ORIGINS),
        baseURL: env.ANTHROPIC_BASE_URL || undefined,
        allow: limiter(env.COACH_LIMIT),
      });

    if (path === '/api/program-link') {
      if (req.method === 'POST' && !(await limiter(env.LINK_LIMIT)(req))) return new Response(JSON.stringify({ error: 'Too many requests. Wait a minute.' }), { status: 429 });
      return handleProgramLink(req, fetch, listOf(env.COACH_ALLOWED_ORIGINS));
    }

    // Reminders, agent links and WHOOP keep their data in KV: say so plainly when the binding is missing.
    if (!(env as Partial<Env>).KV && /^\/api\/(push|agents|whoop)\//.test(path))
      return new Response(JSON.stringify({ error: 'This site is missing its storage. In Cloudflare, add a KV namespace binding named KV, then deploy again.' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });

    if (path.startsWith('/api/push/')) {
      const keys = await pushEnv(env);
      if (req.method === 'POST' && !env.VAPID_SUBJECT) await rememberOrigin(env.KV, new URL(req.url).origin);
      return handleApi(req, kvStore<PushRecord>(env.KV, 'push:') as RecordStore, pushSender(keys, subjectFor(env, req.url)), keys);
    }

    if (path === '/api/agents/sync' || path === '/api/agents/mcp' || path.startsWith('/api/agents/mcp/'))
      return handleAgents(req, kvStore<AgentRecord>(env.KV, 'agents:') as AgentStore, { allowedOrigins: listOf(env.COACH_ALLOWED_ORIGINS) });

    if (path.startsWith('/api/whoop/')) {
      const store = kvStore<unknown>(env.KV, 'whoop:');
      return handleWhoop(req, { clientId: env.WHOOP_CLIENT_ID, clientSecret: env.WHOOP_CLIENT_SECRET, store, baseUrl: env.WHOOP_BASE_URL || undefined });
    }

    return notFound();
  },

  /** Every 5 minutes: deliver the reminders that are due. */
  async scheduled(_event: unknown, env: Env, ctx: Ctx): Promise<void> {
    ctx.waitUntil(
      (async () => {
        const keys = await pushEnv(env);
        const report = await sendDue(
          kvStore<PushRecord>(env.KV, 'push:') as RecordStore,
          pushSender(keys, env.VAPID_SUBJECT || ((await env.KV.get(ORIGIN_KEY, 'json')) as string | null) || 'https://lockin.invalid'),
        );
        console.log('push-send', JSON.stringify(report));
      })(),
    );
  },
};
