/**
 * Browser side of the form check: runs MediaPipe's BlazePose (33 landmarks) on every frame of a
 * video, on the phone. The video and the pose data never leave the device; only stills the person
 * chooses to send for AI coaching notes do (see ai.ts).
 */
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { BONES } from './landmarks';
import type { PoseFrame, PoseTrack } from './types';

export type ModelVariant = 'heavy' | 'full';

/**
 * A model served from elsewhere instead of this site: on Cloudflare the heavy model (30 MB) is over the 25 MiB
 * file limit, so that build loads it from Google's MediaPipe host (VITE_POSE_HEAVY_URL).
 */
const MODEL_URL: Partial<Record<ModelVariant, string>> = {
  heavy: (import.meta.env.VITE_POSE_HEAVY_URL as string | undefined) || undefined,
};

const cache = new Map<ModelVariant, Promise<PoseLandmarker>>();
/** VIDEO mode needs strictly increasing timestamps for the life of a landmarker, across clips. */
let clockMs = 0;

function assetBase(): string {
  return new URL('mediapipe/', document.baseURI).href;
}

async function create(variant: ModelVariant): Promise<PoseLandmarker> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const base = assetBase();
  const fileset = await FilesetResolver.forVisionTasks(`${base}wasm`);
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: MODEL_URL[variant] ?? `${base}models/pose_landmarker_${variant}.task`, delegate },
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    return PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

/** Loads (once) the pose model. `heavy` is the most accurate; `full` is ~3× faster. */
export function loadLandmarker(variant: ModelVariant = 'heavy'): Promise<PoseLandmarker> {
  let p = cache.get(variant);
  if (!p) {
    p = create(variant);
    p.catch(() => cache.delete(variant));
    cache.set(variant, p);
  }
  return p;
}

export class FormCheckError extends Error {
  constructor(
    public code: 'video' | 'model' | 'too_long' | 'aborted',
    message: string,
  ) {
    super(message);
  }
}

function waitFor(el: HTMLVideoElement, event: string, signal?: AbortSignal, ms = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (ok: boolean, err?: Error) => {
      clearTimeout(timer);
      el.removeEventListener(event, onOk);
      el.removeEventListener('error', onErr);
      signal?.removeEventListener('abort', onAbort);
      ok ? resolve() : reject(err);
    };
    const onOk = () => done(true);
    const onErr = () => done(false, new FormCheckError('video', 'This video could not be read. Try an MP4 or MOV from your camera.'));
    const onAbort = () => done(false, new FormCheckError('aborted', 'Stopped.'));
    const timer = setTimeout(() => done(false, new FormCheckError('video', 'The video took too long to load.')), ms);
    el.addEventListener(event, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Opens a video file in a hidden <video> ready for frame-accurate seeking. */
export async function openVideo(src: Blob | string, signal?: AbortSignal): Promise<{ video: HTMLVideoElement; close: () => void }> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  const close = () => {
    video.removeAttribute('src');
    video.load();
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  };
  try {
    const loaded = waitFor(video, 'loadeddata', signal, 15000);
    video.src = url;
    await loaded;
    // iOS Safari only paints decoded frames once playback has started.
    try {
      await video.play();
      video.pause();
    } catch {
      /* autoplay refused; seeking still works on most browsers */
    }
    return { video, close };
  } catch (err) {
    close();
    throw err;
  }
}

async function seek(video: HTMLVideoElement, t: number, signal?: AbortSignal): Promise<void> {
  if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return;
  const p = waitFor(video, 'seeked', signal);
  video.currentTime = t;
  await p;
}

export interface ExtractProgress {
  done: number;
  total: number;
  /** Seconds left, once a few frames have been timed. */
  etaSec: number | null;
  model: ModelVariant;
}

export interface ExtractOptions {
  onProgress?: (p: ExtractProgress) => void;
  /** Called after every frame while the video is on that frame, for a live overlay. */
  onFrame?: (video: HTMLVideoElement, frames: PoseFrame[], total: number) => void;
  signal?: AbortSignal;
  /** Frames analysed per second of video. */
  fps?: number;
  maxSec?: number;
  /** 'auto' starts with heavy and drops to full when the phone would take over a minute. */
  variant?: ModelVariant | 'auto';
}

export interface ExtractResult {
  track: PoseTrack;
  model: ModelVariant;
}

const SLOW_TOTAL_SEC = 60;
const TIMED_FRAMES = 8;

/** Video → one PoseFrame per 1/fps seconds. */
export async function extractPose(file: Blob, opts: ExtractOptions = {}): Promise<ExtractResult> {
  const fps = opts.fps ?? 30;
  const maxSec = opts.maxSec ?? 60;
  const auto = (opts.variant ?? 'auto') === 'auto';
  let model: ModelVariant = opts.variant === 'full' ? 'full' : 'heavy';
  const load = async (v: ModelVariant) => {
    try {
      return await loadLandmarker(v);
    } catch {
      throw new FormCheckError('model', 'The pose model could not load. Connect to the internet once so it can download, then try again.');
    }
  };
  let landmarker = await load(model);
  const { video, close } = await openVideo(file, opts.signal);
  try {
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) throw new FormCheckError('video', 'This video has no readable length.');
    if (duration > maxSec + 0.5) throw new FormCheckError('too_long', `Keep the clip under ${maxSec} seconds: just the set.`);
    const total = Math.max(1, Math.floor(duration * fps));
    let frames: PoseFrame[] = [];
    let started = performance.now();
    // A 16×16 thumbnail of each frame: an exact match with the previous one means the clip has
    // fewer pictures per second than we sample (a 30 fps clip read at 60), so that frame is a repeat.
    const thumb = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (thumb) thumb.width = thumb.height = 16;
    const tctx = thumb?.getContext('2d', { willReadFrequently: true }) ?? null;
    let prevThumb: Uint8ClampedArray | null = null;
    const isRepeat = () => {
      if (!tctx) return false;
      try {
        tctx.drawImage(video, 0, 0, 16, 16);
        const px = tctx.getImageData(0, 0, 16, 16).data;
        const same = !!prevThumb && px.every((v, j) => v === prevThumb![j]);
        prevThumb = px;
        return same;
      } catch {
        return false;
      }
    };
    for (let i = 0; i < total; i++) {
      if (opts.signal?.aborted) throw new FormCheckError('aborted', 'Stopped.');
      // Mid-frame: seeking exactly onto a frame boundary can land on the previous frame.
      const t = Math.min((i + 0.5) / fps, duration - 0.001);
      await seek(video, t, opts.signal);
      clockMs += 1000 / fps;
      const res = landmarker.detectForVideo(video, clockMs);
      const lm = res.landmarks[0];
      const wl = res.worldLandmarks[0];
      let img: Float32Array | null = null;
      let world: Float32Array | null = null;
      if (lm && lm.length === 33) {
        img = new Float32Array(33 * 4);
        lm.forEach((p, k) => img!.set([p.x, p.y, p.z, p.visibility ?? 0], k * 4));
      }
      if (wl && wl.length === 33) {
        world = new Float32Array(33 * 3);
        wl.forEach((p, k) => world!.set([p.x, p.y, p.z], k * 3));
      }
      const repeat = fps > 30 && isRepeat();
      frames.push(repeat ? { t, img, world, repeat } : { t, img, world });
      opts.onFrame?.(video, frames, total);
      const perFrame = (performance.now() - started) / (i + 1) / 1000;
      // A slow phone: the most accurate model would take minutes. Start again with the faster one.
      if (auto && model === 'heavy' && i + 1 === TIMED_FRAMES && perFrame * total > SLOW_TOTAL_SEC && total > TIMED_FRAMES) {
        model = 'full';
        landmarker = await load(model);
        frames = [];
        prevThumb = null;
        i = -1;
        started = performance.now();
        continue;
      }
      if (i % 3 === 0 || i === total - 1) {
        opts.onProgress?.({ done: i + 1, total, etaSec: i + 1 >= TIMED_FRAMES ? Math.round(perFrame * (total - i - 1)) : null, model });
        // Let the UI paint.
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    // The clip's real rate: the most common spacing between new pictures (a held pose also
    // repeats, so counting repeats alone would read a still clip as a slow one).
    const gaps = new Map<number, number>();
    let last = -1;
    frames.forEach((f, i) => {
      if (f.repeat) return;
      if (last >= 0) gaps.set(i - last, (gaps.get(i - last) ?? 0) + 1);
      last = i;
    });
    const step = [...gaps.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
    const sourceFps = step > 1 ? Math.round(fps / step) : undefined;
    return { track: { fps, width: video.videoWidth, height: video.videoHeight, frames, ...(sourceFps ? { sourceFps } : {}) }, model };
  } finally {
    close();
  }
}

/** Draws the tracked skeleton for one frame over a canvas showing that frame. */
export function drawSkeleton(ctx: CanvasRenderingContext2D, frame: PoseFrame, w: number, h: number, highlight?: number[]): void {
  const img = frame.img;
  if (!img) return;
  const vis = (k: number) => img[k * 4 + 3];
  const pt = (k: number): [number, number] => [img[k * 4] * w, img[k * 4 + 1] * h];
  const lw = Math.max(2, Math.round(Math.min(w, h) / 160));
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  for (const [a, b] of BONES) {
    if (vis(a) < 0.5 || vis(b) < 0.5) continue;
    ctx.strokeStyle = 'rgba(232,226,212,0.9)';
    const [ax, ay] = pt(a);
    const [bx, by] = pt(b);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  for (let k = 11; k < 33; k++) {
    if ((k >= 17 && k <= 22) || vis(k) < 0.5) continue; // skip finger points
    const [x, y] = pt(k);
    ctx.fillStyle = highlight?.includes(k) ? '#ff3b30' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, lw * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface Still {
  t: number;
  label: string;
  /** JPEG data URL with the skeleton drawn on. */
  dataUrl: string;
}

/** Grabs stills (with the skeleton) at the given times, for the report and the AI coach. */
export async function grabStills(file: Blob, track: PoseTrack, moments: { t: number; label: string }[], opts: { maxEdge?: number; signal?: AbortSignal } = {}): Promise<Still[]> {
  if (!moments.length) return [];
  const maxEdge = opts.maxEdge ?? 960;
  const { video, close } = await openVideo(file, opts.signal);
  try {
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    const out: Still[] = [];
    for (const m of moments) {
      const t = Math.min(Math.max(0, m.t), video.duration - 0.001);
      await seek(video, t, opts.signal);
      ctx.drawImage(video, 0, 0, w, h);
      const frame = nearestFrame(track, t);
      if (frame) drawSkeleton(ctx, frame, w, h);
      out.push({ t: m.t, label: m.label, dataUrl: canvas.toDataURL('image/jpeg', 0.82) });
    }
    return out;
  } finally {
    close();
  }
}

export function nearestFrame(track: PoseTrack, t: number): PoseFrame | null {
  const i = Math.floor(t * track.fps);
  return track.frames[Math.min(Math.max(i, 0), track.frames.length - 1)] ?? null;
}
