/**
 * LOCK IN coach server: a Netlify Edge Function that holds the Anthropic API key.
 *
 * The app's SDK client points its baseURL here. Each request is checked against the coach's
 * own prompt and schemas (`vetCoachBody`) and rebuilt from them, so this endpoint can only do
 * the coach's own jobs (programs, form notes, the Studio's AI grade). Claude's streamed answer is piped straight back without parsing,
 * which keeps edge CPU time tiny while a long program is written.
 *
 * Bundled into netlify/edge-functions/coach.js by `npm run build:edge`.
 * Environment: ANTHROPIC_API_KEY (required), COACH_ALLOWED_ORIGINS (comma list, optional).
 */
import Anthropic from '@anthropic-ai/sdk';
import { vetCoachBody } from './request';

declare const Netlify: { env: { get(name: string): string | undefined } };

/** Room for the attached files (FILE_LIMITS.totalChars) plus the request itself. */
const MAX_BODY_BYTES = 6_000_000;

function corsHeaders(req: Request, allowed: string[]): Record<string, string> {
  const origin = req.headers.get('origin');
  if (!origin) return {};
  const ok = allowed.length === 0 || allowed.includes(origin);
  if (!ok) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': req.headers.get('access-control-request-headers') ?? '*',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

const json = (status: number, message: string, headers: Record<string, string>) =>
  new Response(JSON.stringify({ type: 'error', error: { type: 'coach_error', message } }), {
    status,
    headers: { ...headers, 'content-type': 'application/json' },
  });

export default async function coach(req: Request): Promise<Response> {
  const allowed = (Netlify.env.get('COACH_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = req.headers.get('origin');
  const sameOrigin = origin === new URL(req.url).origin;
  const cors = sameOrigin ? {} : corsHeaders(req, allowed);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (origin && !sameOrigin && !cors['access-control-allow-origin']) return json(403, 'Origin not allowed.', {});
  if (req.method !== 'POST' || !new URL(req.url).pathname.endsWith('/v1/messages')) return json(404, 'Not found.', cors);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json(413, 'Request too large.', cors);

  let body: unknown;
  try {
    // Checked again after reading: a chunked upload has no content-length.
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, 'Request too large.', cors);
    body = JSON.parse(raw);
  } catch {
    return json(400, 'Body must be JSON.', cors);
  }
  const params = vetCoachBody(body);
  if (!params) return json(400, 'Not a LOCK IN coach request.', cors);

  const apiKey = Netlify.env.get('ANTHROPIC_API_KEY');
  // Not worth retrying: say so (the SDK honours x-should-retry) so the app shows this at once.
  if (!apiKey)
    return json(503, 'The coach server isn’t set up yet (it has no API key). Add your own key in Programs → settings, or try again later.', {
      ...cors,
      'x-should-retry': 'false',
      'access-control-expose-headers': 'x-should-retry',
    });

  const client = new Anthropic({ apiKey, maxRetries: 2 });
  try {
    const upstream = await client.beta.messages.create({ ...params, stream: true }).asResponse();
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError && err.status) {
      return new Response(JSON.stringify(err.error ?? { type: 'error', error: { type: 'api_error', message: err.message } }), {
        status: err.status,
        headers: { ...cors, 'content-type': 'application/json' },
      });
    }
    return json(502, 'Could not reach Claude.', cors);
  }
}

export const config = {
  path: '/api/coach/*',
  // Each program is 2–5 requests; this allows a few programs a minute per visitor.
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
