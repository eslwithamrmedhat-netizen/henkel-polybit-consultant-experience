/**
 * One place that builds every Claude request the app makes. The app (own-key mode) sends
 * these through the SDK, and the server edge function checks incoming requests against them,
 * so the server can only be used for the coach's own jobs: programs, form and technique notes,
 * and the Studio's AI grade.
 */
import type { BetaContentBlockParam, BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { blueprintRequest, COACH_MODEL, fileLabel, phaseRequest, SYSTEM_PROMPT, UPLOAD_RULES } from './prompt';
import type { FormAnalysis } from '@/form/types';
import { FORM_SYSTEM, formRequestText, stillLabel, type FormContext } from './formPrompt';
import type { MovementAnalysis } from '@/form/movement';
import { BLUEPRINT_SCHEMA, FORM_NOTES_SCHEMA, GRADE_SCHEMA, PHASE_SCHEMA, TECHNIQUE_NOTES_SCHEMA } from './schema';
import { GRADE_SYSTEM, GRADE_TEXT_MAX, gradeRequestText, type GradeInput } from './gradePrompt';
import { TECHNIQUE_SYSTEM, techniqueRequestText } from './techniquePrompt';
import type { Blueprint, CoachAnswers, CoachFile } from './types';

/** Server-side fallbacks: if a request is refused, the API retries it on a fallback model. */
export const COACH_BETAS = ['server-side-fallback-2026-07-01'];

export const MAX_TOKENS = { blueprint: 8000, phase: 32000, form: 6000, technique: 6000, grade: 8000 } as const;
export const EFFORT = { blueprint: 'high', phase: 'medium', form: 'high', technique: 'high', grade: 'medium' } as const;

type Kind = keyof typeof MAX_TOKENS;
const SYSTEM: Record<Kind, string> = { blueprint: SYSTEM_PROMPT, phase: SYSTEM_PROMPT, form: FORM_SYSTEM, technique: TECHNIQUE_SYSTEM, grade: GRADE_SYSTEM };
const SCHEMA: Record<Kind, unknown> = { blueprint: BLUEPRINT_SCHEMA, phase: PHASE_SCHEMA, form: FORM_NOTES_SCHEMA, technique: TECHNIQUE_NOTES_SCHEMA, grade: GRADE_SCHEMA };

/** A still from a form-check clip: JPEG (base64, no data: prefix) with the skeleton drawn on. */
export interface FormStill {
  t: number;
  label: string;
  data: string;
}

export type CoachCall =
  | { kind: 'blueprint'; answers: CoachAnswers; files?: CoachFile[] }
  /** An uploaded program's phases are written from the file too, so it rides along. */
  | { kind: 'phase'; answers: CoachAnswers; blueprint: Blueprint; index: number; files?: CoachFile[] }
  | { kind: 'form'; analysis: FormAnalysis; context: FormContext; stills?: FormStill[] }
  | { kind: 'technique'; movement: MovementAnalysis; context: FormContext; stills?: FormStill[] }
  /** One JPEG (base64, at most STILL_LIMITS.chars) of the picture to grade. */
  | { kind: 'grade'; image: string; input: GradeInput };

/** Stills sent with a form check, enforced in the app and again on the server. */
export const STILL_LIMITS = { count: 4, chars: 700_000 } as const;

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
  return withFiles(blueprintRequest(answers, files), files);
}

function withFiles(text: string, files: CoachFile[]): string | BetaContentBlockParam[] {
  if (!files.length) return text;
  return [...files.flatMap((f, i): BetaContentBlockParam[] => [{ type: 'text', text: fileLabel(f, i) }, fileBlock(f)]), { type: 'text', text }];
}

/** The form- and technique-check message: each still with its label first, then the measurements. */
function stillsContent(text: string, all: FormStill[] = []): string | BetaContentBlockParam[] {
  const stills = all.slice(0, STILL_LIMITS.count);
  if (!stills.length) return text;
  return [
    ...stills.flatMap((s, i): BetaContentBlockParam[] => [
      { type: 'text', text: stillLabel(s, i) },
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: s.data } },
    ]),
    { type: 'text', text },
  ];
}

/** The AI grade message: the picture, then the measurements and wishes. */
function gradeContent(image: string, text: string): BetaContentBlockParam[] {
  return [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
    { type: 'text', text },
  ];
}

function build(kind: Kind, content: string | BetaContentBlockParam[]): BetaMessageStreamParams {
  return {
    model: COACH_MODEL,
    max_tokens: MAX_TOKENS[kind],
    system: SYSTEM[kind],
    thinking: { type: 'adaptive' },
    messages: [{ role: 'user', content }],
    output_config: { effort: EFFORT[kind], format: { type: 'json_schema', schema: SCHEMA[kind] as Record<string, unknown> } },
    betas: COACH_BETAS,
    fallbacks: 'default',
  };
}

export function coachParams(call: CoachCall): BetaMessageStreamParams {
  const content =
    call.kind === 'blueprint'
      ? blueprintContent(call.answers, call.files ?? [])
      : call.kind === 'phase'
        ? withFiles(phaseRequest(call.answers, call.blueprint, call.index), call.answers.from === 'upload' ? (call.files ?? []) : [])
        : call.kind === 'form'
          ? stillsContent(formRequestText(call.analysis, call.context), call.stills)
          : call.kind === 'technique'
            ? stillsContent(techniqueRequestText(call.movement, call.context), call.stills)
            : gradeContent(call.image, gradeRequestText(call.input));
  return build(call.kind, content);
}

const SCHEMA_KEYS = new Map<string, Kind>((Object.keys(SCHEMA) as Kind[]).map((k) => [JSON.stringify(SCHEMA[k]), k]));

/** Longest athlete message the server accepts (the intake plus the free prompt). */
export const MAX_MESSAGE_CHARS = 24_000;

/**
 * Server side: rebuilds a safe request from an incoming body. Everything except the athlete
 * message comes from our own constants; anything that isn't a coach request returns null.
 */
export function vetCoachBody(body: unknown): BetaMessageStreamParams | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.model !== COACH_MODEL) return null;
  const allowed = new Set(['model', 'max_tokens', 'system', 'thinking', 'messages', 'output_config', 'fallbacks', 'stream']);
  if (Object.keys(b).some((k) => !allowed.has(k))) return null;
  const oc = b.output_config as { format?: { schema?: unknown }; effort?: unknown } | undefined;
  const kind = SCHEMA_KEYS.get(JSON.stringify(oc?.format?.schema ?? null));
  if (!kind || b.system !== SYSTEM[kind]) return null;
  const msgs = b.messages;
  if (!Array.isArray(msgs) || msgs.length !== 1) return null;
  const m = msgs[0] as { role?: unknown; content?: unknown };
  if (m.role !== 'user') return null;
  let content: string | BetaContentBlockParam[];
  if (typeof m.content === 'string') {
    if (m.content.length > MAX_MESSAGE_CHARS) return null;
    content = m.content;
  } else {
    // Only program requests carry files, and only the form and technique checks carry stills.
    const blocks =
      kind === 'blueprint' || kind === 'phase' ? vetFileBlocks(m.content) : kind === 'form' || kind === 'technique' ? vetStillBlocks(m.content) : kind === 'grade' ? vetGradeBlocks(m.content) : null;
    if (!blocks) return null;
    // A phase only carries files when it is copying an uploaded program.
    if (kind === 'phase') {
      const last = blocks.at(-1) as { type?: string; text?: string } | undefined;
      if (last?.type !== 'text' || !last.text?.includes(UPLOAD_RULES)) return null;
    }
    content = blocks;
  }
  return build(kind, content);
}

/** Checks an AI grade message: exactly one JPEG, then one short text. */
export function vetGradeBlocks(content: unknown): BetaContentBlockParam[] | null {
  if (!Array.isArray(content) || content.length !== 2) return null;
  const img = content[0] as { type?: unknown; source?: { type?: unknown; media_type?: unknown; data?: unknown } };
  const src = img?.source;
  if (img?.type !== 'image' || src?.type !== 'base64' || src.media_type !== 'image/jpeg') return null;
  if (typeof src.data !== 'string' || !src.data || src.data.length > STILL_LIMITS.chars || !BASE64.test(src.data)) return null;
  const last = content[1] as { type?: unknown; text?: unknown };
  if (last?.type !== 'text' || typeof last.text !== 'string' || !last.text || last.text.length > GRADE_TEXT_MAX) return null;
  return gradeContent(src.data, last.text);
}

const STILL_LABEL = /^<still index="[1-4]" t="\d{1,3}\.\d{2}">[^<>"\n\r]{0,60}<\/still>$/;

/** Checks form-check blocks: [label, JPEG] pairs (at most 4) and the request text last. */
export function vetStillBlocks(content: unknown): BetaContentBlockParam[] | null {
  if (!Array.isArray(content) || content.length < 3 || content.length % 2 !== 1) return null;
  const pairs = (content.length - 1) / 2;
  if (pairs > STILL_LIMITS.count) return null;
  const out: BetaContentBlockParam[] = [];
  for (let k = 0; k < pairs; k++) {
    const label = content[2 * k] as { type?: unknown; text?: unknown };
    if (label?.type !== 'text' || typeof label.text !== 'string' || !STILL_LABEL.test(label.text)) return null;
    out.push({ type: 'text', text: label.text });
    const img = content[2 * k + 1] as { type?: unknown; source?: { type?: unknown; media_type?: unknown; data?: unknown } };
    const src = img?.source;
    if (img?.type !== 'image' || src?.type !== 'base64' || src.media_type !== 'image/jpeg') return null;
    if (typeof src.data !== 'string' || !src.data || src.data.length > STILL_LIMITS.chars || !BASE64.test(src.data)) return null;
    out.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: src.data } });
  }
  const last = content[content.length - 1] as { type?: unknown; text?: unknown };
  if (last?.type !== 'text' || typeof last.text !== 'string' || last.text.length > MAX_MESSAGE_CHARS) return null;
  out.push({ type: 'text', text: last.text });
  return out;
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
