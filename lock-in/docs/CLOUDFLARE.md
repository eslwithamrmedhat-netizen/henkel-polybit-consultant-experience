# LOCK IN on Cloudflare: one setup, everything included

LOCK IN deploys as one Cloudflare Worker, built straight from GitHub. The repo's `wrangler.jsonc` sets up
everything by itself: the app, its server, the storage (KV), the `nodejs_compat` flag and the 5-minute
reminder schedule. The only things you type are your keys. About 10 minutes, all in the browser.

## 1. Create it (5 min)

1. <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Import a repository**.
2. Connect GitHub if asked, and pick **henkel-polybit-consultant-experience**.
3. Fill in:

   | Field | Value |
   | --- | --- |
   | Project name | `lockin` (your site becomes `https://lockin.<your-name>.workers.dev`) |
   | Branch (if shown) | `claude/lock-in-training-app-k8rhic` |
   | Build command | leave empty |
   | Deploy command | `npx wrangler deploy` |
   | Root directory / Path (under Advanced) | `lock-in` |

4. **Create and deploy**. The first build takes a few minutes.

If the form had no Branch field: open the Worker → **Settings → Build → Branch control** → set the
production branch to `claude/lock-in-training-app-k8rhic` → then **Deployments → Retry / Deploy**.
(The repository's default branch doesn't contain LOCK IN, so this matters.)

## 2. Add your keys (3 min)

The Worker → **Settings → Variables and Secrets → Add**, type **Secret** (they apply straight away):

| Name | Where to get it | Turns on |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys | The AI coach |
| `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | developer.whoop.com → create a free app | WHOOP |

For the WHOOP app, use the redirect URL `https://<your-site>/api/whoop/callback` (the app shows it, with a
copy button, under More → Site setup). Scopes: offline, read:recovery, read:sleep, read:cycles,
read:workout, read:profile, read:body_measurement. You can skip WHOOP and add it later.

## 3. Check it and put it on your iPhone (2 min)

1. Open your site in **Safari** → **More → Site setup**. Everything should be ready. The reminder
   clock turns ready within 5 minutes of the first deploy.
2. Share → **Add to Home Screen**, then open LOCK IN from the home screen.
3. **More → Notifications** → turn reminders on → send a test (iPhone needs iOS 16.4+).
4. **More → WHOOP & Apple Health → Connect WHOOP**, if you added the WHOOP keys.

New versions deploy by themselves whenever the branch is updated.

## What it includes

Program, sessions, logging, progress, journal, form check, timer, studio, weather, AI coach, WHOOP,
notifications and timed reminders, offline use, and the LOCK IN home-screen icon. Not possible on the web:
Apple Health, which needs the App Store / TestFlight app.

---

## Alternative: upload a zip to Cloudflare Pages

Only if you can't use GitHub. It needs more manual steps, because Pages can't read `wrangler.jsonc`.

1. `npm run build:cf-pages` → `lock-in-cloudflare.zip` and `lock-in-reminder-clock.js`.
2. **Workers & Pages → Create → Pages → Upload assets** → upload the zip.
3. Project **Settings**: Runtime → Compatibility flags → `nodejs_compat`. Bindings → KV namespace named
   `KV`. Variables and Secrets → the same secrets as above. Then **upload the zip again** (Pages
   settings apply only to the next upload).
4. Timed reminders: Pages has no schedule, so create a second Worker (**Create → Worker → Hello World →
   Edit code**), paste `lock-in-reminder-clock.js` with your site's address in `SITE`, deploy, and add a
   Cron Trigger every 5 minutes (`*/5 * * * *`).

More → Site setup gives the right instructions for whichever way you set it up. The WHOOP redirect URL
follows the site's address, so update it in your WHOOP app if you move from one setup to the other.
