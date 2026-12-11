import { describe, expect, it } from 'vitest';
import { toPrompt } from './host';

const tiny = btoa('not really a jpeg');

describe('claude.ai coach prompt', () => {
  it('puts instructions, text, photos and the JSON format into one prompt', async () => {
    const { prompt, images } = await toPrompt(
      {
        model: 'm',
        max_tokens: 100,
        system: [{ type: 'text', text: 'Be a coach.' }],
        output_config: { format: { type: 'json_schema', schema: { type: 'object', properties: { a: { type: 'string' } } } } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Write my plan.' },
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: tiny } },
              { type: 'document', title: 'notes.txt', source: { type: 'text', media_type: 'text/plain', data: 'Squat 3x5' } },
            ],
          },
        ],
      } as never,
      5,
    );
    expect(prompt).toMatch(/# Your instructions\n\nBe a coach\./);
    expect(prompt).toContain('Write my plan.');
    expect(prompt).toContain('[Photo 1 is attached.]');
    expect(prompt).toContain('<document title="notes.txt">\nSquat 3x5\n</document>');
    expect(prompt).toContain('"properties":{"a":{"type":"string"}}');
    expect(images).toHaveLength(1);
    expect(images[0].type).toBe('image/jpeg');
    expect(images[0].size).toBe('not really a jpeg'.length);
  });

  it('leaves photos out past the limit and says so', async () => {
    const img = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: tiny } };
    const { prompt, images } = await toPrompt({ model: 'm', max_tokens: 10, messages: [{ role: 'user', content: [img, img, img] }] } as never, 2);
    expect(images).toHaveLength(2);
    expect(prompt).toContain('[A photo was left out: too many pictures for one request.]');
    expect(prompt).not.toContain('# Answer format');
  });
});
