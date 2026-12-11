/** The Studio grade: identity when neutral, true blacks, neutral greys, and a .cube that reads back. */
import { describe, expect, it } from 'vitest';
import { applyLut, autoGrade, buildLut, cubeFile, gradeColor, isNeutral, lookGrade, LOOKS, NEUTRAL, parseCube, type Grade } from './grade';

const g = (p: Partial<Grade>): Grade => ({ ...NEUTRAL, ...p });
const close = (a: number[], b: number[], tol: number) => a.every((x, i) => Math.abs(x - b[i]) <= tol);

describe('grade', () => {
  it('neutral changes nothing', () => {
    for (const c of [
      [0, 0, 0],
      [1, 1, 1],
      [0.2, 0.5, 0.8],
      [0.9, 0.1, 0.3],
    ])
      expect(close(gradeColor(c[0], c[1], c[2], NEUTRAL), c, 1e-6), String(c)).toBe(true);
    expect(isNeutral(NEUTRAL)).toBe(true);
    expect(isNeutral(g({ sharpen: 40 }))).toBe(true);
  });

  it('no built-in look lifts blacks or dims pure white much', () => {
    for (const l of LOOKS) {
      const p = lookGrade(l);
      const [r, gg, b] = gradeColor(0, 0, 0, p);
      expect(Math.max(r, gg, b), `${l.name} black`).toBeLessThan(0.01);
      const w = gradeColor(1, 1, 1, p);
      expect(Math.min(...w), `${l.name} white`).toBeGreaterThan(0.9);
    }
  });

  it('greys stay grey under tone and colour moves (not white balance)', () => {
    const p = g({ exposure: 0.4, contrast: 40, highlights: -50, shadows: 40, whites: 20, blacks: -30, vibrance: 60, saturation: 30, sky: 80, skin: 80 });
    for (const v of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const [r, gg, b] = gradeColor(v, v, v, p);
      expect(Math.max(r, gg, b) - Math.min(r, gg, b), `grey ${v}`).toBeLessThan(1e-6);
    }
  });

  it('each control moves the picture the way its name says', () => {
    const mid = [0.45, 0.45, 0.45] as const;
    expect(gradeColor(...mid, g({ exposure: 1 }))[0]).toBeGreaterThan(0.55);
    const warm = gradeColor(...mid, g({ temp: 50 }));
    expect(warm[0]).toBeGreaterThan(warm[2]);
    const dark = gradeColor(0.2, 0.2, 0.2, g({ contrast: 60 }))[0];
    const light = gradeColor(0.8, 0.8, 0.8, g({ contrast: 60 }))[0];
    expect(dark).toBeLessThan(0.2);
    expect(light).toBeGreaterThan(0.8);
    expect(gradeColor(0.2, 0.2, 0.2, g({ shadows: 60 }))[0]).toBeGreaterThan(0.2);
    expect(gradeColor(0.85, 0.85, 0.85, g({ highlights: -60 }))[0]).toBeLessThan(0.85);
    // mono removes colour
    const m = gradeColor(0.8, 0.3, 0.2, lookGrade(LOOKS.find((l) => l.id === 'mono')!));
    expect(Math.max(...m) - Math.min(...m)).toBeLessThan(0.01);
  });

  it('deep blue deepens a sky and leaves skin alone; warm skin warms skin and leaves the sky', () => {
    const sky = [0.45, 0.65, 0.9] as const;
    const skinC = [0.8, 0.6, 0.5] as const;
    const satOf = (c: number[]) => Math.max(...c) - Math.min(...c);
    expect(satOf(gradeColor(...sky, g({ sky: 100 })))).toBeGreaterThan(satOf([...sky]) + 0.05);
    expect(close(gradeColor(...skinC, g({ sky: 100 })), [...skinC], 0.01)).toBe(true);
    const warmSkin = gradeColor(...skinC, g({ skin: 100 }));
    expect(warmSkin[0] - warmSkin[2]).toBeGreaterThan(skinC[0] - skinC[2] + 0.03);
    // never pushed to flat orange: blue channel keeps most of its value
    expect(warmSkin[2]).toBeGreaterThan(0.4);
    expect(close(gradeColor(...sky, g({ skin: 100 })), [...sky], 0.01)).toBe(true);
  });

  it('a look at half strength is half the move', () => {
    const l = LOOKS.find((x) => x.id === 'warm')!;
    expect(lookGrade(l, 0.5).temp).toBe((l.grade.temp ?? 0) / 2);
  });
});

describe('lookup table and .cube', () => {
  it('the LUT reproduces the grade between grid points', () => {
    const p = lookGrade(LOOKS.find((l) => l.id === 'deep-blue')!);
    const lut = buildLut(p, 33);
    for (const c of [
      [0.13, 0.57, 0.91],
      [0.5, 0.5, 0.5],
      [0.83, 0.61, 0.47],
      [0.02, 0.03, 0.05],
    ]) {
      expect(close(applyLut(lut, 33, c[0], c[1], c[2]), gradeColor(c[0], c[1], c[2], p), 0.02), String(c)).toBe(true);
    }
  });

  it('a neutral LUT is the identity', () => {
    const lut = buildLut(NEUTRAL, 17);
    expect(close(applyLut(lut, 17, 0.3, 0.6, 0.9), [0.3, 0.6, 0.9], 0.004)).toBe(true);
  });

  it('writes a .cube that reads back with red changing fastest', () => {
    const text = cubeFile(lookGrade(LOOKS[2]), 'LOCK IN Warm', 9);
    expect(text).toMatch(/^TITLE "LOCK IN Warm"\nLUT_3D_SIZE 9\n/);
    const { size, data } = parseCube(text);
    expect(size).toBe(9);
    expect(data).toHaveLength(9 ** 3);
    expect(data[0]).toEqual([0, 0, 0]);
    // second entry is red = 1/8 (red fastest)
    expect(data[1][0]).toBeGreaterThan(data[1][2]);
    expect(Math.min(...data[data.length - 1])).toBeGreaterThan(0.9);
  });
});

describe('auto', () => {
  const img = (f: (i: number) => [number, number, number], n = 4000) => {
    const px = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const [r, g, b] = f(i / n);
      px.set([r * 255, g * 255, b * 255, 255], i * 4);
    }
    return px;
  };
  it('brightens a dark photo', () => {
    expect(autoGrade(img((t) => [t * 0.35, t * 0.35, t * 0.35])).exposure).toBeGreaterThan(0.3);
  });
  it('clears haze: lifted blacks and dull whites', () => {
    const a = autoGrade(img((t) => [0.25 + t * 0.5, 0.25 + t * 0.5, 0.25 + t * 0.5]));
    expect(a.blacks).toBeLessThan(0);
    expect(a.whites).toBeGreaterThan(0);
    expect(a.contrast).toBeGreaterThan(0);
  });
  it('takes out a blue cast with warmth, and leaves a neutral, well-exposed photo nearly alone', () => {
    expect(autoGrade(img((t) => [0.3 + t * 0.4, 0.35 + t * 0.4, 0.5 + t * 0.4])).temp).toBeGreaterThan(5);
    const a = autoGrade(img((t) => [t, t, t]));
    expect(a.temp ?? 0).toBe(0);
    expect(Math.abs(a.exposure ?? 0)).toBeLessThan(0.2);
    expect(a.blacks ?? 0).toBe(0);
  });
});
