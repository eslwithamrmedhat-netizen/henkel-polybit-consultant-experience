# LOCK IN on Cloudflare Pages (upload a folder)

`npm run build:cf-pages` makes `dist-cf/` and `lock-in-cloudflare.zip`: the whole app plus its server
(`_worker.js`, Pages "advanced mode"), ready to upload in the Cloudflare dashboard. No command line needed.

## 1. Create the site

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Name the project (for example `lockin`; the site becomes `https://lockin.pages.dev`).
3. Upload `lock-in-cloudflare.zip` (or drag the `dist-cf` folder) → **Deploy site**.

## 2. Settings (once), then upload again

In the project → **Settings**:

| Where | Add | Why |
| --- | --- | --- |
| Runtime → Compatibility flags | `nodejs_compat` (Production) | The reminder sender needs it. |
| Runtime → Compatibility date | `2026-11-01` or later | |
| Bindings → KV namespace | Variable name `KV`, a new namespace (e.g. `lockin-kv`) | Reminders, AI-agent links, WHOOP sign-ins. |
| Variables and Secrets (Secret) | `ANTHROPIC_API_KEY` | The AI coach: reading uploaded programs, writing programs. |
| Variables and Secrets (Secret) | `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | WHOOP sign-in (step 3). |

Settings apply to the next deployment: **Deployments** → **Create deployment** → upload the same zip again.

## 3. WHOOP

1. <https://developer.whoop.com> → create an app (free).
2. Redirect URL: `https://<your-site>/api/whoop/callback` (e.g. `https://lockin.pages.dev/api/whoop/callback`).
3. Scopes: offline, read:recovery, read:sleep, read:cycles, read:workout, read:profile, read:body_measurement.
4. Copy its Client ID and Client Secret into the two secrets above, and upload again.
5. In LOCK IN: **More → Devices → Connect WHOOP**. WHOOP opens; after "WHOOP is connected", go back to
   LOCK IN. It syncs every time the app opens.

The client secret and WHOOP's tokens stay on Cloudflare; the phone keeps only a random session id.

## 4. Check it

Open `https://<your-site>/api/whoop/status?sid=x` in Safari. A short line of text starting with
`{"configured":` means the server is running (`true` once the WHOOP keys are in). If you see the app or a
"not found" page instead, the upload was served as plain files only; use the GitHub route below.

## What works where

- Everything on the phone (program, sessions, logging, progress, journal, form check, studio): works with no settings.
- AI coach (upload a PDF/photo, write a program): needs `ANTHROPIC_API_KEY`.
- WHOOP sign-in: needs the KV binding and the two WHOOP secrets.
- Reminders: subscribing and the test notification work. **Timed reminders need a cron trigger, which
  Pages doesn't have.** For those, deploy the same code as a Worker from GitHub instead
  (Workers & Pages → Create → Import a repository → root `lock-in`, build `npm run build:cf`,
  deploy `npx wrangler deploy`), which reads `wrangler.jsonc` (KV, rate limits, the 5-minute cron).
- Weather: from Open-Meteo, straight from the phone; no setting.
