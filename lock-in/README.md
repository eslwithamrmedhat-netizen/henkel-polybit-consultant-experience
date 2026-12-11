# LOCK IN — 16-Week Hybrid Build

A private, offline-first training operating system. Mobile-first PWA (React + TypeScript + Vite + Tailwind v4 + Framer Motion). No account: all data stays on the device (localStorage + IndexedDB for photos). The optional servers (AI coach, web push reminders) get only what those features send, and say so on screen.

> I don't need motivation. I need today's mission.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # program-integrity + domain tests
npm run build      # production build + service worker → dist/
npm run preview    # serve dist/
```

**On your iPhone without an Apple Developer account:** see [`docs/PHONE.md`](docs/PHONE.md) — home-screen app from GitHub Pages, reminders via Calendar, Garmin via a Shortcut.

**Native iOS app** (needs the paid Apple Developer program): see [`docs/IOS.md`](docs/IOS.md).

As a PWA: open the deployed URL in Safari → Share → **Add to Home Screen**. Any static host works (`base: './'`, hash routing).

## Program integrity

`source/block1-pdf.txt` is the text extract of `16-Week-Build-Block-1.pdf`. Every program record in `src/program/block1.ts` carries the **verbatim PDF line** it was built from (`source`), and:

- every `source` string must exist in the PDF text, and
- every structured field (sets × reps, tempo, %, RPE, rest, load cue, notes) must appear inside its own source line.

Both checks run in `npm test` and on the in-app **More → Program Validation** screen (PDF prescription next to app data, per exercise).

## Architecture

```
src/program/    Program → Block → Week → Day → Session → Section → Exercise
  types.ts      data model
  builders.ts   helpers that assign deterministic ids
  block1.ts     Weeks 1–4 (the only loaded block)
  program.ts    registry; Blocks 2–4 are locked placeholders
  validation.ts PDF ↔ data checks
src/domain/     pure logic: schedule & reschedule warnings, readiness, streak,
                consistency, XP/levels, KPIs/PRs, achievements, block review, export
src/store/      zustand store (persisted), IndexedDB photos
src/components/ UI primitives (cards, rings, counters, sheets, sparkline)
src/features/   screens: home, checkin, session player, week/calendar, progress,
                journey, review (re-tests, decision rules, week/block complete), more, dev
```

## AI coach: programs for any sport

**More → AI Coach** (or the AI Coach card on Today). Six short steps: the style (hypertrophy, strength, calisthenics, CrossFit, hybrid, running, combat S&C, sport, fat loss, mobility), the goal and level, days, minutes and weeks, equipment, injuries to work around, then a free prompt to the coach. The result is a full week-by-week program: phases, a deload, progression on every set, warm-ups, conditioning pieces with timers and coaching notes. **Start this program** runs it in the app in place of the 16-week build. Today, Week, Journey, the session player, logging and XP all work the same, and you can switch back any time from **Your programs**.

```
src/coach/
  types.ts      intake answers + the plan the coach writes (blueprint → phases)
  prompt.ts     the coach's system prompt and per-step requests
  schema.ts     JSON schemas for structured outputs
  request.ts    builds every Claude request; vetCoachBody() for the server
  ai.ts         Claude client: blueprint, then one request per phase in parallel
  engine.ts     on-device coach: no network, no key (also the fallback)
  expand.ts     cleans the plan (clamps everything) and expands it into a Program
  library.ts    saved programs, ids, Monday start dates
  files.ts      photos / PDFs / text for the coach: read, shrink, limits, draft storage
  edge.ts       the Netlify Edge Function that holds the API key (streaming route)
  jobs.ts       coach jobs: each request runs in a background function (the main route)
  jobClient.ts  the app side of coach jobs: start a job, check on it until it's done
src/features/coach/  intake, generating, preview and library screens
```

**Who writes the program**, in order:
1. **Your own Anthropic API key** (Your programs → settings). It's stored on the device only and never goes into backups or exports, and calls go straight to Anthropic.
2. **The LOCK IN coach server.** Its URL comes from `VITE_COACH_URL` at build time, or is typed in under settings.
3. **The on-device coach.** It's used when neither is set up, when "Always use the on-device coach" is on, or when Claude can't be reached; the preview then says why.

**Photos and documents.** On the last step you can attach up to 6 files for the coach to assess first: physique photos, InBody or DEXA scans, blood work, physio notes, an old program, or your latest progress photos from the app. Each file gets a one-line note ("front, relaxed", "blood test, May"). Photos are shrunk on the phone to 1568 px JPEGs; PDFs (up to 100 pages) and text files are sent as documents; everything together stays under about 4 MB so a request fits a Netlify function body. The files go only with the blueprint request; the phase requests get the coach's written assessment instead. The preview shows **What your coach saw**: per file, what it found and what it changed in the plan. Files stay in IndexedDB on the phone until you remove them; the program keeps only their names and the assessment. The server (`vetCoachBody` → `vetFileBlocks`) accepts only label + file pairs it can rebuild itself: base64 JPEG/PNG/WebP/GIF images, base64 PDFs and plain text, with size caps. The on-device coach can't read files.

Claude requests use `claude-opus-5-5` with adaptive thinking, structured outputs (JSON schema) and streaming. They also send server-side fallbacks (`server-side-fallback-2026-07-01`, `fallbacks: "default"`): if a request is refused, the API retries it on a fallback model. Everything the model returns is treated as untrusted. `expand.ts` clamps sets, rest, list lengths and week counts so a bad answer can't break the player.

### Hosting on Cloudflare (free plan)

One Worker (`cloudflare/worker.ts`, config in `wrangler.jsonc`) serves the app from `dist/` and the whole API: the coach (`/api/coach`, streamed, with no time limit while the phone listens), `/api/program-link`, web push (`/api/push/*`, plus a cron trigger every 5 minutes) and the agents MCP server. Data lives in one KV namespace. Unknown `/api` paths answer 404, so the app skips coach jobs and streams.

- **Build and deploy:** `npm run build:cf && npx wrangler deploy`. `build:cf` loads the 30 MB heavy pose model from Google's MediaPipe host: it is over Cloudflare's 25 MiB file limit (`public/.assetsignore`).
- **Secrets** (dashboard → Worker → Settings → Variables and Secrets): `ANTHROPIC_API_KEY`. Push needs no setup: without `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` the Worker makes a key pair once and keeps it in KV.
- **CPU:** the free plan allows about 10 ms of CPU per request. The coach cuts file texts out of the raw body before parsing (`cutBlobs` in `src/coach/request.ts`): a 4.5 MB upload costs about 6 ms instead of 52.
- **Survey:** `survey/worker.ts` (config `survey/wrangler.jsonc`, deploy from `survey/`) serves the survey and stores replies in KV. Download them at `/responses.csv?form=workout&key=…` (or `form=coach`) with the secret `SURVEY_EXPORT_KEY`.

### Coach server on Netlify

A full program takes 1–3 minutes to write, and reading an uploaded PDF or photo can take a single request past a minute. Netlify cuts a streamed connection after about 60 s, and a phone that pauses the app drops it too. So each request runs as a **coach job**:

- the app posts the request to `/api/coach-job` and gets an id back;
- a **background function** (`/api/coach-run`, up to 15 minutes) calls Claude and keeps the result in Netlify Blobs;
- the app checks `/api/coach-job/<id>` every 2.5 s, shows the progress, and collects the answer.

A coach server without jobs (an older deploy, or your own proxy) still works: the app streams to its `/v1/messages` instead (`/api/coach`, the Edge Function). Both routes rebuild every request from the coach's own prompt and schemas, so they can only ever write training programs, and both are rate-limited per visitor.

1. Create a Netlify site from this repo with **base directory `lock-in`**. `netlify.toml` builds the app and bundles the edge function (`npm run build:edge`).
2. Site configuration → Environment variables:
   - `ANTHROPIC_API_KEY`: your key (secret; never commit it).
   - `COACH_ALLOWED_ORIGINS` (optional, recommended): comma-separated origins allowed to call it, e.g. `https://you.github.io,capacitor://localhost`. When it's unset, any origin can call the server.
   - `VITE_COACH_URL`: `/api/coach` for the app hosted on the same site, or the full `https://<site>.netlify.app/api/coach` when building the app elsewhere (GitHub Pages, iOS).
3. Deploy. A drag-and-drop deploy doesn't include edge functions, so use a Git-connected site or `netlify deploy --build`.

### Web push (website and home-screen app)

**More → Notifications → Turn on notifications.** Reminders then arrive on Android, desktop browsers and the iPhone home-screen app (iOS 16.4+, added via Share → Add to Home Screen) even when LOCK IN is closed. The iOS app from the App Store build keeps using local notifications and doesn't use this.

How it works: the phone plans its reminders exactly as before (`src/domain/notifications.ts`) and sends the next 7 days of them (time, title, text, screen to open) with its push subscription to `/api/push/sync`, again whenever the plan changes. A scheduled function (`netlify/functions/push-send.mts`, every 5 minutes, so a reminder can be up to 5 minutes late) delivers each one when it's due and marks it sent. **Turn off** deletes everything stored for that browser: the push address and the queued reminders. Sent reminders are dropped, and a subscription is deleted when the browser's push service says it's gone or after 30 days without a sync.

The server only accepts what it can check (`src/push/shared.ts`): up to 60 reminders within 15 days, short plain text, links to app screens only, and subscriptions on the browsers' own push services (Google, Mozilla, Apple, Microsoft), so it can't be used to send requests anywhere else. Records are stored in Netlify Blobs (`lockin-push`) under a hash of the subscription. The API is rate-limited per visitor. The reminder text can include the session names and, on days your watch flags, sleep or recovery numbers; the Notifications screen says so next to the switch.

Setup on Netlify (once):
1. Make a key pair: `npx web-push generate-vapid-keys`.
2. Site configuration → Environment variables: `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (secret; never commit it). Optional: `VAPID_SUBJECT` (`mailto:` or `https://` contact for push services; defaults to the site URL) and `PUSH_ALLOWED_ORIGINS` (falls back to `COACH_ALLOWED_ORIGINS`).
3. Deploy from Git or with `netlify deploy --build`. A drag-and-drop deploy doesn't include functions or the schedule.
4. App built elsewhere (GitHub Pages): set `VITE_PUSH_URL=https://<site>.netlify.app/api/push` at build time and add that app's origin to `PUSH_ALLOWED_ORIGINS`.
5. Open the app → Notifications → Turn on → **Send a test**.

Changing the key pair later means every browser has to turn notifications off and on again.

### AI agents (read-only MCP server)

**More → AI agents → Make my link.** The link is a remote MCP server (Streamable HTTP) that an AI agent can read: today's plan with every exercise, the week, sessions finished in the last 14 days with best sets, morning check-ins and watch/strap numbers, and journal mood (1–5) only if the person turns that on. It never includes name, email, journal writing, photos, notes, body weight, video links or keys (`src/agents/share.ts` picks each field by name; `src/agents/agents.test.ts` checks it). Agents can't change anything.

How it works: the device makes a random 256-bit token, keeps it in its own storage (not in the app state, backups or cloud sync) and uploads a snapshot to `/api/agents/sync` with it as a bearer token at launch, when the app returns to the foreground and after changes (at most every 5 minutes). The server (`src/agents/server.ts`, `netlify/functions/agents.mts`) stores the snapshot in Netlify Blobs (`lockin-agents`) under a SHA-256 of the token. Agents read it at `/api/agents/mcp/<token>` (for agents that only take a URL) or `/api/agents/mcp` with `Authorization: Bearer <token>`. **Turn off** deletes the snapshot and the link stops working; **New link** replaces it. Anyone with the link can read the snapshot, so it is treated as a secret: responses are `no-store` and the function itself doesn't log URLs (the hosting platform's request logs may still record paths). A snapshot that hasn't been updated for 30 days is deleted the next time an agent asks for it. The rate limit (60 requests a minute) is per IP address, so everyone using the same agent vendor shares it.

Tools: `get_today`, `get_week`, `get_recent_training`, `get_recovery`, all marked read-only. No OAuth yet: agents that require OAuth sign-in can't connect.

Setup: nothing beyond deploying with functions. An app built elsewhere (or the iOS build) sets `VITE_AGENTS_URL=https://<site>.netlify.app/api/agents` at build time and adds its origin to `AGENTS_ALLOWED_ORIGINS` (falls back to `COACH_ALLOWED_ORIGINS`).

### App icon and launch screen

One mark (corner brackets locked onto a red point) drives everything:

- `node scripts/make-icons.mjs`: web icons (dark), an Android themed-icon glyph, the iOS icon in light (default), dark and tinted versions that iOS picks from the phone's appearance, and the mark in three layers (`ios/icon-layers/`) for Apple's Icon Composer, if you want a layered Liquid Glass icon (needs Xcode 26 on a Mac).
- `python3 scripts/make-intro.py`: the launch screen in `index.html`, with the wordmark outlined from the app's fonts. The app plays the lock-in animation over it once it has started (`src/intro.ts`; reduced motion just fades).
- `node scripts/make-splash.mjs` then `python3 scripts/shrink-png.py public/splash ios/App/App/Assets.xcassets/Splash.imageset`: day and night launch images rendered from that same screen, for the home-screen web app (11 iPhone sizes) and the native app.

A web app added to the home screen has one icon; only the native app switches with light, dark and tinted.

## Form check: film a set, get a rep-by-rep report

**More → Form Check**, or **CHECK FORM** on an exercise in the session player. Pick the lift, film the set from the side (or upload a clip), and the phone runs a 33-point body-pose model on every frame. You get reps, bar speed per rep, speed loss across the set, an estimate of reps in reserve, a grade per rep for each technique check, a written assessment, pro tips for the lift and a printable report (about 3 A4 pages for a full set with coach notes). While it runs, the skeleton, joint angles and bar path are drawn live over the video. On the report, a replay shows the same overlay with rep, phase (drive / lower / hold) and bar speed.

```
src/form/
  pose.ts       MediaPipe PoseLandmarker (VIDEO mode, GPU → CPU), frame-accurate seeking,
                auto-switch to the faster model on slow phones, stills for the report
  analyze.ts    filtering (zero-phase Butterworth), rep detection, metre scale from body
                proportions, bar speed, speed loss, reps in reserve, technique checks
  exercises.ts  per-lift checks, which camera view each check needs, filming tips
  assess.ts     plain-language assessment from the numbers
  proTips.ts    expert cues per lift
  hud.ts        live and replay overlay drawing
  history.ts    last 30 checks in IndexedDB (no video)
  synthetic.ts  simulated squats / deadlifts / push-ups with known answers (tests)
src/features/form/  picker, filming, report, replay
```

**Accuracy.** Measured against simulated lifts with known answers (`form.test.ts`): rep count, bottom position, bar speed within 10%, speed loss within 5 points, and a fault on a chosen rep caught on that rep only. A check that the camera angle can't see (for example knee caving when filmed from the side) is marked *not measured*, never guessed. Reps cut off at the start or end of the clip are dropped and the report says so. This hasn't yet been checked against a velocity device on real lifts. Back squat, front squat, deadlift and push-up are tested; other lifts show a warning.

**Privacy.** The video never leaves the phone and isn't stored: only the numbers, the pose points and up to 4 small stills are saved. The replay over the video lasts while the app stays open; after that it shows the skeleton only. **Get coach notes** is a separate tap that says what it sends: the measurements and up to 4 stills go to Claude (your own key or the coach server; same routing as the AI coach). The server accepts only the form-check prompt with labelled JPEG stills (`vetStillBlocks`).

**Model files.** `npm run build` (and `npm run dev`) first runs `scripts/fetch-pose-model.mjs`, which copies the MediaPipe wasm out of `node_modules` and downloads the pose models from Google's model storage into `public/mediapipe/` (gitignored, about 55 MB including the 30 MB accurate and 9 MB fast models). The web app downloads them the first time someone opens Form Check, then the service worker caches them (`lockin-pose-model`), so later checks work offline. The iOS app bundles them, which adds about 55 MB to the download. The single-file build (`build:artifact`) leaves Form Check out.

### Adding Blocks 2–4

In the app: **More → Import program PDF**. The PDF is parsed on-device (`src/import/`), every session is shown side by side with the PDF, and nothing goes live until you activate it. Unplaced lines are listed, never dropped. `src/import/parseBlock.test.ts` proves the importer reproduces the hand-verified Block 1 field by field from the original PDF.

## Rules the app enforces

- XP only for planned work (+100 lift, +75 night, +125 Saturday, +25 readiness, +25 warm-up/rehab, +150 per Week-4 re-test). XP is derived from logs, never stored.
- **Plan adherence streak**: rest days and recovery chosen on a RED/concern day keep it; only a missed planned session breaks it.
- Stop rules (quad > 3/10, shoulder/HSW > 2/10) fire in-session; the HSW rule persists until the Week-4 re-test.
- Block 2 is never generated. The Block Review exports a report for a coach.

## Developer tools

More → Settings → *Developer tools* enables time travel (preview any day / week, e.g. Week 4 deload mode).
