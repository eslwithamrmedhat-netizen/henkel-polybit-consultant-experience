/** Netlify wiring for coach jobs (kept outside netlify/functions so it isn't deployed as a function). */
import Anthropic from '@anthropic-ai/sdk';
import { getStore } from '@netlify/blobs';
import { toJobMessage, type JobEnv, type JobStore, type Runner } from '../../src/coach/jobs';

const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export function jobEnv(): JobEnv {
  return { apiKey: process.env.ANTHROPIC_API_KEY, allowedOrigins: list(process.env.COACH_ALLOWED_ORIGINS) };
}

export function jobStore(): JobStore {
  let s: ReturnType<typeof getStore> | undefined;
  const store = () => (s ??= getStore({ name: 'lockin-coach-jobs', consistency: 'strong' }));
  return {
    get: (key) => store().get(key, { type: 'json' }),
    set: async (key, value) => {
      await store().setJSON(key, value);
    },
    delete: (key) => store().delete(key),
  };
}

/** Streams from Claude inside the background function, where nothing cuts the connection. */
export const claudeRunner: Runner = async (params, onChars) => {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 13 * 60 * 1000 });
  const stream = client.beta.messages.stream(params);
  let chars = 0;
  stream.on('text', (delta) => {
    chars += delta.length;
    onChars(chars);
  });
  return toJobMessage(await stream.finalMessage());
};
