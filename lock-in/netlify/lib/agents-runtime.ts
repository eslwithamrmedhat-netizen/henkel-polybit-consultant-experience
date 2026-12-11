/** Netlify Blobs wiring for the agents function (kept outside netlify/functions so it isn't deployed as a function). */
import { getStore } from '@netlify/blobs';
import type { AgentEnv, AgentRecord, AgentStore } from '../../src/agents/server';

const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export function agentEnv(): AgentEnv {
  return { allowedOrigins: list(process.env.AGENTS_ALLOWED_ORIGINS ?? process.env.COACH_ALLOWED_ORIGINS) };
}

export function agentStore(): AgentStore {
  let s: ReturnType<typeof getStore> | undefined;
  const store = () => (s ??= getStore({ name: 'lockin-agents', consistency: 'strong' }));
  return {
    get: async (key) => ((await store().get(key, { type: 'json' })) as AgentRecord | null) ?? null,
    set: async (key, rec) => {
      await store().setJSON(key, rec);
    },
    delete: (key) => store().delete(key),
  };
}
