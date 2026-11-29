import { describe, expect, it } from 'vitest';
import { parseHold } from './Timers';

describe('hold parsing', () => {
  it('reads the program’s timed doses', () => {
    expect(parseHold('20s/side')).toEqual({ sec: 20, sides: 2 });
    expect(parseHold('30s')).toEqual({ sec: 30, sides: 1 });
    expect(parseHold('60s/side')).toEqual({ sec: 60, sides: 2 });
    expect(parseHold('5 min')).toEqual({ sec: 300, sides: 1 });
    expect(parseHold('×10')).toBeUndefined();
    expect(parseHold('8/arm')).toBeUndefined();
  });
});

describe('rep targets', async () => {
  const { repTarget } = await import('./Counter');
  it('reads the prescription', () => {
    expect(repTarget('5')).toEqual([5, 5]);
    expect(repTarget('10–12')).toEqual([10, 12]);
    expect(repTarget('8/arm')).toEqual([8, 8]);
    expect(repTarget('(12 + 12)')).toEqual([24, 24]);
    expect(repTarget('AMRAP-2')).toBeUndefined();
    expect(repTarget('20s/side')).toBeUndefined();
  });
});
