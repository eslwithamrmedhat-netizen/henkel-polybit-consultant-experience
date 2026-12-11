import { describe, expect, it } from 'vitest';
import { handleProgramLink } from './link';

const post = (origin?: string, method = 'POST') =>
  new Request('https://lockin-train.netlify.app/api/program-link', {
    method,
    headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: method === 'POST' ? JSON.stringify({}) : undefined,
  });

describe('program link CORS', () => {
  it('serves its own site', async () => {
    const res = await handleProgramLink(post('https://lockin-train.netlify.app'));
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('refuses a site that is not listed', async () => {
    const res = await handleProgramLink(post('https://evil.example'), fetch, ['https://lockin.example']);
    expect(res.status).toBe(403);
  });

  it('answers a listed site, preflight included', async () => {
    const pre = await handleProgramLink(post('https://lockin.example', 'OPTIONS'), fetch, ['https://lockin.example']);
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('https://lockin.example');
    const res = await handleProgramLink(post('https://lockin.example'), fetch, ['https://lockin.example']);
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://lockin.example');
  });
});
