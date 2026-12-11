/** LOCK IN coach jobs: the app checks on a job here every few seconds (see src/coach/jobs.ts). */
import { handleJobApi } from '../../src/coach/jobs';
import { jobEnv, jobStore } from '../lib/coach-runtime';

export default async (req: Request) =>
  handleJobApi(req, jobStore(), jobEnv(), async () => {
    throw new Error('not here');
  });

export const config = {
  path: '/api/coach-job/:id',
  method: ['GET', 'DELETE', 'OPTIONS'],
  // A program checks a few jobs at once, every few seconds.
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
