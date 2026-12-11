/**
 * LOCK IN coach server on Netlify: an Edge Function around `coachServer.ts`, which holds the logic.
 *
 * Bundled into netlify/edge-functions/coach.js by `npm run build:edge`.
 * Environment: ANTHROPIC_API_KEY (required), COACH_ALLOWED_ORIGINS (comma list, optional).
 */
import { handleCoach, listOf } from './coachServer';

declare const Netlify: { env: { get(name: string): string | undefined } };

export default function coach(req: Request): Promise<Response> {
  return handleCoach(req, { apiKey: Netlify.env.get('ANTHROPIC_API_KEY'), allowedOrigins: listOf(Netlify.env.get('COACH_ALLOWED_ORIGINS')) });
}

export const config = {
  path: '/api/coach/*',
  // Each program is 2–5 requests; this allows a few programs a minute per visitor.
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
