import { describe, expect, it } from 'vitest';
import { startOptions } from '@/coach/library';
import { initialState } from '@/store/store';
import { dayIndexOf, weekDates, weekOf } from './schedule';

describe('starting on a day that is not Monday', () => {
  it('offers today first, then the next Mondays', () => {
    expect(startOptions('2026-12-13', 4)).toEqual(['2026-12-13', '2026-12-14', '2026-12-21', '2026-12-28']);
    expect(startOptions('2026-12-14', 4)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']);
  });

  it('makes the start date week 1, day 1', () => {
    const state = { ...initialState, settings: { ...initialState.settings, startDate: '2026-12-13' } };
    expect(weekOf(state, '2026-12-13')).toBe(1);
    expect(dayIndexOf(state, '2026-12-13')).toBe(1);
    expect(dayIndexOf(state, '2026-12-19')).toBe(7);
    expect(weekOf(state, '2026-12-20')).toBe(2);
    expect(weekDates(state, 1)[0]).toBe('2026-12-13');
  });
});
