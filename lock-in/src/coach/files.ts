/**
 * Photos and documents for the AI coach. Files are read and shrunk on the device, kept in
 * IndexedDB while the athlete is setting up a program, and only leave the device inside the
 * blueprint request to Claude.
 */
import { createStore, del, get, set } from 'idb-keyval';
import { FILE_LIMITS } from './request';
import type { CoachFile } from './types';

/** Longest side Claude reads without resizing. */
const MAX_EDGE = 1568;

export const ACCEPT = 'image/*,application/pdf,.pdf,.txt,.csv,.md,.json,text/plain,text/csv,text/markdown';

export class FileProblem extends Error {}

export function bytesLabel(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const newId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function kindOf(file: File): CoachFile['kind'] | null {
  const n = file.name.toLowerCase();
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/.test(n)) return 'image';
  if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (file.type.startsWith('text/') || file.type === 'application/json' || /\.(txt|csv|md|json)$/.test(n)) return 'text';
  return null;
}

async function decode(file: Blob): Promise<{ draw: CanvasImageSource; w: number; h: number; done: () => void }> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { draw: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new FileProblem('This photo format can’t be read here. Try a JPEG or a screenshot of it.'));
      i.src = url;
    });
    return { draw: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  }
}

/** Any image → JPEG base64, longest side at most 1568 px. */
export async function imageToJpeg(file: Blob): Promise<string> {
  const { draw, w, h, done } = await decode(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new FileProblem('Couldn’t process this photo.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(draw, 0, 0, cw, ch);
    for (const q of [0.86, 0.75, 0.6]) {
      const b64 = canvas.toDataURL('image/jpeg', q).split(',')[1] ?? '';
      if (b64.length <= FILE_LIMITS.imageChars) return b64;
    }
    throw new FileProblem('This photo is too detailed to send. Try a smaller one.');
  } finally {
    done();
  }
}

async function pdfPages(buf: ArrayBuffer): Promise<number | null> {
  try {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    let src = worker.default;
    if (src.startsWith('data:')) src = URL.createObjectURL(await (await fetch(src)).blob());
    pdfjs.GlobalWorkerOptions.workerSrc = src;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
    const n = doc.numPages;
    await doc.destroy();
    return n;
  } catch {
    return null;
  }
}

/** Reads one picked file into a CoachFile, or throws FileProblem with a reason to show. */
export async function readCoachFile(file: File, note = ''): Promise<CoachFile> {
  const kind = kindOf(file);
  const base = { id: newId(), name: file.name.slice(0, 80) || 'file', note };
  if (kind === 'image') {
    const data = await imageToJpeg(file);
    return { ...base, kind, mediaType: 'image/jpeg', data, bytes: data.length };
  }
  if (kind === 'pdf') {
    const buf = await file.arrayBuffer();
    const data = toBase64(buf);
    if (data.length > FILE_LIMITS.pdfChars) throw new FileProblem(`${file.name} is over ${bytesLabel((FILE_LIMITS.pdfChars * 3) / 4)}. Send the pages that matter.`);
    const pages = await pdfPages(buf);
    if (pages !== null && pages > 100) throw new FileProblem(`${file.name} has ${pages} pages. The coach reads up to 100.`);
    return { ...base, kind, mediaType: 'application/pdf', data, bytes: data.length };
  }
  if (kind === 'text') {
    const data = (await file.text()).replace(/\u0000/g, '');
    if (!data.trim()) throw new FileProblem(`${file.name} is empty.`);
    if (data.length > FILE_LIMITS.textChars) throw new FileProblem(`${file.name} is too long. Trim it to the parts the coach needs.`);
    return { ...base, kind, mediaType: 'text/plain', data, bytes: data.length };
  }
  throw new FileProblem('Use a photo, a PDF or a text file. Word or Pages documents: save as PDF first.');
}

/** A photo already stored as a data URL (progress photos) → CoachFile. */
export async function dataUrlToCoachFile(dataUrl: string, name: string, note: string): Promise<CoachFile> {
  const blob = await (await fetch(dataUrl)).blob();
  const data = await imageToJpeg(blob);
  return { id: newId(), name, note, kind: 'image', mediaType: 'image/jpeg', data, bytes: data.length };
}

/** Why another file can't be added, or null. */
export function limitProblem(files: CoachFile[], next?: CoachFile): string | null {
  const all = next ? [...files, next] : files;
  if (all.length > FILE_LIMITS.count) return `Up to ${FILE_LIMITS.count} files.`;
  const total = all.reduce((s, f) => s + f.data.length, 0);
  if (total > FILE_LIMITS.totalChars) return `Files together are over ${bytesLabel((FILE_LIMITS.totalChars * 3) / 4)}. Remove one or send fewer pages.`;
  return null;
}

/* ── draft storage (until the program is built, or the athlete removes them) ── */

const store = typeof indexedDB === 'undefined' ? null : createStore('lockin-coach', 'files');
const KEY = 'draft';

export async function loadDraftFiles(): Promise<CoachFile[]> {
  if (!store) return [];
  try {
    return (await get<CoachFile[]>(KEY, store)) ?? [];
  } catch {
    return [];
  }
}

export async function saveDraftFiles(files: CoachFile[]): Promise<void> {
  if (!store) return;
  try {
    if (files.length) await set(KEY, files, store);
    else await del(KEY, store);
  } catch {
    /* storage full or blocked: files still work for this session */
  }
}
