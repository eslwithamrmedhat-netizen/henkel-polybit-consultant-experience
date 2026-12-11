/**
 * LOCK IN "upload a program by link": fetches a public PDF, document or page so the AI coach can
 * read it. Same-origin only; https and public hosts only (see src/program/link.ts).
 */
import { handleProgramLink } from '../../src/program/link';

export default async (req: Request) => handleProgramLink(req);

export const config = {
  path: '/api/program-link',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
