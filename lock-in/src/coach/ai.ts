/**
 * Writes a program with Claude, then falls back to the on-device engine if anything fails.
 *
 * Two ways to reach Claude:
 *  - server: the LOCK IN coach server (holds the API key). Each request runs there as a background
 *            job the app checks on (jobClient.ts), so no long connection can be cut partway.
 *            A server without jobs gets the request streamed to its /v1/messages instead.
 *  - key:    the athlete's own Anthropic API key, kept on this device only
 *
 * The program is written in two steps: a blueprint (split, phases, principles), then one
 * request per phase, run in parallel. `expand.ts` turns that into the full week-by-week plan.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { generateLocally } from './engine';
import { sanitiseBlueprint, sanitisePhase } from './expand';
import type { FormAnalysis } from '@/form/types';
import type { MovementAnalysis } from '@/form/movement';
import type { FormContext } from './formPrompt';
import { coachParams, STILL_LIMITS, type CoachCall, type FormStill } from './request';
import { JobFailure, JobsUnavailable, jobUrl, LOST, runCoachJob, SERVER_DOWN } from './jobClient';
import type { JobMessage } from './jobs';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { callHost, HostProblem } from './host';
import type { Blueprint, CoachAnswers, CoachFile, GeneratedPlan, PhasePlan } from './types';

export type CoachMode = { kind: 'server'; url: string } | { kind: 'key'; apiKey: string } | { kind: 'host' } | { kind: 'engine' };

export interface CoachProgress {
  stage: 'blueprint' | 'phases' | 'building';
  /** Phases finished / total (stage "phases"). */
  done: number;
  total: number;
  /** Characters of program written so far — enough to show that work is moving. */
  chars: number;
}

export interface CoachResult {
  plan: GeneratedPlan;
  /** Set when Claude couldn't be used and the on-device coach wrote the program instead. */
  fallbackReason?: string;
}

export class CoachError extends Error {
  constructor(
    message: string,
    readonly code: 'refused' | 'too_long' | 'bad_output' | 'auth' | 'busy' | 'network' | 'server',
  ) {
    super(message);
  }
}

/** Default coach server, set at build time (VITE_COACH_URL). Empty when not configured. */
export const DEFAULT_COACH_URL: string = (import.meta.env.VITE_COACH_URL as string | undefined) ?? '';

export async function makeClient(mode: Exclude<CoachMode, { kind: 'engine' } | { kind: 'host' }>): Promise<Anthropic> {
  const { default: AnthropicSDK } = await import('@anthropic-ai/sdk');
  if (mode.kind === 'server') {
    return new AnthropicSDK({
      baseURL: new URL(mode.url, globalThis.location?.href).href.replace(/\/+$/, ''),
      apiKey: 'lock-in-coach', // placeholder: the server swaps in the real key
      dangerouslyAllowBrowser: true,
      maxRetries: 1,
      timeout: 10 * 60 * 1000,
    });
  }
  return new AnthropicSDK({ apiKey: mode.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 10 * 60 * 1000 });
}

export async function explain(err: unknown): Promise<CoachError> {
  if (err instanceof CoachError) return err;
  if (err instanceof JobFailure) return new CoachError(err.message, err.code);
  if (err instanceof HostProblem) return new CoachError(err.message, err.code);
  const { default: SDK } = await import('@anthropic-ai/sdk');
  if (err instanceof SDK.AuthenticationError || err instanceof SDK.PermissionDeniedError) return new CoachError('The API key was rejected.', 'auth');
  if (err instanceof SDK.RateLimitError) return new CoachError('The coach is busy right now.', 'busy');
  if (err instanceof SDK.BadRequestError || (err instanceof SDK.APIError && err.status === 413))
    return new CoachError('The coach couldn’t take this request. A file may be too large or unreadable.', 'server');
  if (err instanceof SDK.APIConnectionError) return new CoachError(LOST, 'network');
  if (err instanceof SDK.APIError) {
    if ((err.error as { error?: unknown } | undefined)?.error === 'usage_exceeded') return new CoachError(SERVER_DOWN, 'server');
    // The coach server's own refusals carry a message written for the person using the app.
    const own = (err.error as { error?: { type?: string; message?: string } } | undefined)?.error;
    if (own?.type === 'coach_error' && own.message) return new CoachError(own.message, 'server');
    if (err.status === 529 || err.status === 503) return new CoachError('The coach is overloaded right now.', 'busy');
    return new CoachError(`The coach server answered ${err.status ?? 'with an error'}.`, 'server');
  }
  return new CoachError(err instanceof Error ? err.message : 'Something went wrong.', 'server');
}

/**
 * One Claude request, by whichever route the mode allows: a job on the coach server, or a
 * stream (your own key, or a coach server without jobs). Returns the finished answer.
 */
export async function callClaude(mode: Exclude<CoachMode, { kind: 'engine' }>, params: BetaMessageStreamParams, signal: AbortSignal | undefined, onChars: (n: number) => void): Promise<JobMessage> {
  if (mode.kind === 'host') return callHost(params, signal, onChars);
  if (mode.kind === 'server') {
    const url = jobUrl(mode.url);
    if (url) {
      try {
        return await runCoachJob(url, params, { signal, onChars });
      } catch (err) {
        if (!(err instanceof JobsUnavailable)) throw err;
      }
    }
  }
  const client = await makeClient(mode);
  const stream = client.beta.messages.stream(params, { signal });
  let chars = 0;
  stream.on('text', (delta) => {
    chars += delta.length;
    onChars(chars);
  });
  const msg = await stream.finalMessage();
  return { content: msg.content.flatMap((b) => (b.type === 'text' ? [{ type: 'text' as const, text: b.text }] : [])), stop_reason: msg.stop_reason };
}

async function ask<T>(mode: Exclude<CoachMode, { kind: 'engine' }>, call: CoachCall, signal: AbortSignal | undefined, onChars: (n: number) => void): Promise<T> {
  const msg = await callClaude(mode, coachParams(call), signal, onChars);
  const notes = call.kind === 'form' || call.kind === 'technique';
  const what = notes ? 'these notes' : 'this program';
  if (msg.stop_reason === 'refusal') throw new CoachError(`The coach declined to write ${what}.`, 'refused');
  if (msg.stop_reason === 'max_tokens') throw new CoachError(notes ? 'The notes came out too long.' : 'The program came out too long.', 'too_long');
  const text = msg.content.map((b) => b.text).join('');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new CoachError(notes ? 'The coach returned unreadable notes.' : 'The coach returned an unreadable program.', 'bad_output');
  }
}

export interface GenerateOptions {
  signal?: AbortSignal;
  onProgress?: (p: CoachProgress) => void;
  /** Photos and documents for the coach to assess (Claude only). */
  files?: CoachFile[];
}

/** Writes a program with Claude. Throws CoachError; an abort rethrows the AbortError. */
export async function generateWithClaude(a: CoachAnswers, mode: Exclude<CoachMode, { kind: 'engine' }>, opts: GenerateOptions = {}): Promise<GeneratedPlan> {
  const report = opts.onProgress ?? (() => {});
  try {
    report({ stage: 'blueprint', done: 0, total: 0, chars: 0 });
    const raw = await ask<Blueprint>(mode, { kind: 'blueprint', answers: a, files: opts.files }, opts.signal, (chars) => report({ stage: 'blueprint', done: 0, total: 0, chars }));
    const blueprint = sanitiseBlueprint(raw, a.days, a.weeks);

    const total = blueprint.phases.length;
    const written = new Array<number>(total).fill(0);
    let done = 0;
    const tick = () => report({ stage: 'phases', done, total, chars: written.reduce((s, n) => s + n, 0) });
    tick();
    const phases = await Promise.all(
      blueprint.phases.map(async (ph, index) => {
        const call: CoachCall = { kind: 'phase', answers: a, blueprint, index, files: a.from === 'upload' ? opts.files : undefined };
        const onChars = (n: number) => {
          written[index] = n;
          tick();
        };
        let plan: PhasePlan;
        try {
          plan = await ask<PhasePlan>(mode, call, opts.signal, onChars);
        } catch (err) {
          // One retry for a phase that came back cut off or unreadable.
          if (!(err instanceof CoachError) || (err.code !== 'too_long' && err.code !== 'bad_output')) throw err;
          plan = await ask<PhasePlan>(mode, call, opts.signal, onChars);
        }
        done += 1;
        tick();
        return sanitisePhase(plan, blueprint.split, ph.weeks);
      }),
    );
    report({ stage: 'building', done: total, total, chars: written.reduce((s, n) => s + n, 0) });
    return { blueprint, phases, source: 'ai' };
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    throw await explain(err);
  }
}

/**
 * The entry point for the app: Claude when a server or key is set up, the on-device coach
 * otherwise or when Claude fails. Only an abort is thrown.
 */
export async function generatePlan(a: CoachAnswers, mode: CoachMode, opts: GenerateOptions = {}): Promise<CoachResult> {
  if (a.from === 'upload') {
    // The on-device coach can't read a file, so an upload never falls back to a made-up program.
    if (mode.kind === 'engine') throw new CoachError('Reading an uploaded program needs the AI coach. Turn off on-device mode or add a coach server in Programs → settings.', 'server');
    try {
      return { plan: await generateWithClaude(a, mode, opts) };
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      throw err instanceof CoachError ? err : await explain(err);
    }
  }
  if (mode.kind !== 'engine') {
    try {
      return { plan: await generateWithClaude(a, mode, opts) };
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      const reason = err instanceof CoachError ? err.message : 'Something went wrong.';
      opts.onProgress?.({ stage: 'building', done: 0, total: 0, chars: 0 });
      return { plan: generateLocally(a), fallbackReason: reason };
    }
  }
  opts.onProgress?.({ stage: 'building', done: 0, total: 0, chars: 0 });
  return { plan: generateLocally(a) };
}

/** Coaching notes on a form check, written by Claude from the measurements and stills. */
export interface FormNotes {
  headline: string;
  assessment: string;
  keep: string;
  priorities: { title: string; evidence: string; cue: string; drill: string }[];
  proTips: { title: string; body: string }[];
  fromStills: { still: string; note: string }[];
  load: string;
  caveats: string;
}

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export function sanitiseFormNotes(raw: unknown): FormNotes {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[];
  return {
    headline: clip(r.headline, 300),
    assessment: clip(r.assessment, 900),
    keep: clip(r.keep, 600),
    priorities: list(r.priorities)
      .slice(0, 3)
      .map((p) => ({ title: clip(p.title, 120), evidence: clip(p.evidence, 600), cue: clip(p.cue, 200), drill: clip(p.drill, 400) }))
      .filter((p) => p.title),
    proTips: list(r.proTips)
      .slice(0, 4)
      .map((p) => ({ title: clip(p.title, 120), body: clip(p.body, 500) }))
      .filter((p) => p.title && p.body),
    fromStills: list(r.fromStills)
      .slice(0, STILL_LIMITS.count)
      .map((p) => ({ still: clip(p.still, 80), note: clip(p.note, 500) }))
      .filter((p) => p.note),
    load: clip(r.load, 600),
    caveats: clip(r.caveats, 600),
  };
}

/** Asks Claude for coaching notes on a measured set. Throws CoachError (or the AbortError). */
export async function formNotes(analysis: FormAnalysis, context: FormContext, stills: FormStill[], mode: Exclude<CoachMode, { kind: 'engine' }>, signal?: AbortSignal): Promise<FormNotes> {
  try {
    const raw = await ask<unknown>(mode, { kind: 'form', analysis, context, stills: stills.slice(0, STILL_LIMITS.count) }, signal, () => {});
    const notes = sanitiseFormNotes(raw);
    if (!notes.headline) throw new CoachError('The coach returned empty notes.', 'bad_output');
    return notes;
  } catch (err) {
    if (signal?.aborted) throw err;
    throw await explain(err);
  }
}

/** Technique notes come back with "nextTime"; the app shows them like form notes. */
export function sanitiseTechniqueNotes(raw: unknown): FormNotes {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return sanitiseFormNotes({ ...r, load: r.nextTime });
}

/** Asks Claude for coaching notes on a technique clip from any sport. Throws CoachError (or the AbortError). */
export async function techniqueNotes(movement: MovementAnalysis, context: FormContext, stills: FormStill[], mode: Exclude<CoachMode, { kind: 'engine' }>, signal?: AbortSignal): Promise<FormNotes> {
  try {
    const raw = await ask<unknown>(mode, { kind: 'technique', movement, context, stills: stills.slice(0, STILL_LIMITS.count) }, signal, () => {});
    const notes = sanitiseTechniqueNotes(raw);
    if (!notes.headline) throw new CoachError('The coach returned empty notes.', 'bad_output');
    return notes;
  } catch (err) {
    if (signal?.aborted) throw err;
    throw await explain(err);
  }
}
