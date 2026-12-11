import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleCoach } from './coachServer';
import { coachParams, cutBlobs, FILE_LIMITS, pasteBlobs, vetCoachBody } from './request';
import type { CoachAnswers, CoachFile } from './types';
import type { GradeInput } from './gradePrompt';

const answers: CoachAnswers = {
  style: 'strength',
  goal: 'Follow my program',
  level: 'intermediate',
  days: 4,
  minutes: 60,
  preferredDays: [],
  equipment: 'full_gym',
  weeks: 8,
  limits: [],
  limitNote: '',
  otherSports: '',
  prompt: 'Quote " and backslash \\ in my notes.',
  from: 'upload',
};

/** Base64 that is long enough to be cut out. */
const b64 = (n: number, seed = 'QUJD') => seed.repeat(Math.ceil(n / seed.length)).slice(0, n);
const pdf = b64(40_000);
const jpeg = b64(9_000, '/9j/');
const files: CoachFile[] = [
  { id: 'a', name: 'block.pdf', kind: 'pdf', mediaType: 'application/pdf', data: pdf, note: '', bytes: 30_000 },
  { id: 'b', name: 'page.jpg', kind: 'image', mediaType: 'image/jpeg', data: jpeg, note: '', bytes: 6_000 },
  { id: 'c', name: 'notes.txt', kind: 'text', mediaType: 'text/plain', data: 'Mon: squat 5x5\n'.repeat(400), note: '', bytes: 6_000 },
];
const grade: GradeInput = {
  media: 'photo',
  width: 3000,
  height: 4000,
  stats: { p1: 0.05, p50: 0.4, p99: 0.95, mid: [0.5, 0.45, 0.4], saturation: 0.3, skyShare: 0.3, skinShare: 0.1 },
  auto: { exposure: 0.2 },
  wish: 'warm',
  style: '',
};

/** The body the app's SDK sends. */
const raw = (p: ReturnType<typeof coachParams>) => {
  const { betas: _b, ...rest } = p as unknown as Record<string, unknown>;
  return JSON.stringify({ ...rest, stream: true });
};
const strip = (p: unknown) => {
  const { betas: _b, ...rest } = p as Record<string, unknown>;
  return { ...rest, stream: true };
};

describe('cutting file texts out before parsing', () => {
  const cases = [
    ['an uploaded program', coachParams({ kind: 'blueprint', answers, files })],
    ['an AI grade', coachParams({ kind: 'grade', image: jpeg, input: grade })],
  ] as const;

  for (const [name, params] of cases) {
    it(`passes ${name} through exactly as the full check would`, () => {
      const body = raw(params);
      const { skeleton, blobs } = cutBlobs(body);
      expect(blobs.length).toBeGreaterThan(0);
      expect(skeleton.length).toBeLessThan(body.length / 2);
      const viaCut = vetCoachBody(JSON.parse(skeleton), blobs);
      const full = vetCoachBody(JSON.parse(body));
      expect(viaCut).not.toBeNull();
      // What goes to Anthropic is the same, byte for byte.
      expect(pasteBlobs(JSON.stringify(strip(viaCut)), blobs)).toBe(JSON.stringify(strip(full)));
    });
  }

  it('leaves short texts and texts with quotes or backslashes to the normal parser', () => {
    const body = raw(coachParams({ kind: 'blueprint', answers, files }));
    const { blobs } = cutBlobs(body);
    // The PDF and the image are cut; the text file has escaped newlines, so it isn't.
    expect(blobs).toEqual([pdf, jpeg]);
  });

  it('still enforces the size limits on cut-out texts', () => {
    const big = b64(FILE_LIMITS.pdfChars + 4);
    const body = raw(coachParams({ kind: 'blueprint', answers, files: [{ ...files[0], data: big }] }));
    const { skeleton, blobs } = cutBlobs(body);
    expect(vetCoachBody(JSON.parse(skeleton), blobs)).toBeNull();
  });

  it('refuses a reference that points nowhere, and one sent without anything cut', () => {
    const body = raw(coachParams({ kind: 'blueprint', answers, files: [files[0]] }));
    const { skeleton } = cutBlobs(body);
    expect(vetCoachBody(JSON.parse(skeleton), [])).toBeNull();
    // A client sending a reference itself: without cut-out texts it is just bad base64.
    expect(vetCoachBody(JSON.parse(skeleton))).toBeNull();
  });

  it('only pastes into data fields', () => {
    expect(pasteBlobs('{"text":"\\u00010","data":"\\u00010"}', ['XYZ'])).toBe('{"text":"\\u00010","data":"XYZ"}');
  });
});

describe('coach server', () => {
  afterEach(() => vi.unstubAllGlobals());

  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request('https://lockin.example/api/coach/v1/messages', { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } });

  it('sends Anthropic the full request and streams the answer back', async () => {
    let sent = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        sent = String(init?.body);
        return new Response('event: message_stop\ndata: {}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }),
    );
    const params = coachParams({ kind: 'blueprint', answers, files });
    const res = await handleCoach(post(raw(params)), { apiKey: 'test-key', allowedOrigins: [] });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('message_stop');
    const full = vetCoachBody(JSON.parse(raw(params)));
    expect(JSON.parse(sent)).toEqual(strip(full));
    expect(sent).toContain(pdf);
  });

  it('says so when a visitor sends too many requests', async () => {
    const res = await handleCoach(post('{}'), { apiKey: 'k', allowedOrigins: [], allow: async () => false });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
  });

  it('refuses requests that are not the coach’s own', async () => {
    const res = await handleCoach(post(JSON.stringify({ model: 'x', messages: [] })), { apiKey: 'k', allowedOrigins: [] });
    expect(res.status).toBe(400);
  });

  it('turns away apps on sites that are not listed', async () => {
    const res = await handleCoach(post('{}', { origin: 'https://evil.example' }), { apiKey: 'k', allowedOrigins: ['https://lockin.example'] });
    expect(res.status).toBe(403);
  });
});
