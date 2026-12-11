/**
 * LOCK IN for AI agents: /api/agents/sync (the app uploads what it shares) and /api/agents/mcp
 * (a read-only MCP server). Data lives in Netlify Blobs under a hash of each person's token.
 * Environment: AGENTS_ALLOWED_ORIGINS or COACH_ALLOWED_ORIGINS (optional, for apps hosted elsewhere).
 * Request URLs carry secret links: never log them.
 */
import { handleAgents } from '../../src/agents/server';
import { agentEnv, agentStore } from '../lib/agents-runtime';

export default async (req: Request) => handleAgents(req, agentStore(), agentEnv());

export const config = {
  path: ['/api/agents/sync', '/api/agents/mcp', '/api/agents/mcp/*'],
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
