/**
 * Coach jobs: a Claude request that runs in a Netlify background function (up to 15 minutes)
 * instead of one long streamed connection. A streamed connection is cut after about a minute,
 * which a program read from a PDF or photo can outlast; a phone that pauses the app also drops it.
 *
 *   POST /api/coach-job          the same body the app would stream to /v1/messages → 202 {id}
 *   GET  /api/coach-job/:id      → the job's status: queued, running (with chars), done or error
 *   DELETE /api/coach-job/:id    → forget the job once the app has its result
 *
 * The background runner (runJob) reads the stored request, calls Claude and stores the result.
 * Everything here is plain logic over a small store, so it is tested without Netlify.
 */
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { vetCoachBody } from './request';

export interface JobStore {
  get(key: string): Promise<unknown | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

/** What the app gets back: the text of Claude's answer and why it stopped. */
export interface JobMessage {
  content: { type: 'text'; text: string }[];
  stop_reason: string | null;
}

export type JobStatus =
  | { state: 'queued' | 'running'; chars: number; at: number }
  | { state: 'done'; message: JobMessage; at: number }
  | { state: 'error'; status: number; error: { type: string; message: string }; at: number };

export interface JobEnv {
  apiKey?: string;
  allowedOrigins: string[];
}

/** Calls Claude with a vetted request; reports characters written as they arrive. */
export type Runner = (params: BetaMessageStreamParams, onChars: (n: number) => void) => Promise<JobMessage>;

export const MAX_JOB_BODY = 6_000_000;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const reqKey = (id: string) => `req/${id}`;
const statusKey = (id: string) => `status/${id}`;

/** Written for the person using the app; the app shows it as is. */
const NO_KEY = 'The coach server isn’t set up yet (it has no API key). Add your own key in Programs → settings, or try again later.';

function cors(req: Request, allowed: string[]): Record<string, string> | null {
  const origin = req.headers.get('origin');
  if (!origin || origin === new URL(req.url).origin) return {};
  if (allowed.length && !allowed.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

function json(status: number, body: unknown, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

const coachError = (status: number, message: string, headers: Record<string, string>) => json(status, { type: 'error', error: { type: 'coach_error', message } }, headers);

/**
 * Starts, reads and forgets jobs. `trigger` starts the background runner for a stored job.
 * `newId` is injectable for tests.
 */
export async function handleJobApi(req: Request, store: JobStore, env: JobEnv, trigger: (id: string) => Promise<void>, newId: () => string = () => crypto.randomUUID()): Promise<Response> {
  const headers = cors(req, env.allowedOrigins);
  if (!headers) return coachError(403, 'Origin not allowed.', {});
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const id = path.match(/\/coach-job\/([^/]+)$/)?.[1];

  if (id !== undefined) {
    if (!ID.test(id)) return coachError(404, 'Not found.', headers);
    if (req.method === 'GET') {
      const status = await store.get(statusKey(id));
      if (!status) return coachError(404, 'This request has expired. Please try again.', headers);
      return json(200, status, headers);
    }
    if (req.method === 'DELETE') {
      await Promise.all([store.delete(statusKey(id)), store.delete(reqKey(id))]);
      return new Response(null, { status: 204, headers });
    }
    return coachError(405, 'Use GET or DELETE.', headers);
  }

  if (!/\/coach-job$/.test(path)) return coachError(404, 'Not found.', headers);
  if (req.method !== 'POST') return coachError(405, 'Use POST.', headers);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_JOB_BODY) return coachError(413, 'Request too large.', headers);
  let body: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_JOB_BODY) return coachError(413, 'Request too large.', headers);
    body = JSON.parse(raw);
  } catch {
    return coachError(400, 'Body must be JSON.', headers);
  }
  const params = vetCoachBody(body);
  if (!params) return coachError(400, 'Not a LOCK IN coach request.', headers);
  if (!env.apiKey) return coachError(503, NO_KEY, headers);

  const jobId = newId();
  await store.set(reqKey(jobId), params);
  await store.set(statusKey(jobId), { state: 'queued', chars: 0, at: Date.now() } satisfies JobStatus);
  try {
    await trigger(jobId);
  } catch {
    await Promise.all([store.delete(statusKey(jobId)), store.delete(reqKey(jobId))]);
    return coachError(502, 'The coach couldn’t start. Please try again.', headers);
  }
  return json(202, { id: jobId }, headers);
}

/** How often a running job saves its progress (characters written so far). */
export const PROGRESS_EVERY_MS = 3000;

/** The background side: runs one stored job once and stores its result. */
export async function runJob(id: string, store: JobStore, run: Runner, now: () => number = Date.now): Promise<void> {
  if (!ID.test(id)) return;
  const params = (await store.get(reqKey(id))) as BetaMessageStreamParams | null;
  const status = (await store.get(statusKey(id))) as JobStatus | null;
  // Only a queued job runs: a repeated trigger, or a retry after a crash, does nothing.
  if (!params || status?.state !== 'queued') return;
  await store.set(statusKey(id), { state: 'running', chars: 0, at: now() } satisfies JobStatus);
  let saved = now();
  let saving: Promise<void> = Promise.resolve();
  const onChars = (chars: number) => {
    if (now() - saved < PROGRESS_EVERY_MS) return;
    saved = now();
    saving = saving.then(() => store.set(statusKey(id), { state: 'running', chars, at: saved } satisfies JobStatus)).catch(() => {});
  };
  let result: JobStatus;
  try {
    const message = await run(params, onChars);
    result = { state: 'done', message, at: now() };
  } catch (err) {
    result = { state: 'error', ...describeError(err), at: now() };
  }
  await saving;
  await store.set(statusKey(id), result);
  await store.delete(reqKey(id)).catch(() => {});
}

/** An Anthropic API error (or anything else) as a status and an error body like the API's own. */
export function describeError(err: unknown): { status: number; error: { type: string; message: string } } {
  const e = err as { status?: unknown; error?: { error?: { type?: unknown; message?: unknown } }; message?: unknown };
  const status = typeof e?.status === 'number' ? e.status : 502;
  const inner = e?.error?.error;
  if (typeof e?.status === 'number' && inner && typeof inner.type === 'string') {
    return { status, error: { type: inner.type, message: typeof inner.message === 'string' ? inner.message : '' } };
  }
  return { status, error: { type: 'api_error', message: typeof e?.status === 'number' && typeof e.message === 'string' ? e.message : 'Could not reach Claude.' } };
}

/** Keeps only the answer's text blocks: the app needs nothing else, and the store stays small. */
export function toJobMessage(msg: { content: { type: string; text?: string }[]; stop_reason: string | null }): JobMessage {
  return {
    content: msg.content.filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => ({ type: 'text' as const, text: b.text! })),
    stop_reason: msg.stop_reason,
  };
}
