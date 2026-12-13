import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_QUICK, FEATURES, MAX_QUICK, quickTools, searchFeatures } from './features';

describe('feature registry', () => {
  it('has unique ids and every route exists in the router', () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    for (const f of FEATURES) {
      const path = f.to.replace(/^\//, '');
      expect(app.includes(`path="${f.to}"`) || app.includes(`path="${path}"`), f.to).toBe(true);
    }
  });

  it('pins a default set and drops unknown or extra ids', () => {
    expect(quickTools(undefined).map((f) => f.id)).toEqual(DEFAULT_QUICK);
    expect(quickTools(['nope', 'timer']).map((f) => f.id)).toEqual(['timer']);
    expect(quickTools(FEATURES.filter((f) => !f.show).map((f) => f.id)).length).toBe(MAX_QUICK);
    expect(quickTools([])).toEqual([]);
  });

  it('finds tools by title and by everyday words', () => {
    expect(searchFeatures('food').map((f) => f.id)).toContain('fuel');
    expect(searchFeatures('whoop').map((f) => f.id)).toContain('devices');
    expect(searchFeatures('START DATE').map((f) => f.id)).toContain('settings');
    expect(searchFeatures('   ')).toEqual([]);
    expect(searchFeatures('zzzz')).toEqual([]);
  });
});
