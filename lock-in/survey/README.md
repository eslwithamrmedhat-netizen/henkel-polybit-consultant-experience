# LOCK IN: UAE survey on Netlify

Two short surveys in the app's colours but with no app branding: a start page asks "I play or train" or "I coach" and sends people to `workout.html` or `coach.html`. **Netlify Forms** collects them as two separate forms, `workout` and `coach`.
Questions live in `questions.mjs`; `node survey/build.mjs` regenerates `site/`. The built site is committed, so Netlify needs no build step.

## Deploy, option A: drag and drop (fastest)
1. Log in at **app.netlify.com** → **Add new site → Deploy manually**, and drop the `site` folder (or the `uae-moves-survey-site.zip`, unzipped).
2. In the new site go to **Site configuration → Forms** and click **Enable form detection**.
3. Go to **Deploys** and drop the folder again. Netlify only finds forms on deploys made *after* detection is on.
4. Open the site, submit one test response to each form, and check **Forms → workout** and **Forms → coach**. Delete the test rows.
   The thank-you screen only appears once Netlify has accepted the reply. If saving fails (for example, form detection is off), people see "Try again" instead.

## Deploy, option B: from GitHub (auto-updates on every push)
1. **Add new site → Import an existing project → GitHub** → pick this repo.
2. Branch: `claude/lock-in-training-app-k8rhic` (or `main` once merged). **Base directory:** `lock-in/survey`. Leave the build command empty; publish directory is read from `netlify.toml` (`site`).
3. Enable form detection (Site configuration → Forms), then **Deploys → Trigger deploy**.

## After deploying
- **Rename the site:** Site configuration → Change site name, e.g. `uae-moves.netlify.app`. Keep the app's name out of the address so the survey stays neutral.
- **Get notified:** Forms → Form notifications → email on each submission.
- **Export:** Forms → workout / coach → Download as CSV. Each tick-all question is one column with answers joined by ` | `.
- **Limits:** check your Netlify plan's monthly form-submission allowance before you push the link widely. The classic free plan allowed 100 a month. Spam is filtered by the honeypot field and Netlify's spam filter.

## What's in it
"How the UAE moves": a neutral, game-like survey. Nothing on the site names or describes an app, and the icon is a plain red dot.

- **Players form (`workout`):** 17 screens, about 3 minutes. Any sport or activity counts, from padel to cricket, running and the gym. It opens with the person's first name, used on screen only and never submitted. Single-choice screens move on by themselves once answered. Scenario questions ("6am in August, 34°C…") measure discipline and openness to new people. A "coach in your pocket" scenario, a pick-2 list of what it should handle, and a monthly price question test demand for an AI fitness assistant without naming a product.
- **Coach form (`coach`):** 10 screens, about 2 minutes.
- **Where people live:** screen 2 asks "Where do you live?" (UAE, Saudi Arabia, Egypt, Another Gulf country, Europe, Somewhere else) → `country`. Outside the UAE the emirate and years-in-UAE questions are replaced by an optional city, prices show in SAR, EGP, € or $, and the weather scenarios and the community-session question adapt. Saved prices keep their currency (for example `Up to 100 EGP`).
- **Start page:** a "Which one are you?" teaser with the type names, and the line "Early finishers get the first invites."
- **Ending:** a confetti reveal, then "Thank you, {name}" and a personal line based on their answers (The Machine, The Explorer, The Lone Wolf…). The type also goes into the `type` column.
- **Waitlist (invite-only), inside the survey:** the last card asks "Want in early?" (`waitlist` / `c_waitlist` = "Yes, add me to the waitlist" or "Not now"). A Yes needs a WhatsApp or Instagram in the contact box before they can finish. The ending then shows "You're on the waitlist. People who bring friends get invited first", so do invite referrers first. Your waitlist is the export filtered on that column.
- **Sharing:** Instagram, WhatsApp and Copy link. Instagram makes a 1080×1920 story image of their type card; on phones it opens the share sheet (pick Instagram Stories), elsewhere it downloads the image. The link is copied too, so it can go on a link sticker.
- **Referral tracking:** every person gets a 6-character `code`, and their share links carry `?ref=<code>`. Whoever opens that link has it saved in the `ref` column of their survey row. You can make your own links too: `…/?ref=padel-club` or `…/?ref=insta-bio` (letters, numbers, `-` and `_`).
- Taps give a tiny vibration on Android phones.

Required answers are checked before moving on. The survey asks about habits and people but never mentions matching or any product.
See `../research/form/README.md` for the sampling plan and the go/no-go thresholds mapped to these columns.

## Languages
English, Arabic, Urdu, Hindi, Russian, French and Spanish. Arabic and Urdu run right-to-left. People pick a language from the buttons on the start page or the menu in the top bar. The site also follows the phone's language, remembers the choice, and keeps it across pages via `?lang=`. For example, share `…/?lang=ur` in Pakistani community groups or `…/?lang=hi` in Indian ones.

- **Results stay in English whatever language people use,** so each question stays one column in the export. The `lang` column shows which language they used.
- **Translations** live in `i18n/<lang>.json`, keyed by the exact English text. After changing wording in `questions.mjs` or `strings.mjs`:
  1. Run `node extract.mjs`.
  2. Add the new strings to each language file.
  3. Run `node build.mjs`. It warns about anything missing, which then shows in English.
- **To add a language,** add it to `LANGS` in `strings.mjs` (and to `RTL` if it runs right-to-left), then create `i18n/<code>.json`. Arabic and Devanagari fonts are bundled in `fonts/` (Noto Sans, OFL licence).
- **Native-speaker check:** the translations were machine-drafted. Have a native speaker read Arabic and Urdu before you share widely.
