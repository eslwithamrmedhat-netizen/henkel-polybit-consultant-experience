# LOCK IN: UAE survey on Netlify

Two short surveys styled like the app: a start page asks "I work out" or "I coach" and sends people to `workout.html` or `coach.html`. **Netlify Forms** collects them as two separate forms, `workout` and `coach`.
Questions live in `questions.mjs`; `node survey/build.mjs` regenerates `site/`. The built site is committed, so Netlify needs no build step.

## Deploy, option A: drag and drop (fastest)
1. Log in at **app.netlify.com** → **Add new site → Deploy manually**, and drop the `site` folder (or the `lockin-survey-site.zip`, unzipped).
2. In the new site go to **Site configuration → Forms** and click **Enable form detection**.
3. Go to **Deploys** and drop the folder again. Netlify only finds forms on deploys made *after* detection is on.
4. Open the site, submit one test response, and check **Forms → workout** (and **coach**). Delete the test row.

## Deploy, option B: from GitHub (auto-updates on every push)
1. **Add new site → Import an existing project → GitHub** → pick this repo.
2. Branch: `claude/lock-in-training-app-k8rhic` (or `main` once merged). **Base directory:** `lock-in/survey`. Leave the build command empty; publish directory is read from `netlify.toml` (`site`).
3. Enable form detection (Site configuration → Forms), then **Deploys → Trigger deploy**.

## After deploying
- **Rename the site:** Site configuration → Change site name, e.g. `lockin-uae.netlify.app`.
- **Link previews:** rebuild with `SITE_URL=https://<your-site>.netlify.app node survey/build.mjs` to add the preview image tag. That needs an `og.png` in `site/`.
- **Get notified:** Forms → Form notifications → email on each submission.
- **Export:** Forms → workout / coach → Download as CSV. Each tick-all question is one column with answers joined by ` | `. The grid is one column per row (`useful_plan`, `useful_matching`, …).
- **Limits:** check your Netlify plan's monthly form-submission allowance before you push the link widely. The classic free plan allowed 100 a month. Spam is filtered by the honeypot field and Netlify's spam filter.

## What's in it
- **Workout form:** 38 questions in 6 steps (About you, How you train, Falling off, Training with people, Apps and money, Last thing).
- **Coach form:** 20 questions in 4 steps (About you, Your clients, Money, Last thing).
Required answers are checked before moving on. Each thank-you screen links to the other form.
See `../research/form/README.md` for the sampling plan and go/no-go thresholds.

The wording is neutral on purpose: the survey asks how people train, stay consistent and meet others, without describing any app, so answers aren't steered by a pitch.

## Languages
English, Arabic (right-to-left), Hindi and Russian. People pick a language from the pills on the start page or the menu in the form's top bar. The site also follows the phone's language, remembers the choice, and keeps it across pages via `?lang=ar` (useful for links: `…/?lang=ar` for Arabic-speaking groups).

- **Results stay in English whatever the reader's language**, so each question stays one column in the export. The `lang` column shows which language they used.
- Translations live in `i18n/<lang>.json`, keyed by the exact English text. After changing wording in `questions.mjs` or `strings.mjs`:
  1. Run `node extract.mjs` to refresh `i18n/en.json`.
  2. Add the new strings to each language file.
  3. Run `node build.mjs`. It warns about anything missing, which then shows in English.
- To add a language, add it to `LANGS` in `strings.mjs` and create `i18n/<code>.json`. Arabic and Devanagari fonts are bundled in `fonts/` (Noto Sans, OFL licence).
- The translations were machine-drafted. A native speaker should give Arabic a quick read before you share it widely.
