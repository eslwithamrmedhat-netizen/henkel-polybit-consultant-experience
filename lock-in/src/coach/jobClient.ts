/**
 * The app side of coach jobs (see jobs.ts): start a job, then check on it every few seconds
 * until Claude's answer is ready. No connection stays open, so nothing can cut it partway, and
 * a phone that pauses the app for a while picks the answer up when it comes back.
 */
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { JobMessage, JobStatus } from './jobs';

type Code = 'refused' | 'too_long' | 'bad_output' | 'auth' | 'busy' | 'network' | 'server';

/** A job that failed, with a message written for the person using the app. */
export class JobFailure extends Error {
  constructor(
    message: string,
    readonly code: Code,
  ) {
    super(message);
  }
}

/** This coach server has no job endpoint (an older or custom server): stream instead. */
export class JobsUnavailable extends Error {}

/** Netlify's answer when the hosting account has used up its allowance. */
export const SERVER_DOWN = 'The LOCK IN server is switched off for now: its hosting allowance has run out. Try again later, or add your own Anthropic API key in Programs → settings.';
export const LOST = 'Lost touch with the coach. Check your connection and try again.';

/** /api/coach → /api/coach-job; null when the coach URL doesn't end in /coach. */
export function jobUrl(coachUrl: string, base: string = globalThis.location?.href ?? 'http://localhost/'): string | null {
  try {
    const u = new URL(coachUrl, base);
    const path = u.pathname.replace(/\/+$/, '');
    if (!/\/coach$/.test(path)) return null;
    u.pathname = `${path}-job`;
    u.search = '';
    return u.href;
  } catch {
    return null;
  }
}

/** Turns a server answer (Netlify's, the coach's own or the Anthropic API's) into a failure. */
export function failureFrom(status: number, body: unknown): JobFailure {
  const b = (body && typeof body === 'object' ? body : {}) as { error?: unknown };
  if (b.error === 'usage_exceeded') return new JobFailure(SERVER_DOWN, 'server');
  const e = (b.error && typeof b.error === 'object' ? b.error : {}) as { type?: unknown; message?: unknown };
  if (e.type === 'coach_error' && typeof e.message === 'string' && e.message) return new JobFailure(e.message, 'server');
  if (status === 401 || status === 403 || e.type === 'authentication_error' || e.type === 'permission_error') return new JobFailure('The coach server’s API key was rejected.', 'auth');
  if (status === 429 || e.type === 'rate_limit_error') return new JobFailure('The coach is busy right now. Try again in a minute.', 'busy');
  if (status === 529 || status === 503 || e.type === 'overloaded_error') return new JobFailure('The coach is overloaded right now. Try again in a minute.', 'busy');
  if (status === 413 || status === 400 || e.type === 'invalid_request_error' || e.type === 'request_too_large')
    return new JobFailure('The coach couldn’t take this request. A file may be too large or unreadable.', 'server');
  return new JobFailure(`The coach server answered ${status || 'with an error'}.`, 'server');
}

function isFinalStartError(status: number, body: unknown): boolean {
  const b = (body && typeof body === 'object' ? body : {}) as { error?: unknown };
  if (b.error === 'usage_exceeded') return true;
  const e = (b.error && typeof b.error === 'object' ? b.error : {}) as { type?: unknown };
  return status === 503 && e.type === 'coach_error';
}

export interface JobOptions {
  signal?: AbortSignal;
  onChars?: (n: number) => void;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** How often to check on the job for its first half minute; every 5 s after that. */
  pollMs?: number;
  /** A job still waiting to start after this long (ms) is dropped, and the app streams instead. */
  queuedLimitMs?: number;
  /** Checks in a row that may fail (no signal, a server hiccup) before giving up. */
  maxMisses?: number;
  /** Longest a job may take, in ms of waiting. */
  deadlineMs?: number;
}

function abortError(): Error {
  return new DOMException('Aborted', 'AbortError');
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** Runs one Claude request as a job. Throws JobFailure, JobsUnavailable or the AbortError. */
export async function runCoachJob(url: string, params: BetaMessageStreamParams, opts: JobOptions = {}): Promise<JobMessage> {
  const f = opts.fetchImpl ?? fetch;
  const wait = opts.sleep ?? sleep;
  const { signal } = opts;
  const pollMs = opts.pollMs ?? 2500;
  const queuedLimit = opts.queuedLimitMs ?? 25_000;
  const maxMisses = opts.maxMisses ?? 12;
  const deadline = opts.deadlineMs ?? 15 * 60 * 1000;

  // The body is what the SDK would send: `betas` travels as a header there, and the server adds it back.
  const { betas: _betas, ...body } = params as BetaMessageStreamParams & { betas?: unknown };
  let res: Response;
  try {
    res = await f(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new JobFailure('Could not reach the coach. Check your connection and try again.', 'network');
  }
  if (res.status === 404 || res.status === 405) throw new JobsUnavailable();
  const started = await readJson(res);
  // A broken job route falls back to streaming. Not when the hosting allowance ran out or the server
  // has no key: streaming goes through the same server and would fail the same way.
  if (res.status >= 500 && !isFinalStartError(res.status, started)) throw new JobsUnavailable();
  if (!res.ok) throw failureFrom(res.status, started);
  const id = (started as { id?: unknown } | null)?.id;
  if (typeof id !== 'string' || !id) throw new JobFailure('The coach answered in a way this app doesn’t understand.', 'server');
  const jobAt = `${url.replace(/\/+$/, '')}/${encodeURIComponent(id)}`;
  const forget = () => void f(jobAt, { method: 'DELETE' }).catch(() => {});

  let misses = 0;
  let waited = 0;
  for (;;) {
    const step = waited < 30_000 ? pollMs : Math.max(pollMs, 5000);
    await wait(step, signal);
    waited += step;
    if (waited > deadline) {
      forget();
      throw new JobFailure('The coach took too long. Please try again.', 'server');
    }
    let poll: Response;
    try {
      poll = await f(jobAt, { method: 'GET', signal, cache: 'no-store' });
    } catch (err) {
      if (signal?.aborted) throw err;
      if (++misses > maxMisses) throw new JobFailure(LOST, 'network');
      continue;
    }
    const body = await readJson(poll);
    if (!poll.ok) {
      // A brief server hiccup is retried; anything else is final.
      if ((poll.status === 502 || poll.status === 504 || poll.status === 500) && ++misses <= maxMisses) continue;
      throw failureFrom(poll.status, body);
    }
    misses = 0;
    const status = body as JobStatus;
    if (status.state === 'queued' && waited >= queuedLimit) {
      // The background worker never picked it up. Deleting the job stops a late start from running it too.
      forget();
      throw new JobsUnavailable();
    }
    if (status.state === 'queued' || status.state === 'running') {
      opts.onChars?.(status.chars ?? 0);
      continue;
    }
    forget();
    if (status.state === 'done') return status.message;
    if (status.state === 'error') throw failureFrom(status.status, { error: status.error });
    throw new JobFailure('The coach answered in a way this app doesn’t understand.', 'server');
  }
}
