/**
 * "Upload a program" by link: the server fetches a public program (PDF, text, a Google Doc or
 * Sheet, a web page) so the AI coach can read it. Browsers can't fetch most of these themselves
 * (no CORS), so this runs in a Netlify function at /api/program-link.
 *
 * Only https, only public hosts, every redirect re-checked, at most 4 MB, no cookies or keys.
 */

export const LINK_MAX_BYTES = 4_000_000;
export const LINK_TEXT_MAX = 150_000;

export interface LinkFile {
  kind: 'pdf' | 'text';
  name: string;
  /** Base64 for a PDF, plain text otherwise. */
  data: string;
}

/** Turns share links into direct downloads where the service has one. */
export function directLink(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return raw.trim();
  }
  const doc = u.hostname === 'docs.google.com' && u.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/);
  if (doc) {
    const [, type, id] = doc;
    const format = type === 'spreadsheets' ? 'csv' : 'pdf';
    return `https://docs.google.com/${type}/d/${id}/export?format=${format}`;
  }
  const drive = u.hostname === 'drive.google.com' && (u.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1] ?? (u.pathname === '/open' ? u.searchParams.get('id') : null));
  if (drive) return `https://drive.google.com/uc?export=download&id=${drive}`;
  if (u.hostname.endsWith('dropbox.com')) {
    u.searchParams.set('dl', '1');
    return u.toString();
  }
  return u.toString();
}

/** Hosts a public-link fetch must never reach: this machine, private networks, cloud metadata. */
export function isBlockedHost(host: string): boolean {
  const h = host
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home')) return true;
  if (!h.includes('.') && !h.includes(':')) return true; // bare intranet names
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (/^\d+$/.test(h) || /^0x/i.test(h)) return true; // integer or hex IPv4 spellings
  if (h.includes(':')) return h === '::' || h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:');
  return false;
}

export class LinkProblem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function checkUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new LinkProblem('That doesn’t look like a link.');
  }
  if (u.protocol !== 'https:') throw new LinkProblem('Use an https:// link.');
  if (u.username || u.password) throw new LinkProblem('Links with a username or password aren’t accepted.');
  if (u.port && u.port !== '443') throw new LinkProblem('Use a normal https link.');
  if (isBlockedHost(u.hostname)) throw new LinkProblem('That link points to a private address.');
  return u;
}

/** Strips a web page down to its readable text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

function nameFrom(u: URL, type: string, disposition: string | null): string {
  const fromHeader = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1];
  const base = fromHeader ? decodeURIComponent(fromHeader) : decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '') || u.hostname;
  const clean =
    base
      .replace(/[^\w .()-]/g, ' ')
      .trim()
      .slice(0, 70) || 'program';
  return type === 'pdf' && !/\.pdf$/i.test(clean) ? `${clean}.pdf` : clean;
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function readCapped(res: Response): Promise<Uint8Array> {
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > LINK_MAX_BYTES) throw new LinkProblem('That file is over 4 MB. Download it and upload the file instead.', 413);
  if (!res.body) return new Uint8Array(await res.arrayBuffer()).slice(0, LINK_MAX_BYTES);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > LINK_MAX_BYTES) {
      await reader.cancel();
      throw new LinkProblem('That file is over 4 MB. Download it and upload the file instead.', 413);
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Fetches one public program link. `fetchImpl` is injectable for tests. */
export async function fetchProgramLink(raw: string, fetchImpl: typeof fetch = fetch): Promise<LinkFile> {
  let u = checkUrl(directLink(raw));
  let res: Response | undefined;
  for (let hop = 0; hop < 5; hop++) {
    res = await fetchImpl(u.toString(), {
      redirect: 'manual',
      credentials: 'omit',
      headers: { accept: 'application/pdf,text/*,application/json;q=0.9,*/*;q=0.5', 'user-agent': 'LOCK-IN-program-import' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      u = checkUrl(new URL(res.headers.get('location')!, u).toString());
      continue;
    }
    break;
  }
  if (!res || (res.status >= 300 && res.status < 400)) throw new LinkProblem('That link redirects too many times.');
  if (res.status === 401 || res.status === 403) throw new LinkProblem('That link isn’t public. Share it as “anyone with the link”, or upload the file.');
  if (res.status === 404) throw new LinkProblem('Nothing was found at that link.');
  if (!res.ok) throw new LinkProblem(`The site answered ${res.status}. Try uploading the file instead.`, 502);
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const bytes = await readCapped(res);
  const isPdf = type === 'application/pdf' || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46);
  if (isPdf) return { kind: 'pdf', name: nameFrom(u, 'pdf', res.headers.get('content-disposition')), data: toBase64(bytes) };
  const textual = !type || type.startsWith('text/') || type === 'application/json' || type === 'application/xhtml+xml' || type === 'application/csv';
  if (!textual) throw new LinkProblem('That link isn’t a PDF, a document or a web page. Download it and upload the file instead.', 415);
  const text = new TextDecoder().decode(bytes);
  const body = type.includes('html') || /^\s*<(!doctype|html)/i.test(text) ? htmlToText(text) : text;
  if (body.trim().length < 40) throw new LinkProblem('That page has almost no text. If it needs a login, upload the file instead.', 422);
  return { kind: 'text', name: nameFrom(u, 'text', res.headers.get('content-disposition')), data: body.slice(0, LINK_TEXT_MAX) };
}

/** The /api/program-link handler: POST {url} → LinkFile JSON. */
/** CORS for an app hosted on another site; that site must be listed in COACH_ALLOWED_ORIGINS. */
function linkCors(req: Request, allowed: string[]): Record<string, string> | null {
  const origin = req.headers.get('origin');
  if (!origin || origin === new URL(req.url).origin) return {};
  if (!allowed.includes(origin)) return null;
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
}

export async function handleProgramLink(req: Request, fetchImpl: typeof fetch = fetch, allowedOrigins: string[] = []): Promise<Response> {
  const cors = linkCors(req, allowedOrigins);
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors };
  if (!cors) return new Response(JSON.stringify({ error: 'Origin not allowed.' }), { status: 403, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Use POST.' }), { status: 405, headers });
  let url = '';
  try {
    url = String(((await req.json()) as { url?: unknown }).url ?? '');
  } catch {
    return new Response(JSON.stringify({ error: 'Send {"url": "https://…"}.' }), { status: 400, headers });
  }
  try {
    return new Response(JSON.stringify(await fetchProgramLink(url, fetchImpl)), { status: 200, headers });
  } catch (e) {
    const p = e instanceof LinkProblem ? e : new LinkProblem('Couldn’t open that link. Try uploading the file instead.', 502);
    return new Response(JSON.stringify({ error: p.message }), { status: p.status, headers });
  }
}
