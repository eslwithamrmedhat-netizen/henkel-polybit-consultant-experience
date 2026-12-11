/**
 * "How the UAE moves" on Cloudflare: serves the pre-built survey (site/) and stores its answers, which the
 * pages post to "/" exactly as they did for Netlify Forms (form-name, fields, honeypot "bot-field").
 *
 * Answers: GET /responses.csv?form=workout&key=… (or form=coach) downloads them. The key is the secret
 * SURVEY_EXPORT_KEY, set in the Cloudflare dashboard (Worker → Settings → Variables and Secrets); without
 * it there is no download link at all.
 */

interface KV {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  list(opts: { prefix: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}
export interface SurveyEnv {
  ASSETS: { fetch(req: Request): Promise<Response> };
  KV: KV;
  SURVEY_EXPORT_KEY?: string;
}

export const FORMS = ['workout', 'coach'] as const;
const MAX_BODY = 20_000;
const MAX_FIELDS = 80;

export type Answer = Record<string, string>;

/** Reads one posted reply. Null for anything that isn't a survey reply; 'bot' when the honeypot is filled. */
export function parseReply(body: string): { form: (typeof FORMS)[number]; answer: Answer } | 'bot' | null {
  if (body.length > MAX_BODY) return null;
  const p = new URLSearchParams(body);
  const form = p.get('form-name');
  if (!form || !(FORMS as readonly string[]).includes(form)) return null;
  if ((p.get('bot-field') ?? '') !== '') return 'bot';
  const answer: Answer = {};
  let n = 0;
  for (const [k, v] of p) {
    if (k === 'form-name' || k === 'bot-field') continue;
    if (++n > MAX_FIELDS || k.length > 60) return null;
    // A tick-all question arrives as the same name several times: one column, answers joined.
    answer[k] = answer[k] ? `${answer[k]} | ${v.slice(0, 2000)}` : v.slice(0, 2000);
  }
  return { form: form as (typeof FORMS)[number], answer };
}

const cell = (v: string | undefined) => {
  const s = v ?? '';
  // Keep spreadsheet apps from running a cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** One row per reply, one column per field (in first-seen order), received time first. */
export function toCsv(rows: { received: string; answer: Answer }[]): string {
  const cols: string[] = [];
  for (const r of rows) for (const k of Object.keys(r.answer)) if (!cols.includes(k)) cols.push(k);
  const lines = [['received', ...cols].map(cell).join(',')];
  for (const r of rows) lines.push([r.received, ...cols.map((c) => r.answer[c])].map(cell).join(','));
  return lines.join('\n');
}

/** Same-length comparison that doesn't stop at the first difference. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function exportCsv(env: SurveyEnv, url: URL): Promise<Response> {
  const key = url.searchParams.get('key') ?? '';
  const form = url.searchParams.get('form') ?? '';
  if (!env.SURVEY_EXPORT_KEY || !sameSecret(key, env.SURVEY_EXPORT_KEY) || !(FORMS as readonly string[]).includes(form)) return new Response('Not found', { status: 404 });
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.KV.list({ prefix: `reply:${form}:`, cursor });
    names.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  const rows: { received: string; answer: Answer }[] = [];
  for (const name of names.sort()) {
    const r = (await env.KV.get(name, 'json')) as { received: string; answer: Answer } | null;
    if (r) rows.push(r);
  }
  return new Response(toCsv(rows), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${form}-responses.csv"`, 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(req: Request, env: SurveyEnv): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/responses.csv' && req.method === 'GET') return exportCsv(env, url);
    if (req.method === 'POST' && url.pathname === '/') {
      const reply = parseReply(await req.text());
      if (!reply) return new Response('Bad request', { status: 400 });
      // A bot gets the same answer as a person, so it learns nothing.
      if (reply === 'bot') return new Response('OK');
      const received = new Date().toISOString();
      await env.KV.put(`reply:${reply.form}:${received}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify({ received, answer: reply.answer }));
      return new Response('OK');
    }
    return env.ASSETS.fetch(req);
  },
};
