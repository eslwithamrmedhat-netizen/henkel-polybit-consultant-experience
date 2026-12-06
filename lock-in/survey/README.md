# LOCK IN: UAE survey on Netlify

A one-page survey styled like the app (same colours, fonts and buttons), with answers collected by **Netlify Forms**.
Questions live in `questions.mjs`; `node survey/build.mjs` regenerates `site/`. The built site is committed, so Netlify needs no build step.

## Deploy, option A: drag and drop (fastest)
1. Log in at **app.netlify.com** → **Add new site → Deploy manually**, and drop the `site` folder (or the `lockin-survey-site.zip`, unzipped).
2. In the new site go to **Site configuration → Forms** and click **Enable form detection**.
3. Go to **Deploys** and drop the folder again. Netlify only finds forms on deploys made *after* detection is on.
4. Open the site, submit one test response, and check **Forms → lockin-survey**. Delete the test row.

## Deploy, option B: from GitHub (auto-updates on every push)
1. **Add new site → Import an existing project → GitHub** → pick this repo.
2. Branch: `claude/lock-in-training-app-k8rhic` (or `main` once merged). **Base directory:** `lock-in/survey`. Leave the build command empty; publish directory is read from `netlify.toml` (`site`).
3. Enable form detection (Site configuration → Forms), then **Deploys → Trigger deploy**.

## After deploying
- **Rename the site:** Site configuration → Change site name, e.g. `lockin-uae.netlify.app`.
- **Link previews:** rebuild with `SITE_URL=https://<your-site>.netlify.app node survey/build.mjs` to add the preview image tag. That needs an `og.png` in `site/`.
- **Get notified:** Forms → Form notifications → email on each submission.
- **Export:** Forms → lockin-survey → Download as CSV. Each tick-all question is one column with answers joined by ` | `. The grid is one column per row (`useful_plan`, `useful_matching`, …).
- **Limits:** check your Netlify plan's monthly form-submission allowance before you push the link widely. The classic free plan allowed 100 a month. Spam is filtered by the honeypot field and Netlify's spam filter.

## What's in it
48 questions across About you, Your training, Staying consistent, Meeting people, Apps & spend, Coaches and Get invited.
Coaches branch to their own section and can opt into the athlete questions. Required answers are checked before moving on.
See `../research/form/README.md` for the sampling plan and go/no-go thresholds.
