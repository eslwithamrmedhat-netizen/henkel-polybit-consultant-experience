/**
 * LOCK IN "upload a program by link": fetches a public PDF, document or page so the AI coach can
 * read it. Same-origin, or an app on another site listed in COACH_ALLOWED_ORIGINS; https and public
 * hosts only (see src/program/link.ts).
 */
import { handleProgramLink } from '../../src/program/link';

const allowed = (process.env.COACH_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export default async (req: Request) => handleProgramLink(req, fetch, allowed);

export const config = {
  path: '/api/program-link',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
