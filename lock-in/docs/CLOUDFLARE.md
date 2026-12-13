# LOCK IN on Cloudflare: full setup (about 20 minutes, no command line)

`npm run build:cf-pages` makes the two files you need:

- **`lock-in-cloudflare.zip`**: the whole app plus its server (`_worker.js`, Pages "advanced mode").
- **`lock-in-reminder-clock.js`**: a tiny second Worker that wakes the site every 5 minutes so timed
  reminders go out (Pages can't run on a schedule by itself).

Everything is checked for you inside the app: **More → Site setup** shows each piece as ready or not,
with the exact step to fix it.

## 1. Create the site (3 min)

1. <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Name it, for example `lockin`. Your site becomes `https://lockin.pages.dev`.
3. Upload `lock-in-cloudflare.zip` → **Deploy site**.

## 2. Settings (5 min), then upload the zip once more

Open the project → **Settings**:

| Where | Add | Turns on |
| --- | --- | --- |
| Runtime → Compatibility flags | `nodejs_compat` (Production) | **Required.** Notifications; without it the server may not start. |
| Runtime → Compatibility date | `2026-11-01` or later | |
| Bindings → Add → KV namespace | Variable name `KV`; create a namespace, e.g. `lockin-kv` | Reminders, WHOOP, AI-agent links |
| Variables and Secrets → Add → **Secret** | `ANTHROPIC_API_KEY` (from console.anthropic.com) | AI coach: read uploaded programs, write plans |
| Variables and Secrets → Add → **Secret** | `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` (step 3) | WHOOP sign-in |

Settings only apply to the next deployment: **Deployments → Create deployment → upload the same zip**.

## 3. WHOOP (5 min)

1. <https://developer.whoop.com> → create an app (free).
2. Redirect URL: `https://<your-site>/api/whoop/callback` (Site setup shows it with a copy button).
3. Scopes: offline, read:recovery, read:sleep, read:cycles, read:workout, read:profile, read:body_measurement.
4. Put its Client ID and Client Secret in the two secrets above and upload the zip again.
5. In LOCK IN: **More → WHOOP & Apple Health → Connect WHOOP**. After "WHOOP is connected", go back to
   LOCK IN. It syncs whenever the app opens.

The client secret and WHOOP's tokens stay on Cloudflare; the phone keeps only a random session id.

## 4. Reminder clock (2 min, no keys)

1. **Workers & Pages → Create → Worker** → "Hello World" → **Deploy**.
2. **Edit code** → delete everything → paste `lock-in-reminder-clock.js` → change the `SITE` line to your
   site's address (e.g. `https://lockin.pages.dev`) → **Deploy**.
3. The Worker → **Settings → Triggers → Cron Triggers → Add** → every 5 minutes (`*/5 * * * *`).
4. Open the Worker's own address once: it should say **Reminder clock OK**.

The clock holds no secrets. It calls `/api/push/tick`, which only delivers reminders that are already
due and runs at most once every 4 minutes however often it's called.

## 5. Check and install on your phone

1. On your iPhone, open your site in **Safari** → **More → Site setup** → all six items ready.
2. Share → **Add to Home Screen**. Open LOCK IN from the home screen (notifications on iPhone need
   iOS 16.4+ and the home-screen app).
3. **More → Notifications** → turn reminders on → send a test.

## What works where

| | Needs |
| --- | --- |
| Program, sessions, logging, progress, journal, form check, timer, studio, weather | Nothing: works right after step 1 |
| AI coach | `ANTHROPIC_API_KEY` |
| WHOOP | KV + the two WHOOP secrets |
| Test notification | KV + `nodejs_compat` |
| Timed reminders | KV + `nodejs_compat` + the reminder clock |
| Apple Health | Not possible on the web: needs the App Store / TestFlight app |

If Site setup says **Server: not running**, check the `nodejs_compat` flag and upload the zip again.
If it still fails, deploy from GitHub instead: **Workers & Pages → Create → Import a repository**, root
directory `lock-in`, build command `npm run build:cf`, deploy command `npx wrangler deploy`. That reads
`wrangler.jsonc` (KV, rate limits and its own 5-minute cron, so no reminder clock is needed); then add the
same secrets under the Worker's **Settings → Variables and Secrets**.
