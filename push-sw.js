/* LOCK IN web push: loaded into the service worker (vite.config.ts → workbox.importScripts). */
/* eslint-disable no-restricted-globals */
const ROUTE = /^\/[A-Za-z0-9_\-/.:~]{0,160}$/;
const safeRoute = (r) => (typeof r === 'string' && ROUTE.test(r) && !r.includes('//') ? r : '/');
const str = (v, max, fallback) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback);

self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {
    d = { body: event.data ? event.data.text() : '' };
  }
  const title = str(d.title, 120, 'LOCK IN');
  const options = {
    body: str(d.body, 400, 'Open LOCK IN for today’s mission.'),
    tag: str(d.tag, 160, undefined),
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: { route: safeRoute(d.route) },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const route = safeRoute(event.notification.data && event.notification.data.route);
  const url = new URL(`./#${route}`, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      for (const c of list) {
        if (!c.url.startsWith(self.registration.scope)) continue;
        await c.focus();
        if ('navigate' in c) await c.navigate(url).catch(() => undefined);
        return;
      }
      await self.clients.openWindow(url);
    }),
  );
});
