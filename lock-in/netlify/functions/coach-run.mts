/**
 * LOCK IN coach jobs: the background runner. Netlify answers the caller with 202 at once and
 * lets this run for up to 15 minutes; the result goes to Blobs for the app to collect.
 */
import { runJob } from '../../src/coach/jobs';
import { claudeRunner, jobStore } from '../lib/coach-runtime';

export default async (req: Request) => {
  let id = '';
  try {
    id = String(((await req.json()) as { id?: unknown }).id ?? '');
  } catch {
    return;
  }
  // runJob stores any failure as the job's result, so nothing here throws and Netlify never retries.
  await runJob(id, jobStore(), claudeRunner).catch((err) => console.error('coach job failed:', err instanceof Error ? err.message : 'unknown error'));
};

export const config = { path: '/api/coach-run', background: true };
