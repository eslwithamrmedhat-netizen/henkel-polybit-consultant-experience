/**
 * One place that builds every Claude request the coach makes. The app (own-key mode) sends
 * these through the SDK, and the server edge function checks incoming requests against them,
 * so the server can only ever be used to write training programs.
 */
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { blueprintRequest, COACH_MODEL, phaseRequest, SYSTEM_PROMPT } from './prompt';
import { BLUEPRINT_SCHEMA, PHASE_SCHEMA } from './schema';
import type { Blueprint, CoachAnswers } from './types';

/** Server-side fallbacks: if a request is refused, the API retries it on a fallback model. */
export const COACH_BETAS = ['server-side-fallback-2026-07-01'];

export const MAX_TOKENS = { blueprint: 8000, phase: 32000 } as const;
export const EFFORT = { blueprint: 'high', phase: 'medium' } as const;

export type CoachCall =
  | { kind: 'blueprint'; answers: CoachAnswers }
  | { kind: 'phase'; answers: CoachAnswers; blueprint: Blueprint; index: number };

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
        content: blueprint ? blueprintRequest(call.answers) : phaseRequest(call.answers, call.blueprint, call.index),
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
  if (m.role !== 'user' || typeof m.content !== 'string' || m.content.length > MAX_MESSAGE_CHARS) return null;
  return {
    model: COACH_MODEL,
    max_tokens: MAX_TOKENS[kind],
    system: SYSTEM_PROMPT,
    thinking: { type: 'adaptive' },
    messages: [{ role: 'user', content: m.content }],
    output_config: {
      effort: EFFORT[kind],
      format: { type: 'json_schema', schema: kind === 'blueprint' ? BLUEPRINT_SCHEMA : PHASE_SCHEMA },
    },
    betas: COACH_BETAS,
    fallbacks: 'default',
  };
}
