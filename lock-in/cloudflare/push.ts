/** Web push for the Cloudflare Worker: VAPID keys and sending (encrypted by web-push, sent with fetch). */
import webpush from 'web-push';
import { listOf } from '../src/coach/coachServer';
import type { Sender, ServerEnv } from '../src/push/server';
import type { KV } from './worker';

export interface PushEnvVars {
  KV: KV;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  COACH_ALLOWED_ORIGINS?: string;
}

const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** The server's VAPID key pair: from secrets if set, else made once and kept in KV. */
async function vapidKeys(env: PushEnvVars): Promise<{ publicKey: string; privateKey: string }> {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const saved = (await env.KV.get('config:vapid', 'json')) as { publicKey: string; privateKey: string } | null;
  if (saved?.publicKey && saved.privateKey) return saved;
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const publicKey = b64url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d as string;
  const keys = { publicKey, privateKey };
  await env.KV.put('config:vapid', JSON.stringify(keys));
  return keys;
}

export async function pushEnv(env: PushEnvVars): Promise<ServerEnv> {
  const keys = await vapidKeys(env);
  return { ...keys, allowedOrigins: listOf(env.COACH_ALLOWED_ORIGINS) };
}

/** Encrypts with web-push, then sends with fetch (Workers have no Node https). */
export function pushSender(keys: ServerEnv, subject: string): Sender {
  return async (sub, payload) => {
    try {
      const details = webpush.generateRequestDetails(sub as webpush.PushSubscription, JSON.stringify(payload), {
        TTL: 3600,
        urgency: 'normal',
        vapidDetails: { subject, publicKey: keys.publicKey!, privateKey: keys.privateKey! },
      });
      const res = await fetch(details.endpoint, { method: details.method, headers: details.headers as Record<string, string>, body: details.body as BodyInit | null });
      return res.status;
    } catch (err) {
      console.error('push send failed:', err instanceof Error ? err.message : 'unknown error');
      return 0;
    }
  };
}

let selfTest: Promise<boolean> | undefined;
/**
 * Can this Worker encrypt a push message? Runs web-push once on a made-up subscription (nothing is sent).
 * It fails when the nodejs_compat flag is missing, which is what the setup screen needs to know.
 */
export function pushEngineWorks(): Promise<boolean> {
  selfTest ??= (async () => {
    try {
      const vapid = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
      const device = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
      const auth = crypto.getRandomValues(new Uint8Array(16));
      const details = webpush.generateRequestDetails(
        { endpoint: 'https://push.invalid/self-test', keys: { p256dh: b64url((await crypto.subtle.exportKey('raw', device.publicKey)) as ArrayBuffer), auth: b64url(auth.buffer) } },
        'test',
        {
          TTL: 60,
          vapidDetails: {
            subject: 'https://lockin.invalid',
            publicKey: b64url((await crypto.subtle.exportKey('raw', vapid.publicKey)) as ArrayBuffer),
            privateKey: (await crypto.subtle.exportKey('jwk', vapid.privateKey)).d as string,
          },
        },
      );
      return !!details.body;
    } catch {
      return false;
    }
  })();
  return selfTest;
}
