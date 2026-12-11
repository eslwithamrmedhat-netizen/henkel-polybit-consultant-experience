/**
 * LOCK IN coach server, shared by the Netlify Edge Function (`edge.ts`) and the Cloudflare Worker
 * (`cloudflare/worker.ts`). It holds the Anthropic API key.
 *
 * The app's SDK client points its baseURL here. Each request is checked against the coach's own prompt and
 * schemas (`vetCoachBody`) and rebuilt from them, so this endpoint can only do the coach's own jobs (programs,
 * form notes, the Studio's AI grade). Claude's streamed answer is piped straight back without parsing.
 *
 * CPU: both hosts cap CPU time per request (Cloudflare's free plan at 10 ms). Long file texts are cut out of
 * the raw body before parsing and pasted back into the outgoing request (`cutBlobs`), so a 4 MB upload costs
 * a few milliseconds instead of fifty.
 */
import Anthropic from '@anthropic-ai/sdk';
import { cutBlobs, pasteBlobs, vetCoachBody } from './request';

export interface CoachServerEnv {
  apiKey?: string;
  /** Origins of LOCK IN apps hosted on other sites; empty allows any. */
  allowedOrigins: string[];
  /** Tests only: a stand-in for the Anthropic API. */
  baseURL?: string;
  /** False when this visitor has made too many requests. */
  allow?: (req: Request) => Promise<boolean>;
}

/** Room for the attached files (FILE_LIMITS.totalChars) plus the request itself. */
export const MAX_BODY_BYTES = 6_000_000;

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

export const listOf = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export async function handleCoach(req: Request, env: CoachServerEnv): Promise<Response> {
  const origin = req.headers.get('origin');
  const sameOrigin = origin === new URL(req.url).origin;
  const cors = sameOrigin ? {} : corsHeaders(req, env.allowedOrigins);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (origin && !sameOrigin && !cors['access-control-allow-origin']) return json(403, 'Origin not allowed.', {});
  if (req.method !== 'POST' || !new URL(req.url).pathname.endsWith('/v1/messages')) return json(404, 'Not found.', cors);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json(413, 'Request too large.', cors);
  if (env.allow && !(await env.allow(req))) return json(429, 'Too many coach requests from here. Wait a minute and try again.', { ...cors, 'retry-after': '60' });

  let body: unknown;
  let blobs: string[];
  try {
    // Checked again after reading: a chunked upload has no content-length.
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, 'Request too large.', cors);
    const cut = cutBlobs(raw);
    blobs = cut.blobs;
    body = JSON.parse(cut.skeleton);
  } catch {
    return json(400, 'Body must be JSON.', cors);
  }
  const params = vetCoachBody(body, blobs);
  if (!params) return json(400, 'Not a LOCK IN coach request.', cors);

  // Not worth retrying: say so (the SDK honours x-should-retry) so the app shows this at once.
  if (!env.apiKey)
    return json(503, 'The coach server isn’t set up yet (it has no API key). Add your own key in Programs → settings, or try again later.', {
      ...cors,
      'x-should-retry': 'false',
      'access-control-expose-headers': 'x-should-retry',
    });

  const client = new Anthropic({
    apiKey: env.apiKey,
    maxRetries: 2,
    ...(env.baseURL ? { baseURL: env.baseURL } : {}),
    // The SDK serialises the short request; the cut-out file texts go back in on the way out.
    fetch: (url, init) => fetch(url, init && typeof init.body === 'string' ? { ...init, body: pasteBlobs(init.body, blobs) } : init),
  });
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
