/**
 * The coach inside a claude.ai page (the private trial copy). There the page cannot reach the Anthropic API or a
 * server, but it can ask Claude on the viewer's own account: `claude.use('sample')`. This file turns one Messages
 * request (system, text, photos, PDFs, a JSON schema) into one such call and hands back the answer in the shape
 * callClaude returns. Outside claude.ai `window.claude` does not exist and nothing here runs.
 */
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { JobMessage } from './jobs';
import { loadPdfjs } from '@/import/pdfjs';

type SampleFn = ((input: string, opts?: Record<string, unknown>) => Promise<{ text: string; truncated: boolean }>) & {
  json: <T>(input: string, opts?: Record<string, unknown>) => Promise<T>;
  limits: () => Promise<{ maxPromptBytes: number; images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] } }>;
};
interface SampleError {
  code: string;
  message: string;
  text?: string;
}
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/** True inside a claude.ai page, where the coach asks Claude through the page. */
export function hostAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.claude?.use === 'function';
}

let samplePromise: Promise<SampleFn | null> | null = null;
function hostSample(): Promise<SampleFn | null> {
  samplePromise ??= (window.claude!.use('sample') as Promise<SampleFn | null>).catch(() => null);
  return samplePromise;
}

/** Thrown with a message written for the person using the app. */
export class HostProblem extends Error {
  constructor(
    message: string,
    readonly code: 'refused' | 'too_long' | 'bad_output' | 'auth' | 'busy' | 'network' | 'server',
  ) {
    super(message);
  }
}

const PAGE_TEXT_MIN = 150; // fewer characters per page than this: a scan, so send pictures of the pages
const MAX_PDF_IMAGES = 10;

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A PDF → its text by page, and pictures of the pages when the text is too thin to read (scans). */
async function readPdf(b64: string, maxImages: number): Promise<{ text: string; images: Blob[]; pages: number }> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: b64ToBytes(b64) }).promise;
  try {
    const parts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const it of tc.items as { str?: string; hasEOL?: boolean }[]) {
        line += it.str ?? '';
        if (it.hasEOL) {
          lines.push(line);
          line = '';
        } else line += ' ';
      }
      if (line.trim()) lines.push(line);
      parts.push(
        `--- page ${p} ---\n${lines
          .map((l) => l.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join('\n')}`,
      );
    }
    const text = parts.join('\n');
    const images: Blob[] = [];
    if (maxImages > 0 && text.replace(/--- page \d+ ---/g, '').replace(/\s/g, '').length < PAGE_TEXT_MIN * doc.numPages) {
      for (let p = 1; p <= Math.min(doc.numPages, maxImages); p++) {
        const page = await doc.getPage(p);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 1600 / Math.max(base.width, base.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport } as never).promise;
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
        if (blob) images.push(blob);
      }
    }
    return { text, images, pages: doc.numPages };
  } finally {
    await doc.destroy();
  }
}

type Block = { type: string; text?: string; source?: { type: string; media_type?: string; data?: string }; title?: string };

/** The request as one prompt plus pictures. Exported for tests. */
export async function toPrompt(params: BetaMessageStreamParams, maxImages: number): Promise<{ prompt: string; images: Blob[] }> {
  const out: string[] = [];
  const images: Blob[] = [];
  const sys = typeof params.system === 'string' ? params.system : (params.system ?? []).map((b) => b.text).join('\n\n');
  if (sys.trim()) out.push(`# Your instructions\n\n${sys.trim()}`);
  for (const m of params.messages) {
    const blocks: Block[] = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : (m.content as Block[]);
    const said: string[] = [];
    for (const b of blocks) {
      if (b.type === 'text' && b.text) said.push(b.text);
      else if (b.type === 'image' && b.source?.type === 'base64' && b.source.data) {
        if (images.length < maxImages) {
          images.push(new Blob([b64ToBytes(b.source.data) as BlobPart], { type: b.source.media_type || 'image/jpeg' }));
          said.push(`[Photo ${images.length} is attached.]`);
        } else said.push('[A photo was left out: too many pictures for one request.]');
      } else if (b.type === 'document' && b.source?.type === 'text' && b.source.data) {
        said.push(`<document${b.title ? ` title="${b.title}"` : ''}>\n${b.source.data}\n</document>`);
      } else if (b.type === 'document' && b.source?.type === 'base64' && b.source.media_type === 'application/pdf' && b.source.data) {
        const pdf = await readPdf(b.source.data, maxImages - images.length);
        const first = images.length + 1;
        images.push(...pdf.images);
        const pics = pdf.images.length ? ` Pictures of pages 1-${pdf.images.length} are attached as photos ${first}-${images.length}.` : '';
        said.push(`<document${b.title ? ` title="${b.title}"` : ''} pages="${pdf.pages}">\n${pdf.text}\n</document>${pics}`);
      }
    }
    out.push(`# ${m.role === 'user' ? 'Request' : 'Your earlier answer'}\n\n${said.join('\n\n')}`);
  }
  const schema = (params.output_config as { format?: { schema?: unknown } } | undefined)?.format?.schema;
  if (schema) out.push(`# Answer format\n\nReply with only one JSON value, no prose, that matches this JSON Schema exactly (every listed property present):\n\n${JSON.stringify(schema)}`);
  return { prompt: out.join('\n\n'), images };
}

const abortError = () => new DOMException('The request was stopped.', 'AbortError');

/** claude.ai runs a couple of a page's calls at once and turns a flood away, so the phases queue here. */
const MAX_AT_ONCE = 2;
let running = 0;
const waiting: (() => void)[] = [];
async function turn<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  running += 1;
  try {
    return await fn();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

/** One coach request through the claude.ai page. Throws HostProblem, or an AbortError when stopped. */
export async function callHost(params: BetaMessageStreamParams, signal: AbortSignal | undefined, onChars: (n: number) => void): Promise<JobMessage> {
  const sample = await hostSample();
  if (!sample) throw new HostProblem('Claude isn’t available on this page. Open the trial from your Claude account.', 'server');
  if (signal?.aborted) throw abortError();
  const limits = await sample.limits().catch(() => null);
  const maxImages = Math.min(limits?.images?.maxCount ?? 0, MAX_PDF_IMAGES);
  let built: { prompt: string; images: Blob[] };
  try {
    built = await toPrompt(params, maxImages);
  } catch (e) {
    console.error('LOCK IN: could not prepare the files', e);
    throw new HostProblem('This file couldn’t be opened here. Try the Text tab (paste the program), or photos of the pages.', 'server');
  }
  const { prompt, images } = built;
  if (limits && new TextEncoder().encode(prompt).length > limits.maxPromptBytes) throw new HostProblem('This is too much for one request. Send fewer or shorter files.', 'too_long');
  const json = Boolean((params.output_config as { format?: unknown } | undefined)?.format);
  const opts = {
    signal,
    modelTier: 'default',
    cache: false,
    onText: ({ text }: { text: string }) => onChars(text.length),
    ...(images.length ? { images } : {}),
  };
  try {
    const text = await turn(async () => (json ? JSON.stringify(await sample.json(prompt, opts)) : (await sample(prompt, opts)).text));
    return { content: [{ type: 'text', text }], stop_reason: 'end_turn' };
  } catch (e) {
    const err = e as SampleError;
    switch (err?.code) {
      case 'cancelled':
        throw abortError();
      case 'refused':
        return { content: [], stop_reason: 'refusal' };
      case 'not_granted':
        throw new HostProblem('Claude wasn’t allowed for this page. Reload it and choose Allow when asked.', 'auth');
      case 'rate_limited':
        throw new HostProblem('Claude is limiting requests from this page right now (your usage limit, or too many at once). Wait a minute and try again.', 'busy');
      case 'queue_overflow':
        throw new HostProblem('Too many requests at once. Try again.', 'busy');
      case 'prompt_too_large':
        throw new HostProblem('This is too much for one request. Send fewer or shorter files.', 'too_long');
      case 'invalid_json':
        throw new HostProblem('The coach’s answer came out unreadable. Try again.', 'bad_output');
      case 'image_rejected':
      case 'images_unavailable':
        throw new HostProblem('A photo couldn’t be sent. Try a smaller JPEG or PNG.', 'server');
      default:
        console.error('LOCK IN: Claude call failed', err);
        throw new HostProblem(`Claude couldn’t answer${err?.code ? ` (${err.code})` : ''}. Try again.`, 'server');
    }
  }
}
