/**
 * AI grade: sends a small copy of the picture (768 px JPEG) with a few measurements to Claude,
 * through the same server (or the person's own key) as the AI coach, and turns the answer into
 * slider values. Only ever runs when the person taps it.
 */
import { CoachError, explain, makeClient, type CoachMode } from '@/coach/ai';
import { cleanWords, type GradeInput, type PictureStats } from '@/coach/gradePrompt';
import { coachParams, STILL_LIMITS } from '@/coach/request';
import { autoGrade, type Grade, NEUTRAL } from './grade';

/** Limits of each slider; the AI's numbers are clamped to these. */
export const RANGES: Record<keyof Grade, [number, number]> = {
  exposure: [-2, 2],
  contrast: [-100, 100],
  highlights: [-100, 100],
  shadows: [-100, 100],
  whites: [-100, 100],
  blacks: [-100, 100],
  temp: [-100, 100],
  tint: [-100, 100],
  vibrance: [-100, 100],
  saturation: [-100, 100],
  sky: [0, 100],
  skin: [0, 100],
  sharpen: [0, 100],
};

export interface AiGrade {
  grade: Grade;
  scene: string;
  why: string;
}

/** Any answer becomes a safe grade: numbers only, inside each slider's range. */
export function sanitiseAiGrade(raw: unknown): AiGrade {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const grade = { ...NEUTRAL };
  for (const k of Object.keys(NEUTRAL) as (keyof Grade)[]) {
    const v = Number(r[k]);
    const [lo, hi] = RANGES[k];
    grade[k] = Number.isFinite(v) ? Math.max(lo, Math.min(hi, k === 'exposure' ? Math.round(v * 100) / 100 : Math.round(v))) : 0;
  }
  const text = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return { grade, scene: text(r.scene, 200), why: text(r.why, 400) };
}

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Measurements of a small RGBA sample of the picture. */
export function pictureStats(px: Uint8ClampedArray | Uint8Array): PictureStats {
  const ys: number[] = [];
  let mr = 0;
  let mg = 0;
  let mb = 0;
  let mn = 0;
  let sat = 0;
  let sky = 0;
  let skin = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255;
    const g = px[i + 1] / 255;
    const b = px[i + 2] / 255;
    const y = luma(r, g, b);
    ys.push(y);
    const mx = Math.max(r, g, b);
    const mi = Math.min(r, g, b);
    const s = mx > 0 ? (mx - mi) / mx : 0;
    sat += s;
    if (y > 0.2 && y < 0.8) {
      mr += r;
      mg += g;
      mb += b;
      mn++;
    }
    if (s > 0.15 && mx - mi > 0.05) {
      let h = 0;
      if (mx === r) h = (60 * ((g - b) / (mx - mi)) + 360) % 360;
      else if (mx === g) h = 60 * ((b - r) / (mx - mi)) + 120;
      else h = 60 * ((r - g) / (mx - mi)) + 240;
      if (h >= 185 && h <= 235 && y > 0.25) sky++;
      if (h >= 5 && h <= 45 && s < 0.7 && y > 0.2 && y < 0.85) skin++;
    }
  }
  const n = ys.length || 1;
  ys.sort((a, b) => a - b);
  const q = (p: number) => ys[Math.min(ys.length - 1, Math.max(0, Math.floor(p * ys.length)))] ?? 0;
  return {
    p1: q(0.01),
    p50: q(0.5),
    p99: q(0.99),
    mid: mn ? [mr / mn, mg / mn, mb / mn] : [0.5, 0.5, 0.5],
    saturation: sat / n,
    skyShare: sky / n,
    skinShare: skin / n,
  };
}

export interface AiGradeRequest {
  /** The picture as decoded on the phone (photo or a still from a clip). */
  source: CanvasImageSource;
  width: number;
  height: number;
  media: 'photo' | 'video';
  wish: string;
  style: string;
}

function encode(src: CanvasImageSource, w: number, h: number) {
  const s = Math.min(1, 768 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  let q = 0.85;
  let data = c.toDataURL('image/jpeg', q).split(',')[1];
  while (data.length > STILL_LIMITS.chars && q > 0.4) {
    q -= 0.15;
    data = c.toDataURL('image/jpeg', q).split(',')[1];
  }
  const sample = document.createElement('canvas');
  sample.width = 96;
  sample.height = 96;
  const sg = sample.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(c, 0, 0, 96, 96);
  return { data, px: sg.getImageData(0, 0, 96, 96).data };
}

/** The coach's error messages talk about programs and files; say it for a picture instead. */
function studioError(e: CoachError): CoachError {
  const text: Partial<Record<CoachError['code'], string>> = {
    server: 'The AI server couldn’t take this request right now. It may need updating; try again later.',
    network: 'Couldn’t reach the AI. Check the connection and try again.',
    busy: 'The AI is busy right now. Try again in a minute.',
    auth: 'The AI key was rejected. Check it in the AI coach settings.',
  };
  return text[e.code] ? new CoachError(text[e.code]!, e.code) : e;
}

/** Asks Claude to grade one picture. Throws CoachError (or the AbortError). */
export async function aiGrade(req: AiGradeRequest, mode: Exclude<CoachMode, { kind: 'engine' }>, signal?: AbortSignal): Promise<AiGrade> {
  const { data, px } = encode(req.source, req.width, req.height);
  const input: GradeInput = {
    media: req.media,
    width: req.width,
    height: req.height,
    stats: pictureStats(px),
    auto: autoGrade(px) as Record<string, number>,
    wish: cleanWords(req.wish),
    style: cleanWords(req.style),
  };
  try {
    const client = await makeClient(mode);
    const msg = await client.beta.messages.stream(coachParams({ kind: 'grade', image: data, input }), { signal }).finalMessage();
    if (msg.stop_reason === 'refusal') throw new CoachError('The AI declined to grade this picture.', 'refused');
    if (msg.stop_reason === 'max_tokens') throw new CoachError('The AI’s answer was cut off.', 'too_long');
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new CoachError('The AI returned an unreadable grade.', 'bad_output');
    }
    return sanitiseAiGrade(raw);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw studioError(await explain(err));
  }
}
