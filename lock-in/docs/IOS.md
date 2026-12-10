# LOCK IN on iPhone — setup (no Mac needed)

The iOS app is this same app wrapped natively with Capacitor, plus:

- **Apple Health** (read-only): resting HR, HRV, sleep, workouts, body mass. This is how your **Garmin Instinct** data arrives.
- **WHOOP** (official developer API): recovery %, HRV (RMSSD), resting HR, sleep performance, strain.
- Native haptics, durable on-device storage, PDF import for Blocks 2–4.

Builds run on GitHub's macOS machines (`.github/workflows/lock-in-ios.yml`) and land in **TestFlight**, which installs the app on your iPhone.

## 1 · Apple Developer account (one-time, $99/yr)

1. Enrol at developer.apple.com/programs.
2. **Certificates, IDs & Profiles → Identifiers → +** → App IDs → App.
   - Bundle ID (explicit), e.g. `com.yourname.lockin`.
   - Capabilities: tick **HealthKit**. Save.
3. **App Store Connect → Apps → + → New App**: platform iOS, name `LOCK IN` (or any free name), pick the bundle ID above, SKU anything.
4. **App Store Connect → Users and Access → Integrations → App Store Connect API → +**: name `github`, access **Admin**. Download the `.p8` file (only downloadable once). Note the **Key ID** and the **Issuer ID** shown at the top.
5. Your **Team ID**: developer.apple.com → Membership details.

## 2 · GitHub repository settings (one-time)

Repository → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| Variable | `IOS_BUNDLE_ID` | the bundle ID from step 1.2 |
| Variable | `APPLE_TEAM_ID` | your 10-character Team ID |
| Secret | `ASC_KEY_ID` | API Key ID |
| Secret | `ASC_ISSUER_ID` | Issuer ID |
| Secret | `ASC_KEY_P8_BASE64` | the `.p8` file, base64-encoded (macOS/Linux: `base64 -i AuthKey_XXXX.p8`; Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("AuthKey_XXXX.p8"))`) |

## 3 · Build → TestFlight

Actions → **LOCK IN iOS** → **Run workflow** (testflight ✓). About 15–25 minutes later, plus Apple's processing, the build appears in App Store Connect → TestFlight. Add yourself as an **internal tester**, install **TestFlight** on your iPhone, and install LOCK IN from there. Builds can be refreshed the same way any time.

Every push that touches `lock-in/` also runs an unsigned **build-check** (no secrets needed) so broken native code is caught early.

> macOS runners use 10× GitHub Actions minutes on private repos (free plan: 2,000 min/month ≈ 200 macOS minutes).

## 4 · Garmin Instinct → Apple Health

Garmin Connect app → **More → Settings → Connected Apps → Apple Health** → on, allow all categories. Then in LOCK IN → More → **WHOOP & Apple Health → Connect Apple Health** and allow the categories. If a category is missing later: iPhone Settings → Health → Data Access & Devices → LOCK IN.

What arrives from Garmin via Apple Health: resting HR, sleep (with stages on recent Garmin Connect versions), workouts. HRV is generally **not** shared by Garmin to Apple Health.

## 5 · WHOOP

1. developer.whoop.com → sign in with your WHOOP account → create an app.
   - Redirect URL: `lockin://whoop`
   - Scopes: read:recovery, read:sleep, read:cycles, read:workout, read:profile, read:body_measurement (+ offline).
2. In LOCK IN → More → **WHOOP & Apple Health**: paste the Client ID and Client Secret → **Sign in with WHOOP**.

Note: WHOOP's docs recommend keeping the client secret on a server. LOCK IN stores it only on your phone (never in exports or the repo) because it is a single-user personal app with no backend. If you ever distribute the app to others, move the token exchange to a small server.

## Reminders & notifications

More → **Notifications** (turn on once; iOS asks for permission). All local — nothing is sent to a server.

- **Morning mission** (07:00): today’s sessions and a check-in nudge, with one affirmation line.
- **Session time** (17:30) and **night session** (19:30): the first move of the session; tapping opens it.
- **Evening check** (21:00): only if today’s session isn’t logged — log it, move it, or choose recovery.
- **Program follow-ups**: the readings the PDF asks for — the overhead re-test morning score, quad tightness tonight / 24 h / 48 h, shoulder soreness after handstand walks, calves & achilles after Jerry.
- **Sunday progress**: sessions done, consistency, PRs, and what next week is.
- **Rest-day note**: off by default.
- **Sleep & recovery** (WHOOP, or Apple Health, which is how Garmin data arrives): on by default once a device is connected.
  - **Go-steady day.** When today's numbers flag the day (WHOOP recovery under 67%, resting HR 7+ above your 7-day baseline, or under 6 h sleep), today's mission and session reminders start with the reason and "Go steady: do the session at the planned effort, no chasing numbers today". On a clearly good day they say "green light" instead. A device can make a day more careful but never turns it into a rest day; that's your call in the check-in.
  - **Wind down.** After under 6.5 h sleep, or a 3-night average under 7 h, you get a reminder 30 minutes before your lights-out time (22:30 by default, adjustable).
  - **Sync nudge.** If a connected watch has sent nothing for 2+ days, the next morning you're asked to open WHOOP / Garmin Connect so it syncs.
  - **When this updates.** These use the latest data LOCK IN has pulled. Pulls happen when the app opens and every time you return to it. The app doesn't read your watch while it's closed. Reading in the background would need HealthKit background delivery in the native plugin, or WHOOP webhooks to a server with push notifications. Neither is built yet.

Times and types are adjustable, affirmations can be switched off, and reminders re-plan every time you log something — so a reminder disappears as soon as its job is done. The web version shows the same follow-ups as cards on the Today screen.

## Kickboxing & football

The check-in asks “Kickboxing or football today?” (More → Settings → Other sports: turn sports on/off and pick your usual days). If your Garmin recorded it, LOCK IN offers to add it with the watch’s calories. For each session it calculates:

- **Load** — minutes × RPE (session-RPE, arbitrary units), shown weekly next to the program’s load on Progress.
- **Extra energy** — the watch’s calories, or an estimate from MET values (Compendium of Physical Activities) × your body weight × time; plus the carbs to add. Maintenance includes it: eat more, not less.
- **Guidance** from the program’s own rules: lower days get “a clean night’s recovery”, deload week, re-test days, shoulder rules. Guidance only — the prescription never changes.
- **Tomorrow’s readiness** — a hard session (or a day 1.5× your usual load) can lower GREEN to YELLOW, never RED.

Extra sport earns no XP and doesn’t affect streak or consistency.

## How device data is used

- Shown on the home screen and in the daily check-in.
- Devices can lower your readiness from **GREEN → YELLOW** (WHOOP recovery not green, resting HR 7+ above your 7-day baseline, or under 6 h sleep). They never set **RED** — recovery priority stays your decision.
- Body mass from Apple Health pre-fills the check-in.
- No XP, streak or consistency rule depends on device data.

## Local development

```bash
npm install
npm run build && npx cap sync ios   # copies the web build into ios/App/App/public
```
Native code: `ios/App` (Xcode project) and `native/lockin-health` (Apple Health plugin, Swift).
