import { describe, expect, it } from 'vitest';
import { safeLink } from './MovementDemo';
import { snapshot, useStore } from '@/store/store';
import { demoKey } from '@/demo/match';

describe('movement video links', () => {
  it('keeps https links only', () => {
    expect(safeLink(' https://youtu.be/abc ')).toBe('https://youtu.be/abc');
    expect(safeLink('http://example.com/v')).toBeNull();
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('not a link')).toBeNull();
  });

  it('saves a link per movement and includes it in backups', () => {
    const key = demoKey('Back Squat (barbell)');
    useStore.getState().setDemoLink(key, 'https://example.com/squat');
    expect(snapshot().demoLinks?.[key]).toBe('https://example.com/squat');
    expect(demoKey('back squat')).toBe(key);
    useStore.getState().setDemoLink(key, null);
    expect(snapshot().demoLinks?.[key]).toBeUndefined();
  });
});
