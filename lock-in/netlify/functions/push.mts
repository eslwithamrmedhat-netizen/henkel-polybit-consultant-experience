/**
 * LOCK IN web push API: /api/push/key, /sync, /test, /unsubscribe.
 * Environment: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (required, secret), VAPID_SUBJECT (optional),
 * PUSH_ALLOWED_ORIGINS or COACH_ALLOWED_ORIGINS (optional comma list for apps hosted elsewhere).
 */
import { handleApi } from '../../src/push/server';
import { blobStore, pushEnv, webPushSender } from '../lib/push-runtime';

export default async (req: Request) => handleApi(req, blobStore(), webPushSender(), pushEnv());

export const config = {
  path: '/api/push/*',
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
