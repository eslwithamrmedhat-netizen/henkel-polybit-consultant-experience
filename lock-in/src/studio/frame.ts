/**
 * Framing for Instagram. "Full frame" keeps the whole picture at its own shape (no crop, no zoom):
 * the short side becomes 1080 px, e.g. 1080×1440 for 3:4, 1440×1080 for 4:3, 1080×1920 for 9:16.
 * The crops are the feed and story shapes. Nothing is upscaled past the source.
 */
export type Aspect = 'full' | '4:5' | '1:1' | '3:4' | '9:16';

export const ASPECTS: { id: Aspect; label: string; hint: string }[] = [
  { id: 'full', label: 'Full frame', hint: 'Whole picture, its own shape' },
  { id: '4:5', label: '4:5', hint: 'Feed portrait' },
  { id: '3:4', label: '3:4', hint: 'Feed tall' },
  { id: '1:1', label: '1:1', hint: 'Square' },
  { id: '9:16', label: '9:16', hint: 'Story and reel' },
];

const RATIO: Record<Exclude<Aspect, 'full'>, number> = { '4:5': 4 / 5, '1:1': 1, '3:4': 3 / 4, '9:16': 9 / 16 };
const SHORT = 1080;
const LONG = 1920;

export interface Frame {
  /** Part of the source to show, as fractions of its width and height, y from the top. */
  crop: { x: number; y: number; w: number; h: number };
  outW: number;
  outH: number;
}

const even = (n: number) => Math.max(2, 2 * Math.round(n / 2));

/** `pos` (−1…1) slides a crop along the side that is cut. `even` rounds sizes for video encoders. */
export function frameFor(srcW: number, srcH: number, aspect: Aspect, pos = 0, evenSize = false): Frame {
  const r = aspect === 'full' ? srcW / srcH : RATIO[aspect];
  const crop = { x: 0, y: 0, w: 1, h: 1 };
  if (aspect !== 'full') {
    const t = (Math.max(-1, Math.min(1, pos)) + 1) / 2;
    if (srcW / srcH > r) {
      crop.w = (srcH * r) / srcW;
      crop.x = (1 - crop.w) * t;
    } else {
      crop.h = srcW / r / srcH;
      crop.y = (1 - crop.h) * t;
    }
  }
  const cw = crop.w * srcW;
  const ch = crop.h * srcH;
  let s = Math.min(SHORT / Math.min(cw, ch), LONG / Math.max(cw, ch));
  s = Math.min(1, s); // never upscale
  const round = evenSize ? even : Math.round;
  return { crop, outW: round(cw * s), outH: round(ch * s) };
}
