/** Netlify Blobs + web-push wiring for the push functions (kept outside netlify/functions so it isn't deployed as a function). */
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import type { RecordStore, Sender, ServerEnv } from '../../src/push/server';
import type { PushRecord } from '../../src/push/shared';

const list = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export function pushEnv(): ServerEnv {
  return {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    allowedOrigins: list(process.env.PUSH_ALLOWED_ORIGINS ?? process.env.COACH_ALLOWED_ORIGINS),
  };
}

export function blobStore(): RecordStore {
  let s: ReturnType<typeof getStore> | undefined;
  const store = () => (s ??= getStore({ name: 'lockin-push', consistency: 'strong' }));
  return {
    get: async (key) => ((await store().get(key, { type: 'json' })) as PushRecord | null) ?? null,
    set: async (key, rec) => {
      await store().setJSON(key, rec);
    },
    delete: (key) => store().delete(key),
    keys: async () => (await store().list()).blobs.map((b) => b.key),
  };
}

export function webPushSender(): Sender {
  return async (sub, payload) => {
    const env = pushEnv();
    // The subject tells push services who to contact about abuse: the site's own URL by default.
    const vapidDetails = { subject: process.env.VAPID_SUBJECT || process.env.URL || 'https://lockin.invalid', publicKey: env.publicKey!, privateKey: env.privateKey! };
    try {
      const r = await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3600, urgency: 'normal', vapidDetails });
      return r.statusCode;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (typeof code !== 'number') console.error('push send failed:', err instanceof Error ? err.message : 'unknown error');
      return typeof code === 'number' ? code : 0;
    }
  };
}
