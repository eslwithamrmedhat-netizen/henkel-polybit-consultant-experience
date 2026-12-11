/**
 * LOCK IN coach jobs: starts a Claude request in the background (see src/coach/jobs.ts).
 * Environment: ANTHROPIC_API_KEY; COACH_ALLOWED_ORIGINS for apps hosted on other sites.
 */
import { handleJobApi } from '../../src/coach/jobs';
import { jobEnv, jobStore } from '../lib/coach-runtime';

export default async (req: Request) =>
  handleJobApi(req, jobStore(), jobEnv(), async (id) => {
    const res = await fetch(new URL('/api/coach-run', req.url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
    if (!res.ok) throw new Error(`coach-run answered ${res.status}`);
  });

export const config = {
  path: '/api/coach-job',
  method: ['POST', 'OPTIONS'],
  // Each program is 2–5 requests; this allows a few programs a minute per visitor.
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
