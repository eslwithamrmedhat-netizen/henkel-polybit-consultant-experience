import { describe, expect, it } from 'vitest';
import { frameFor } from './frame';

describe('framing for Instagram', () => {
  it('full frame keeps the whole picture at its own shape, short side 1080', () => {
    expect(frameFor(3024, 4032, 'full')).toMatchObject({ crop: { x: 0, y: 0, w: 1, h: 1 }, outW: 1080, outH: 1440 });
    expect(frameFor(4032, 3024, 'full')).toMatchObject({ outW: 1440, outH: 1080 });
    expect(frameFor(2160, 3840, 'full')).toMatchObject({ outW: 1080, outH: 1920 });
  });
  it('caps the long side at 1920 for very tall pictures', () => {
    const f = frameFor(1000, 3000, 'full');
    expect(f.outH).toBe(1920);
    expect(f.outW).toBe(640);
  });
  it('never upscales a small source', () => {
    expect(frameFor(720, 1280, 'full')).toMatchObject({ outW: 720, outH: 1280 });
  });
  it('crops 4:5 from a 3:4 photo, centred by default and slidable', () => {
    const f = frameFor(3000, 4000, '4:5');
    expect(f.outW).toBe(1080);
    expect(f.outH).toBe(1350);
    expect(f.crop.w).toBe(1);
    expect(f.crop.h).toBeCloseTo(0.9375, 4);
    expect(f.crop.y).toBeCloseTo((1 - f.crop.h) / 2, 6);
    expect(frameFor(3000, 4000, '4:5', -1).crop.y).toBe(0);
    expect(frameFor(3000, 4000, '4:5', 1).crop.y).toBeCloseTo(1 - f.crop.h, 6);
  });
  it('crops a landscape clip to a 9:16 story with even sizes for video', () => {
    const f = frameFor(1920, 1080, '9:16', 0, true);
    expect(f.crop.h).toBe(1);
    expect(f.crop.w).toBeCloseTo(0.3164, 3);
    expect(f.outW % 2).toBe(0);
    expect(f.outH % 2).toBe(0);
    expect(f.outH).toBe(1080);
  });
  it('square from portrait', () => {
    expect(frameFor(3000, 4000, '1:1')).toMatchObject({ outW: 1080, outH: 1080 });
  });
});
