import { describe, expect, it } from 'vitest';
import { handleJobApi, PROGRESS_EVERY_MS, runJob, toJobMessage, type JobStatus, type JobStore, type Runner } from './jobs';
import { failureFrom, JobFailure, JobsUnavailable, jobUrl, LOST, runCoachJob, SERVER_DOWN } from './jobClient';
import { coachParams } from './request';
import type { CoachAnswers } from './types';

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
  prompt: 'Wider back please.',
};
const params = coachParams({ kind: 'blueprint', answers });
const SITE = 'https://lockin-train.netlify.app';
const ID = '11111111-2222-4333-8444-555555555555';

function memStore(): JobStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (k) => (data.has(k) ? structuredClone(data.get(k)) : null),
    set: async (k, v) => void data.set(k, structuredClone(v)),
    delete: async (k) => void data.delete(k),
  };
}

const env = { apiKey: 'sk-test', allowedOrigins: [SITE, 'https://lockin-phone.netlify.app'] };
const start = (body: unknown, origin = SITE) => new Request(`${SITE}/api/coach-job`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
/** What the app sends: the params without the SDK-only `betas`. */
const wire = () => {
  const { betas: _b, ...rest } = params as unknown as Record<string, unknown>;
  return rest;
};

describe('coach jobs: server', () => {
  it('stores a vetted request, starts the runner and answers 202 with the id', async () => {
    const store = memStore();
    const started: string[] = [];
    const res = await handleJobApi(
      start(wire()),
      store,
      env,
      async (id) => void started.push(id),
      () => ID,
    );
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ id: ID });
    expect(started).toEqual([ID]);
    expect((store.data.get(`status/${ID}`) as JobStatus).state).toBe('queued');
    expect(store.data.get(`req/${ID}`)).toBeTruthy();
  });

  it('refuses anything that is not a coach request, and says so when the server has no key', async () => {
    const store = memStore();
    const bad = await handleJobApi(
      start({ model: 'x', messages: [] }),
      store,
      env,
      async () => {},
      () => ID,
    );
    expect(bad.status).toBe(400);
    const noKey = await handleJobApi(
      start(wire()),
      store,
      { ...env, apiKey: undefined },
      async () => {},
      () => ID,
    );
    expect(noKey.status).toBe(503);
    expect(((await noKey.json()) as { error: { type: string } }).error.type).toBe('coach_error');
    expect(store.data.size).toBe(0);
  });

  it('refuses sites that are not listed, and answers listed ones with CORS', async () => {
    const store = memStore();
    expect(
      (
        await handleJobApi(
          start(wire(), 'https://evil.example'),
          store,
          env,
          async () => {},
          () => ID,
        )
      ).status,
    ).toBe(403);
    const ok = await handleJobApi(
      start(wire(), 'https://lockin-phone.netlify.app'),
      store,
      env,
      async () => {},
      () => ID,
    );
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://lockin-phone.netlify.app');
  });

  it('cleans up when the runner cannot be started', async () => {
    const store = memStore();
    const res = await handleJobApi(
      start(wire()),
      store,
      env,
      async () => {
        throw new Error('down');
      },
      () => ID,
    );
    expect(res.status).toBe(502);
    expect(store.data.size).toBe(0);
  });

  it('reports a job, forgets it on DELETE, and rejects odd ids', async () => {
    const store = memStore();
    await handleJobApi(
      start(wire()),
      store,
      env,
      async () => {},
      () => ID,
    );
    const get = await handleJobApi(new Request(`${SITE}/api/coach-job/${ID}`), store, env, async () => {});
    expect(((await get.json()) as JobStatus).state).toBe('queued');
    expect((await handleJobApi(new Request(`${SITE}/api/coach-job/../../x`), store, env, async () => {})).status).toBe(404);
    expect((await handleJobApi(new Request(`${SITE}/api/coach-job/${ID}`, { method: 'DELETE' }), store, env, async () => {})).status).toBe(204);
    expect(store.data.size).toBe(0);
    expect((await handleJobApi(new Request(`${SITE}/api/coach-job/${ID}`), store, env, async () => {})).status).toBe(404);
  });
});

describe('coach jobs: background runner', () => {
  it('runs a queued job once, saves progress now and then, and stores the answer', async () => {
    const store = memStore();
    await handleJobApi(
      start(wire()),
      store,
      env,
      async () => {},
      () => ID,
    );
    let t = 0;
    const seen: number[] = [];
    const run: Runner = async (p, onChars) => {
      expect(p.model).toBe(params.model);
      for (let i = 1; i <= 10; i++) {
        t += 1000;
        onChars(i * 100);
        await Promise.resolve();
        seen.push((store.data.get(`status/${ID}`) as { chars: number }).chars);
      }
      return { content: [{ type: 'text', text: '{"ok":true}' }], stop_reason: 'end_turn' };
    };
    await runJob(ID, store, run, () => t);
    const done = store.data.get(`status/${ID}`) as JobStatus;
    expect(done.state).toBe('done');
    expect(done.state === 'done' && done.message.content[0].text).toBe('{"ok":true}');
    expect(store.data.has(`req/${ID}`)).toBe(false);
    // Progress was saved at most every PROGRESS_EVERY_MS, not on every delta.
    expect(new Set(seen).size).toBeLessThanOrEqual(Math.ceil(10_000 / PROGRESS_EVERY_MS) + 1);
    expect(Math.max(...seen)).toBeGreaterThan(0);
    // A second trigger does nothing.
    let again = false;
    await runJob(ID, store, async () => {
      again = true;
      return { content: [], stop_reason: null };
    });
    expect(again).toBe(false);
  });

  it('stores an API failure with its status and type', async () => {
    const store = memStore();
    await handleJobApi(
      start(wire()),
      store,
      env,
      async () => {},
      () => ID,
    );
    await runJob(ID, store, async () => {
      throw Object.assign(new Error('overloaded'), { status: 529, error: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } });
    });
    const s = store.data.get(`status/${ID}`) as JobStatus;
    expect(s.state === 'error' && s.status).toBe(529);
    expect(s.state === 'error' && s.error.type).toBe('overloaded_error');
  });

  it('keeps only the text of an answer', () => {
    expect(toJobMessage({ content: [{ type: 'thinking' }, { type: 'text', text: 'hi' }], stop_reason: 'end_turn' })).toEqual({ content: [{ type: 'text', text: 'hi' }], stop_reason: 'end_turn' });
  });
});

/** A fake site: the job API, plus a runner the test finishes after a few checks. */
function fakeSite(answerAfterPolls = 3, runner?: Runner) {
  const store = memStore();
  let polls = 0;
  let jobId = '';
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    if (req.method === 'GET') {
      polls += 1;
      if (polls === answerAfterPolls) await runJob(jobId, store, runner ?? (async () => ({ content: [{ type: 'text', text: '{"split":[]}' }], stop_reason: 'end_turn' })));
    }
    return handleJobApi(
      req,
      store,
      env,
      async (id) => void (jobId = id),
      () => ID,
    );
  }) as typeof fetch;
  return { store, fetchImpl, polls: () => polls };
}
const noWait = async () => {};

describe('coach jobs: app side', () => {
  it('maps the coach URL to its job URL', () => {
    expect(jobUrl('/api/coach', `${SITE}/#/program`)).toBe(`${SITE}/api/coach-job`);
    expect(jobUrl('https://lockin-train.netlify.app/api/coach/')).toBe(`${SITE}/api/coach-job`);
    expect(jobUrl('https://example.com/my-proxy')).toBeNull();
  });

  it('starts a job, checks on it and returns the answer, then forgets the job', async () => {
    const site = fakeSite(3);
    const msg = await runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: site.fetchImpl, sleep: noWait });
    expect(msg.content[0].text).toBe('{"split":[]}');
    expect(site.polls()).toBe(3);
    await new Promise((r) => setTimeout(r, 0));
    expect(site.store.data.size).toBe(0);
  });

  it('rides out a few failed checks (a phone that dropped signal or paused the app)', async () => {
    const site = fakeSite(6);
    let n = 0;
    const flaky = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET' && ++n <= 3) throw new TypeError('Load failed');
      return site.fetchImpl(input, init);
    }) as typeof fetch;
    const msg = await runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: flaky, sleep: noWait });
    expect(msg.stop_reason).toBe('end_turn');
  });

  it('gives up with a plain message when the server stays out of reach', async () => {
    const site = fakeSite(99);
    const dead = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') throw new TypeError('Load failed');
      return site.fetchImpl(input, init);
    }) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: dead, sleep: noWait, maxMisses: 3 })).rejects.toThrow(LOST);
  });

  it('passes on a failed job as a coach message', async () => {
    const site = fakeSite(2, async () => {
      throw Object.assign(new Error('rate'), { status: 429, error: { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } } });
    });
    const err = await runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: site.fetchImpl, sleep: noWait }).catch((e) => e);
    expect(err).toBeInstanceOf(JobFailure);
    expect(err.code).toBe('busy');
  });

  it('streams instead when the server has no job endpoint', async () => {
    const notFound = (async () => new Response('not found', { status: 404 })) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: notFound, sleep: noWait })).rejects.toBeInstanceOf(JobsUnavailable);
  });

  it('says plainly when the hosting allowance has run out', async () => {
    const off = (async () => Response.json({ error: 'usage_exceeded', message: 'Usage exceeded' }, { status: 503 })) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: off, sleep: noWait })).rejects.toThrow(SERVER_DOWN);
    expect(failureFrom(503, { type: 'error', error: { type: 'coach_error', message: 'No key yet.' } }).message).toBe('No key yet.');
  });

  it('streams instead when the job route itself is broken, but not when streaming would fail the same way', async () => {
    const broken = (async () => new Response('oops', { status: 500 })) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: broken, sleep: noWait })).rejects.toBeInstanceOf(JobsUnavailable);
    const noStart = (async () => Response.json({ type: 'error', error: { type: 'coach_error', message: 'The coach couldn’t start.' } }, { status: 502 })) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: noStart, sleep: noWait })).rejects.toBeInstanceOf(JobsUnavailable);
    const noKey = (async () => Response.json({ type: 'error', error: { type: 'coach_error', message: 'No key yet.' } }, { status: 503 })) as typeof fetch;
    await expect(runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: noKey, sleep: noWait })).rejects.toThrow('No key yet.');
  });

  it('drops a job the background worker never picks up, so the app can stream instead', async () => {
    const site = fakeSite(99);
    const waits: number[] = [];
    const err = await runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: site.fetchImpl, sleep: async (ms) => void waits.push(ms) }).catch((e) => e);
    expect(err).toBeInstanceOf(JobsUnavailable);
    expect(waits.reduce((s, n) => s + n, 0)).toBeGreaterThanOrEqual(25_000);
    await new Promise((r) => setTimeout(r, 0));
    // Deleted, so a late start does nothing.
    expect(site.store.data.size).toBe(0);
  });

  it('checks less often once a job has run for half a minute', async () => {
    const site = fakeSite(20);
    const waits: number[] = [];
    // Running from the first check on, so it is never dropped as stuck.
    const running = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await site.fetchImpl(input, init);
      if ((init?.method ?? 'GET') !== 'GET') return res;
      const body = await res.json();
      return Response.json(body.state === 'queued' ? { state: 'running', chars: 10 } : body);
    }) as typeof fetch;
    await runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: running, sleep: async (ms) => void waits.push(ms) });
    expect(waits.slice(0, 3)).toEqual([2500, 2500, 2500]);
    expect(waits.at(-1)).toBe(5000);
  });

  it('stops when the person cancels', async () => {
    const site = fakeSite(99);
    const ctrl = new AbortController();
    const p = runCoachJob(`${SITE}/api/coach-job`, params, { fetchImpl: site.fetchImpl, pollMs: 5, signal: ctrl.signal });
    setTimeout(() => ctrl.abort(), 20);
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});
