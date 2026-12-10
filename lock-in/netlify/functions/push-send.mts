/** Every 5 minutes: deliver the web push reminders that are due. */
import { sendDue } from '../../src/push/server';
import { blobStore, pushEnv, webPushSender } from '../lib/push-runtime';

export default async () => {
  const env = pushEnv();
  if (!env.publicKey || !env.privateKey) return new Response('VAPID keys missing', { status: 503 });
  const report = await sendDue(blobStore(), webPushSender());
  console.log('push-send', JSON.stringify(report));
  return new Response(JSON.stringify(report));
};

export const config = { schedule: '*/5 * * * *' };
