// LOCK IN reminder clock: a tiny Cloudflare Worker that wakes your LOCK IN site every 5 minutes so timed
// reminders go out. Cloudflare Pages can't run on a schedule by itself; this Worker can.
//
// 1. Cloudflare dashboard → Workers & Pages → Create → Worker → "Hello World" → Deploy.
// 2. Edit code → replace everything with this file → put your site's address below → Deploy.
// 3. The Worker → Settings → Triggers → Cron Triggers → Add → every 5 minutes (*/5 * * * *).
// 4. Open the Worker's own address once: it should say "Reminder clock OK".
//
// It sends nothing itself and holds no keys: it only asks your site to deliver what is already due.

const SITE = 'https://lockin.pages.dev'; // ← your LOCK IN site, no slash at the end

async function tick() {
  const res = await fetch(`${SITE}/api/push/tick`, { method: 'POST' });
  return { status: res.status, body: await res.text() };
}

export default {
  async scheduled(_event, _env, ctx) {
    ctx.waitUntil(tick());
  },
  async fetch() {
    const r = await tick();
    const ok = r.status === 200;
    return new Response(`${ok ? 'Reminder clock OK' : 'Reminder clock: the site answered ' + r.status + ', see below'}\n${r.body}\n`, {
      status: ok ? 200 : 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  },
};
