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
