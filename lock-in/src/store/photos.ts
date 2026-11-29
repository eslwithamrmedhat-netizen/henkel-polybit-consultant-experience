import { createStore, get, set, del, entries, clear } from 'idb-keyval';

/** Progress photos live in IndexedDB (too large for localStorage). Never leave the device. */
const store = createStore('lockin-photos', 'photos');

export const photoKey = (week: number, angle: 'front' | 'side' | 'back') => `${week}-${angle}`;

export async function savePhoto(key: string, file: File): Promise<string> {
  const dataUrl = await downscale(file, 1080);
  await set(key, dataUrl, store);
  return dataUrl;
}
export const loadPhoto = (key: string) => get<string>(key, store);
export const deletePhoto = (key: string) => del(key, store);
export async function allPhotos(): Promise<Record<string, string>> {
  const e = await entries<string, string>(store);
  return Object.fromEntries(e);
}
export async function restorePhotos(p: Record<string, string>) {
  await clear(store);
  for (const [k, v] of Object.entries(p)) await set(k, v, store);
}
export const clearPhotos = () => clear(store);

async function downscale(file: File, max: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
