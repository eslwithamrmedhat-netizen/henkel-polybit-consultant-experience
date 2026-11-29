import { Preferences } from '@capacitor/preferences';
import { isNative } from './platform';

/**
 * Small key/value store for integration credentials and tokens.
 * Kept OUT of the main app state so they never appear in JSON/CSV exports or backups.
 */
export async function getSecret<T>(key: string): Promise<T | undefined> {
  const raw = isNative() ? (await Preferences.get({ key: `secret.${key}` })).value : localStorage.getItem(`lockin.secret.${key}`);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export async function setSecret(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  if (isNative()) await Preferences.set({ key: `secret.${key}`, value: raw });
  else localStorage.setItem(`lockin.secret.${key}`, raw);
}

export async function removeSecret(key: string) {
  if (isNative()) await Preferences.remove({ key: `secret.${key}` });
  else localStorage.removeItem(`lockin.secret.${key}`);
}
