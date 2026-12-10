/**
 * One place that builds every Claude request the coach makes. The app (own-key mode) sends
 * these through the SDK, and the server edge function checks incoming requests against them,
 * so the server can only ever be used to write training programs.
 */
import type { BetaContentBlockParam, BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { blueprintRequest, COACH_MODEL, fileLabel, phaseRequest, SYSTEM_PROMPT } from './prompt';
import { BLUEPRINT_SCHEMA, PHASE_SCHEMA } from './schema';
import type { Blueprint, CoachAnswers, CoachFile } from './types';

/** Server-side fallbacks: if a request is refused, the API retries it on a fallback model. */
export const COACH_BETAS = ['server-side-fallback-2026-07-01'];

export const MAX_TOKENS = { blueprint: 8000, phase: 32000 } as const;
export const EFFORT = { blueprint: 'high', phase: 'medium' } as const;

export type CoachCall =
  | { kind: 'blueprint'; answers: CoachAnswers; files?: CoachFile[] }
  | { kind: 'phase'; answers: CoachAnswers; blueprint: Blueprint; index: number };

/** Limits on attached files, enforced in the app and again on the server. */
export const FILE_LIMITS = {
  count: 6,
  /** Base64 characters per image (the app sends JPEGs of at most 1600 px). */
  imageChars: 2_000_000,
  /** Base64 characters per PDF (about 3.7 MB of PDF). */
  pdfChars: 5_000_000,
  /** Characters per text file. */
  textChars: 150_000,
  /** All files together (about 4 MB of files). Keeps a request under 6 MB, the safe
   * size for a Netlify function body. */
  totalChars: 5_500_000,
} as const;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

function fileBlock(f: Pick<CoachFile, 'kind' | 'mediaType' | 'data' | 'name'>): BetaContentBlockParam {
  if (f.kind === 'image') {
    return { type: 'image', source: { type: 'base64', media_type: f.mediaType as (typeof IMAGE_TYPES)[number], data: f.data } };
  }
  if (f.kind === 'pdf') {
    return { type: 'document', title: f.name.slice(0, 80), source: { type: 'base64', media_type: 'application/pdf', data: f.data } };
  }
  return { type: 'document', title: f.name.slice(0, 80), source: { type: 'text', media_type: 'text/plain', data: f.data } };
}

/** The blueprint message: each file with its label first, then the request text. */
function blueprintContent(answers: CoachAnswers, files: CoachFile[]): string | BetaContentBlockParam[] {
  const text = blueprintRequest(answers, files);
  if (!files.length) return text;
  return [
    ...files.flatMap((f, i): BetaContentBlockParam[] => [{ type: 'text', text: fileLabel(f, i) }, fileBlock(f)]),
    { type: 'text', text },
  ];
}

export function coachParams(call: CoachCall): BetaMessageStreamParams {
  const blueprint = call.kind === 'blueprint';
  return {
    model: COACH_MODEL,
    max_tokens: MAX_TOKENS[call.kind],
    system: SYSTEM_PROMPT,
    thinking: { type: 'adaptive' },
    messages: [
      {
        role: 'user',
        content:
          call.kind === 'blueprint' ? blueprintContent(call.answers, call.files ?? []) : phaseRequest(call.answers, call.blueprint, call.index),
      },
    ],
    output_config: {
      effort: EFFORT[call.kind],
      format: { type: 'json_schema', schema: blueprint ? BLUEPRINT_SCHEMA : PHASE_SCHEMA },
    },
    betas: COACH_BETAS,
    fallbacks: 'default',
  };
}

const SCHEMA_KEYS = new Map<string, 'blueprint' | 'phase'>([
  [JSON.stringify(BLUEPRINT_SCHEMA), 'blueprint'],
  [JSON.stringify(PHASE_SCHEMA), 'phase'],
]);

/** Longest athlete message the server accepts (the intake plus the free prompt). */
export const MAX_MESSAGE_CHARS = 24_000;

/**
 * Server side: rebuilds a safe request from an incoming body. Everything except the athlete
 * message comes from our own constants; anything that isn't a coach request returns null.
 */
export function vetCoachBody(body: unknown): BetaMessageStreamParams | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.model !== COACH_MODEL || b.system !== SYSTEM_PROMPT) return null;
  const allowed = new Set(['model', 'max_tokens', 'system', 'thinking', 'messages', 'output_config', 'fallbacks', 'stream']);
  if (Object.keys(b).some((k) => !allowed.has(k))) return null;
  const oc = b.output_config as { format?: { schema?: unknown }; effort?: unknown } | undefined;
  const kind = SCHEMA_KEYS.get(JSON.stringify(oc?.format?.schema ?? null));
  if (!kind) return null;
  const msgs = b.messages;
  if (!Array.isArray(msgs) || msgs.length !== 1) return null;
  const m = msgs[0] as { role?: unknown; content?: unknown };
  if (m.role !== 'user') return null;
  let content: string | BetaContentBlockParam[];
  if (typeof m.content === 'string') {
    if (m.content.length > MAX_MESSAGE_CHARS) return null;
    content = m.content;
  } else {
    // Only the blueprint request carries files.
    if (kind !== 'blueprint') return null;
    const blocks = vetFileBlocks(m.content);
    if (!blocks) return null;
    content = blocks;
  }
  return {
    model: COACH_MODEL,
    max_tokens: MAX_TOKENS[kind],
    system: SYSTEM_PROMPT,
    thinking: { type: 'adaptive' },
    messages: [{ role: 'user', content }],
    output_config: {
      effort: EFFORT[kind],
      format: { type: 'json_schema', schema: kind === 'blueprint' ? BLUEPRINT_SCHEMA : PHASE_SCHEMA },
    },
    betas: COACH_BETAS,
    fallbacks: 'default',
  };
}

const LABEL = /^<file index="\d{1,2}" name="[^"<>\n\r]{0,80}">[^<>\n\r]{0,200}<\/file>$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Checks file blocks from a client: [label, file] pairs (at most FILE_LIMITS.count) and the
 * request text last. Returns freshly built blocks, or null if anything is off.
 */
export function vetFileBlocks(content: unknown): BetaContentBlockParam[] | null {
  if (!Array.isArray(content) || content.length < 3 || content.length % 2 !== 1) return null;
  const pairs = (content.length - 1) / 2;
  if (pairs > FILE_LIMITS.count) return null;
  const out: BetaContentBlockParam[] = [];
  let total = 0;
  for (let k = 0; k < pairs; k++) {
    const label = content[2 * k] as { type?: unknown; text?: unknown };
    if (label?.type !== 'text' || typeof label.text !== 'string' || !LABEL.test(label.text)) return null;
    out.push({ type: 'text', text: label.text });
    const f = content[2 * k + 1] as { type?: unknown; title?: unknown; source?: { type?: unknown; media_type?: unknown; data?: unknown } };
    const src = f?.source;
    if (!src || typeof src.data !== 'string' || !src.data) return null;
    const data = src.data;
    total += data.length;
    const title = typeof f.title === 'string' ? f.title.slice(0, 80) : 'file';
    if (f.type === 'image') {
      if (src.type !== 'base64' || !IMAGE_TYPES.includes(src.media_type as (typeof IMAGE_TYPES)[number])) return null;
      if (data.length > FILE_LIMITS.imageChars || !BASE64.test(data)) return null;
      out.push(fileBlock({ kind: 'image', mediaType: src.media_type as CoachFile['mediaType'], data, name: title }));
    } else if (f.type === 'document' && src.type === 'base64') {
      if (src.media_type !== 'application/pdf' || data.length > FILE_LIMITS.pdfChars || !BASE64.test(data)) return null;
      out.push(fileBlock({ kind: 'pdf', mediaType: 'application/pdf', data, name: title }));
    } else if (f.type === 'document' && src.type === 'text') {
      if (src.media_type !== 'text/plain' || data.length > FILE_LIMITS.textChars) return null;
      out.push(fileBlock({ kind: 'text', mediaType: 'text/plain', data, name: title }));
    } else return null;
  }
  if (total > FILE_LIMITS.totalChars) return null;
  const last = content[content.length - 1] as { type?: unknown; text?: unknown };
  if (last?.type !== 'text' || typeof last.text !== 'string' || last.text.length > MAX_MESSAGE_CHARS) return null;
  out.push({ type: 'text', text: last.text });
  return out;
}
