/**
 * The Studio's colour grade, as a pure function of an sRGB colour. It is baked into a 3D lookup
 * table (LUT) that the GPU applies to photos and video frames, and that can be saved as a .cube
 * file for CapCut, Premiere or DaVinci. Sharpening is spatial, so it is applied separately and is
 * not in the LUT.
 *
 * The look is natural on purpose: blacks stay black (no fade), no grain or vignette, and greys
 * stay grey unless the white balance is moved.
 */

export interface Grade {
  /** Stops, −2…2. */
  exposure: number;
  /** −100…100 for the rest. */
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  temp: number;
  tint: number;
  vibrance: number;
  saturation: number;
  /** 0…100: deeper, richer blue skies and water. */
  sky: number;
  /** 0…100: warmer, sun-kissed skin tones. */
  skin: number;
  /** 0…100: unsharp mask (not in the LUT). */
  sharpen: number;
}

export const NEUTRAL: Grade = { exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temp: 0, tint: 0, vibrance: 0, saturation: 0, sky: 0, skin: 0, sharpen: 0 };

export interface Look {
  id: string;
  name: string;
  grade: Partial<Grade>;
}

/** Built-in looks. Natural, warm and vivid; nothing faded or retro. */
export const LOOKS: Look[] = [
  { id: 'original', name: 'Original', grade: {} },
  { id: 'natural', name: 'Natural', grade: { contrast: 10, vibrance: 15, highlights: -8, sharpen: 20 } },
  { id: 'warm', name: 'Warm', grade: { temp: 16, contrast: 14, vibrance: 20, highlights: -12, shadows: 6, sharpen: 20 } },
  { id: 'deep-blue', name: 'Deep blue', grade: { temp: 6, contrast: 18, vibrance: 24, sky: 55, highlights: -22, blacks: -6, sharpen: 25 } },
  { id: 'golden', name: 'Golden hour', grade: { temp: 28, tint: 4, contrast: 12, highlights: -16, shadows: 10, vibrance: 14, skin: 20, sharpen: 15 } },
  { id: 'sun-kissed', name: 'Sun-kissed', grade: { temp: 10, contrast: 12, vibrance: 12, skin: 55, highlights: -10, sharpen: 15 } },
  { id: 'gym', name: 'Gym', grade: { temp: -4, contrast: 26, saturation: -12, highlights: -10, blacks: -10, sharpen: 35 } },
  { id: 'mono', name: 'Mono', grade: { saturation: -100, contrast: 24, blacks: -8, highlights: -10, sharpen: 25 } },
];

/** A look at a strength (0…1), on top of the neutral grade. */
export function lookGrade(look: Look, strength = 1): Grade {
  const g = { ...NEUTRAL };
  for (const k of Object.keys(look.grade) as (keyof Grade)[]) g[k] = (look.grade[k] ?? 0) * strength;
  return g;
}

export const isNeutral = (g: Grade) => (Object.keys(NEUTRAL) as (keyof Grade)[]).every((k) => k === 'sharpen' || Math.abs(g[k]) < 1e-9);

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (x: number) => x * x * (3 - 2 * x);

/** Hue in degrees (0…360) and HSV saturation of an sRGB colour. */
function hueSat(r: number, g: number, b: number): [number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 1e-6) return [0, 0];
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, max > 0 ? d / max : 0];
}
const near = (h: number, centre: number, width: number) => {
  const d = Math.min(Math.abs(h - centre), 360 - Math.abs(h - centre));
  return Math.exp(-((d / width) ** 2));
};

/** The tone curve for one channel: ends pinned at 0 and 1, so blacks are never lifted. */
function tone(x: number, g: Grade): number {
  const s = g.shadows / 100;
  const h = g.highlights / 100;
  x += s * 0.5 * x * (1 - x) ** 2 * 1.5;
  x += h * 0.5 * x * x * (1 - x) * 1.5;
  x += (g.whites / 100) * 0.12 * x ** 4;
  x += (g.blacks / 100) * 0.1 * (1 - x) ** 4 * (x > 0 ? 1 : 0);
  x = clamp01(x);
  const c = g.contrast / 100;
  // an S-curve (or its inverse below 0) with the ends fixed, so lower contrast never fades blacks
  x += c * 0.7 * (smooth(x) - x);
  return clamp01(x);
}

/** Grade one sRGB colour (each channel 0…1). */
export function gradeColor(r: number, g: number, b: number, p: Grade): [number, number, number] {
  // white balance and exposure in linear light
  let R = toLin(r);
  let G = toLin(g);
  let B = toLin(b);
  const t = p.temp / 100;
  const ti = p.tint / 100;
  const gain = 2 ** p.exposure;
  R *= (1 + 0.18 * t) * gain;
  G *= (1 - 0.1 * ti) * gain;
  B *= (1 - 0.18 * t) * gain;
  // when exposure goes up, highlights roll off instead of clipping hard (left alone otherwise)
  const roll = (v: number) => (gain <= 1 || v <= 0.8 ? v : 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2)));
  let x = toSrgb(clamp01(roll(R)));
  let y = toSrgb(clamp01(roll(G)));
  let z = toSrgb(clamp01(roll(B)));

  x = tone(x, p);
  y = tone(y, p);
  z = tone(z, p);

  // colour: saturation and vibrance around luma
  let Y = luma(x, y, z);
  const [h, s] = hueSat(x, y, z);
  let k = 1 + p.saturation / 100;
  k *= 1 + (p.vibrance / 100) * 0.8 * (1 - s) ** 2;
  // deep blue: richer and a touch darker in blues and cyans
  const sky = (p.sky / 100) * near(h, 212, 28) * Math.min(1, s * 3);
  k *= 1 + 0.45 * sky;
  x = Y + (x - Y) * k;
  y = Y + (y - Y) * k;
  z = Y + (z - Y) * k;
  if (sky > 0) {
    const dark = 1 - 0.14 * sky * (0.3 + Y);
    x *= dark;
    y *= dark;
    z *= dark;
  }
  // warm skin: a soft shift towards red-gold for skin hues only, never flat orange
  const skin = (p.skin / 100) * near(h, 24, 16) * clamp01((s - 0.05) / 0.1) * (s < 0.75 ? 1 : 0.3) * Math.min(1, Y * 2.5);
  if (skin > 0) {
    x += 0.045 * skin;
    y += 0.008 * skin;
    z -= 0.035 * skin;
    Y = luma(x, y, z);
    const kk = 1 + 0.12 * skin;
    x = Y + (x - Y) * kk;
    y = Y + (y - Y) * kk;
    z = Y + (z - Y) * kk;
  }
  return [clamp01(x), clamp01(y), clamp01(z)];
}

/** Bake a grade into an RGB 3D LUT (red index fastest), 8 bits per channel. */
export function buildLut(p: Grade, size = 33): Uint8Array {
  const out = new Uint8Array(size * size * size * 4);
  let o = 0;
  for (let bi = 0; bi < size; bi++)
    for (let gi = 0; gi < size; gi++)
      for (let ri = 0; ri < size; ri++) {
        const [r, g, b] = gradeColor(ri / (size - 1), gi / (size - 1), bi / (size - 1), p);
        out[o++] = Math.round(r * 255);
        out[o++] = Math.round(g * 255);
        out[o++] = Math.round(b * 255);
        out[o++] = 255;
      }
  return out;
}

/** Apply a LUT to one colour in JS with trilinear interpolation (the GPU does the same). */
export function applyLut(lut: Uint8Array, size: number, r: number, g: number, b: number): [number, number, number] {
  const f = (v: number) => {
    const x = clamp01(v) * (size - 1);
    const i = Math.min(size - 2, Math.floor(x));
    return [i, x - i] as const;
  };
  const [ri, rf] = f(r);
  const [gi, gf] = f(g);
  const [bi, bf] = f(b);
  const at = (R: number, G: number, B: number, c: number) => lut[((B * size + G) * size + R) * 4 + c] / 255;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = at(ri, gi, bi, c) * (1 - rf) + at(ri + 1, gi, bi, c) * rf;
    const c10 = at(ri, gi + 1, bi, c) * (1 - rf) + at(ri + 1, gi + 1, bi, c) * rf;
    const c01 = at(ri, gi, bi + 1, c) * (1 - rf) + at(ri + 1, gi, bi + 1, c) * rf;
    const c11 = at(ri, gi + 1, bi + 1, c) * (1 - rf) + at(ri + 1, gi + 1, bi + 1, c) * rf;
    out[c] = (c00 * (1 - gf) + c10 * gf) * (1 - bf) + (c01 * (1 - gf) + c11 * gf) * bf;
  }
  return out;
}

/** The grade as a .cube file (Adobe/Resolve format), for video editors. Sharpening is not included. */
export function cubeFile(p: Grade, title: string, size = 33): string {
  const lines = [`TITLE "${title.replace(/"/g, '')}"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
  for (let bi = 0; bi < size; bi++)
    for (let gi = 0; gi < size; gi++)
      for (let ri = 0; ri < size; ri++) {
        const [r, g, b] = gradeColor(ri / (size - 1), gi / (size - 1), bi / (size - 1), p);
        lines.push(`${r.toFixed(6)} ${g.toFixed(6)} ${b.toFixed(6)}`);
      }
  return lines.join('\n') + '\n';
}

/** Read a .cube file back (size and RGB values), for tests and for importing a look later. */
export function parseCube(text: string): { size: number; data: number[][] } {
  let size = 0;
  const data: number[][] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^LUT_3D_SIZE\s+(\d+)/.exec(line);
    if (m) size = Number(m[1]);
    else if (/^[-\d.]/.test(line)) data.push(line.split(/\s+/).map(Number));
  }
  return { size, data };
}

/**
 * A starting grade from the picture itself: lift a dark photo, clear a hazy one (blacks to black,
 * whites to white) and take out a colour cast. Input: sRGB pixels (RGBA bytes), ideally downsampled.
 */
export function autoGrade(px: Uint8ClampedArray | Uint8Array): Partial<Grade> {
  const hist = new Array(256).fill(0);
  let n = 0;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let mid = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255;
    const g = px[i + 1] / 255;
    const b = px[i + 2] / 255;
    const y = luma(r, g, b);
    hist[Math.min(255, Math.round(y * 255))]++;
    n++;
    if (y > 0.2 && y < 0.8) {
      sr += r;
      sg += g;
      sb += b;
      mid++;
    }
  }
  if (!n) return {};
  const pct = (q: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= q * n) return v / 255;
    }
    return 1;
  };
  const lo = pct(0.005);
  const med = pct(0.5);
  const hi = pct(0.995);
  const out: Partial<Grade> = {};
  const r1 = (x: number) => Math.round(x);
  // exposure: bring the middle towards 0.45 (gently, at most a stop either way)
  const want = 0.45;
  const ev = Math.max(-1, Math.min(1, Math.log2(toLin(want) / Math.max(1e-4, toLin(med))) * 0.6));
  if (Math.abs(ev) > 0.08) out.exposure = Math.round(ev * 100) / 100;
  // haze: dark end above black, or a short range
  if (lo > 0.03) out.blacks = r1(-Math.min(60, lo * 500));
  if (hi < 0.92) out.whites = r1(Math.min(60, (0.97 - hi) * 300));
  if (hi - lo < 0.7) out.contrast = r1(Math.min(30, (0.7 - (hi - lo)) * 80));
  // colour cast from the mid-tones
  if (mid > n * 0.05) {
    const [mr, mg, mb] = [sr / mid, sg / mid, sb / mid];
    const warmth = (mb - mr) / Math.max(0.05, (mr + mb) / 2);
    if (Math.abs(warmth) > 0.04) out.temp = r1(Math.max(-40, Math.min(40, warmth * 90)));
    const green = (mg - (mr + mb) / 2) / Math.max(0.05, mg);
    if (Math.abs(green) > 0.04) out.tint = r1(Math.max(-30, Math.min(30, green * 120)));
  }
  out.vibrance = 12;
  return out;
}
