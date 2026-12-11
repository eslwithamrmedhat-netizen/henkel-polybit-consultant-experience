import { describe, expect, it } from 'vitest';
import worker, { parseReply, toCsv, type SurveyEnv } from './worker';

const body = (fields: [string, string][]) => new URLSearchParams(fields).toString();

function fakeEnv(secret?: string): SurveyEnv & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    SURVEY_EXPORT_KEY: secret,
    ASSETS: { fetch: async () => new Response('page') },
    KV: {
      get: async (k) => (data.has(k) ? JSON.parse(data.get(k)!) : null),
      put: async (k, v) => void data.set(k, v),
      list: async ({ prefix }) => ({ keys: [...data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
    },
  };
}

describe('survey answers', () => {
  it('reads a reply the way Netlify Forms did, joining tick-all answers', () => {
    const r = parseReply(
      body([
        ['form-name', 'workout'],
        ['ref', 'ig'],
        ['sports', 'Padel'],
        ['sports', 'Gym'],
        ['bot-field', ''],
      ]),
    );
    expect(r).toEqual({ form: 'workout', answer: { ref: 'ig', sports: 'Padel | Gym' } });
  });

  it('ignores bots and anything that is not one of the two forms', () => {
    expect(
      parseReply(
        body([
          ['form-name', 'workout'],
          ['bot-field', 'spam'],
        ]),
      ),
    ).toBe('bot');
    expect(parseReply(body([['form-name', 'other']]))).toBeNull();
    expect(parseReply('x'.repeat(30_000))).toBeNull();
  });

  it('writes a CSV that spreadsheets open safely', () => {
    const csv = toCsv([
      { received: 't1', answer: { a: 'x, y', b: '=1+1' } },
      { received: 't2', answer: { c: 'line\nbreak' } },
    ]);
    expect(csv).toBe('received,a,b,c\nt1,"x, y",\'=1+1,\nt2,,,"line\nbreak"');
  });

  it('stores replies and only lets the key holder download them', async () => {
    const env = fakeEnv('s3cret-key');
    const post = (b: string) => worker.fetch(new Request('https://s.example/', { method: 'POST', body: b, headers: { 'content-type': 'application/x-www-form-urlencoded' } }), env);
    expect(
      (
        await post(
          body([
            ['form-name', 'coach'],
            ['years', '5'],
            ['bot-field', ''],
          ]),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await post(
          body([
            ['form-name', 'coach'],
            ['bot-field', 'spam'],
          ]),
        )
      ).status,
    ).toBe(200);
    expect(env.data.size).toBe(1);
    const get = (q: string) => worker.fetch(new Request(`https://s.example/responses.csv?${q}`), env);
    expect((await get('form=coach&key=wrong-key!')).status).toBe(404);
    const ok = await get('form=coach&key=s3cret-key');
    expect(ok.status).toBe(200);
    expect(await ok.text()).toMatch(/^received,years\n.+,5$/);
    // Without a key set, there is no download at all.
    expect((await worker.fetch(new Request('https://s.example/responses.csv?form=coach&key='), fakeEnv())).status).toBe(404);
  });
});
