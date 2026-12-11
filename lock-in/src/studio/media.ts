/**
 * Loading photos and videos from the phone, and exporting them graded. All of this happens on the
 * device; only the optional AI grade (ai.ts) sends a small copy of a picture out, when tapped. Video export plays the clip once through the grade and records the
 * result, so it takes as long as the clip itself.
 */
import { buildLut, type Grade } from './grade';
import { frameFor, type Aspect } from './frame';
import { Grader } from './gl';

export const MAX_PHOTO_SIDE = 3000;
export const MAX_VIDEO_SECONDS = 180;

export interface Photo {
  kind: 'photo';
  name: string;
  /** Decoded and, if needed, scaled down so the long side is at most MAX_PHOTO_SIDE. */
  image: HTMLCanvasElement | HTMLImageElement;
  width: number;
  height: number;
}

export interface Clip {
  kind: 'video';
  name: string;
  url: string;
  width: number;
  height: number;
  duration: number;
  /** A still from the clip for the preview. */
  poster: HTMLCanvasElement;
}

export type Media = Photo | Clip;

export class MediaError extends Error {}

const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'photo';

/**
 * Every photo is redrawn through a 2D canvas: that applies the photo's rotation (EXIF) in every
 * browser, which a raw <img> handed to WebGL does not always do.
 */
export async function loadPhoto(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try {
      await img.decode();
    } catch {
      const heic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
      throw new MediaError(heic ? 'This phone can’t open HEIC here. In Photos, share it as JPEG (Most Compatible), then try again.' : 'That file couldn’t be opened as a photo.');
    }
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const s = Math.min(1, MAX_PHOTO_SIDE / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return { kind: 'photo', name: baseName(file.name), image: c, width: c.width, height: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function once(el: EventTarget, ok: string, bad = 'error') {
  return new Promise<void>((res, rej) => {
    const a = () => (cleanup(), res());
    const b = () => (cleanup(), rej(new MediaError('That video couldn’t be opened on this phone.')));
    const cleanup = () => (el.removeEventListener(ok, a), el.removeEventListener(bad, b));
    el.addEventListener(ok, a);
    el.addEventListener(bad, b);
  });
}

function makeVideo(url: string) {
  const v = document.createElement('video');
  v.playsInline = true;
  v.preload = 'auto';
  v.src = url;
  return v;
}

export async function loadClip(file: File): Promise<Clip> {
  const url = URL.createObjectURL(file);
  try {
    const v = makeVideo(url);
    v.muted = true;
    await once(v, 'loadeddata');
    if (!v.videoWidth) throw new MediaError('That video couldn’t be opened on this phone.');
    if (v.duration > MAX_VIDEO_SECONDS + 0.5) throw new MediaError(`Clips up to ${MAX_VIDEO_SECONDS / 60} minutes for now. Trim it in Photos first.`);
    const seek = Math.min(0.5, v.duration / 3);
    v.currentTime = seek;
    await once(v, 'seeked');
    const poster = document.createElement('canvas');
    poster.width = v.videoWidth;
    poster.height = v.videoHeight;
    poster.getContext('2d')!.drawImage(v, 0, 0);
    const duration = v.duration;
    v.removeAttribute('src');
    v.load();
    return { kind: 'video', name: baseName(file.name), url, width: poster.width, height: poster.height, duration, poster };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

export function loadMedia(file: File): Promise<Media> {
  if (file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name)) return loadClip(file);
  return loadPhoto(file);
}

export interface Look {
  grade: Grade;
  aspect: Aspect;
  pos: number;
}

/** Full-size graded JPEG. */
export async function exportPhoto(p: Photo, look: Look): Promise<Blob> {
  const f = frameFor(p.width, p.height, look.aspect, look.pos);
  const c = document.createElement('canvas');
  c.width = f.outW;
  c.height = f.outH;
  const g = new Grader(c);
  try {
    g.setLut(buildLut(look.grade), 33);
    g.setSource(p.image, p.width, p.height);
    g.draw(f, look.grade.sharpen);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.92));
    if (!blob) throw new MediaError('The photo couldn’t be saved.');
    return blob;
  } finally {
    g.dispose();
  }
}

/** The best format this browser can record, best first. AAC audio is what Instagram expects. */
export function recorderFormat(): { mime: string; ext: 'mp4' | 'webm'; instagramReady: boolean } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const options: [string, 'mp4' | 'webm', boolean][] = [
    ['video/mp4;codecs=avc1,mp4a.40.2', 'mp4', true],
    ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'mp4', true],
    ['video/mp4;codecs=avc1,opus', 'mp4', false],
    ['video/mp4', 'mp4', false],
    ['video/webm;codecs=vp9,opus', 'webm', false],
    ['video/webm', 'webm', false],
  ];
  for (const [mime, ext, ok] of options) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext, instagramReady: ok };
  return null;
}

export interface VideoExport {
  blob: Blob;
  ext: 'mp4' | 'webm';
  instagramReady: boolean;
  /** What the recorder says it wrote: 'aac', 'opus' or unknown. */
  audio: 'aac' | 'opus' | 'unknown';
  /** Frames actually drawn per second of clip; below about 24 the result looks choppy. */
  fps: number;
  width: number;
  height: number;
}

/**
 * Sound and playback for a run of video exports. Phones only allow audio and unmuted playback that
 * starts from a tap, so this is made inside the Export tap (before anything is awaited) and reused
 * for every clip in the batch.
 */
export interface ExportSession {
  ac: AudioContext;
  video: HTMLVideoElement;
  source: MediaElementAudioSourceNode;
  close(): void;
}

export function startExportSession(firstUrl?: string): ExportSession | null {
  if (typeof window === 'undefined') return null;
  const Ctx: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ac = new Ctx();
  void ac.resume().catch(() => {});
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  if (firstUrl) {
    video.src = firstUrl;
    // unlock unmuted playback for this element while we are still inside the tap
    video
      .play()
      .then(() => video.pause())
      .catch(() => {});
  }
  const source = ac.createMediaElementSource(video); // sound goes to the recording only, never the speaker
  return {
    ac,
    video,
    source,
    close() {
      video.pause();
      video.removeAttribute('src');
      video.load();
      ac.close().catch(() => {});
    },
  };
}

function withTimeout<T>(p: Promise<T>, ms: number, msg: string) {
  return new Promise<T>((res, rej) => {
    const t = setTimeout(() => rej(new MediaError(msg)), ms);
    p.then(
      (v) => (clearTimeout(t), res(v)),
      (e) => (clearTimeout(t), rej(e)),
    );
  });
}

/**
 * Plays the clip through the grade into a canvas and records the canvas with the clip's sound.
 * Pass a session made in the Export tap; without one, this must itself be called straight from a tap.
 */
export async function exportClip(c: Clip, look: Look, onProgress: (f: number) => void, signal?: AbortSignal, session?: ExportSession | null): Promise<VideoExport> {
  const fmt = recorderFormat();
  if (!fmt || typeof HTMLCanvasElement.prototype.captureStream !== 'function') throw new MediaError('This phone can’t export video from the app yet. Photos still work.');
  const own = session ? null : startExportSession(c.url);
  const s = session ?? own;
  if (!s) throw new MediaError('This phone can’t export video from the app yet. Photos still work.');
  const aborted = new Promise<never>((_, rej) => {
    if (signal?.aborted) rej(new DOMException('Stopped', 'AbortError'));
    signal?.addEventListener('abort', () => rej(new DOMException('Stopped', 'AbortError')), { once: true });
  });
  aborted.catch(() => {});
  const guard = <T>(p: Promise<T>) => Promise.race([p, aborted]);

  const f = frameFor(c.width, c.height, look.aspect, look.pos, true);
  const canvas = document.createElement('canvas');
  canvas.width = f.outW;
  canvas.height = f.outH;
  const g = new Grader(canvas);
  g.setLut(buildLut(look.grade), 33);

  const v = s.video;
  v.muted = false;
  v.volume = 1;
  if (v.src !== c.url) {
    v.src = c.url;
    await guard(once(v, 'loadeddata'));
  } else if (v.readyState < 2) await guard(once(v, 'loadeddata'));
  if (v.currentTime > 0) {
    v.currentTime = 0;
    await guard(once(v, 'seeked'));
  }
  await guard(withTimeout(s.ac.resume(), 5000, 'The sound couldn’t start. Tap Export again.'));

  const dest = s.ac.createMediaStreamDestination();
  s.source.connect(dest);
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const pixels = f.outW * f.outH;
  const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: pixels > 1.5e6 ? 10_000_000 : 8_000_000, audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((res) => (rec.onstop = () => res()));

  const mipmaps = (f.crop.w * c.width) / f.outW > 1.6;
  let painted = 0;
  const paint = () => {
    painted++;
    g.setSource(v, c.width, c.height, mipmaps);
    g.draw(f, look.grade.sharpen);
  };
  let done = false;
  const rvfc = 'requestVideoFrameCallback' in v;
  const loop = () => {
    if (done) return;
    paint();
    onProgress(Math.min(1, v.currentTime / (c.duration || 1)));
    if (rvfc) v.requestVideoFrameCallback(loop);
    else requestAnimationFrame(loop);
  };

  try {
    paint();
    loop();
    const ended = once(v, 'ended');
    // start recording once playback has really started, so the file is no longer than the clip
    await guard(withTimeout(v.play(), 8000, 'The video wouldn’t play for export. Tap Export again.'));
    rec.start(1000);
    painted = 0;
    await guard(ended);
    const fps = Math.round(painted / Math.max(0.5, c.duration));
    paint();
    rec.stop();
    await stopped;
    onProgress(1);
    // trust what the recorder reports it actually wrote, not what was asked for
    const written = (rec.mimeType || fmt.mime).toLowerCase();
    const audio = /mp4a|aac/.test(written) ? 'aac' : /opus/.test(written) ? 'opus' : 'unknown';
    const ext = written.includes('webm') ? 'webm' : 'mp4';
    return { blob: new Blob(chunks, { type: ext === 'webm' ? 'video/webm' : 'video/mp4' }), ext, instagramReady: ext === 'mp4' && audio === 'aac', audio, fps, width: f.outW, height: f.outH };
  } catch (e) {
    if (rec.state !== 'inactive') rec.stop();
    throw e;
  } finally {
    done = true;
    v.pause();
    stream.getTracks().forEach((t) => t.stop());
    try {
      s.source.disconnect(dest);
    } catch {
      /* already disconnected */
    }
    g.dispose();
    own?.close();
  }
}
