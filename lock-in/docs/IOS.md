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
