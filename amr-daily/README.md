# Yawmi

> The app is called **Yawmi** (يومي on an Arabic-language iPhone) on your Home Screen, in Siri, Shortcuts, widgets and the share sheet. Internal
> identifiers keep the original `AmrDaily` names (Xcode project, targets, bundle ID suffix `.amrdaily`,
> App Group and the `amrdaily://` link scheme), so builds, links and stored data stay compatible.

A native iPhone app for one person's working day: what to do now, a capture that never loses a thought,
planning that respects travel and buffers, training that fits the gap, and a review that shows what
actually happened. Everything runs on the iPhone. There is no account, server, subscription, analytics
or cloud AI, and none is needed for any core feature.

This folder is self-contained. The rest of the repository (a separate web build) is untouched.

```
amr-daily/
  project.yml                  XcodeGen spec → AmrDaily.xcodeproj (generated, not committed)
  Config/Base.xcconfig         shared settings; your values go in Config/Local.xcconfig (git-ignored)
  Packages/AmrDailyCore/       all rules, engines, store and automations (Foundation only, tested on Linux and macOS)
  App/AmrDaily/                SwiftUI app: Today, Capture, Ideas, Training, Review, Meeting, Money, Settings
  App/Shared/                  App Group, widget store, intake queue, intents shared with extensions
  App/Widgets/                 Home and Lock Screen widgets, focus Live Activity, iOS 18 controls
  App/Share/                   Share extension ("Share to Yawmi")
  App/AppTests, App/UITests    host-app unit tests and demo UI tour with screenshots
  backend/whoop-token-proxy/   what a WHOOP token service would need (not built, nothing deployed)
  docs/AUTOMATIONS.md          generated reference for A01–A32, including Shortcuts recipes
  docs/STATUS.md               one row per F and A identifier: location, test, result, device checks
  scripts/                     test and asset helpers
```

## Status at a glance

Each line below says exactly what has been proven, and where it was proven.

| Layer | State |
| --- | --- |
| Code written | All 10 capabilities (F01–F10) and all 32 automations (A01–A32), app, widgets, Live Activity, controls, share extension, App Intents |
| Core tests (Linux, Swift 6.2) | **92 tests pass** (`scripts/test-core.sh`) |
| Core tests (macOS runner, Xcode 16.4) | **92 tests pass** |
| App build + unit + UI tests (iOS Simulator, GitHub macOS runner) | **Build succeeds** for the app and all extensions (unsigned). **8 of 8 app unit tests and 6 of 6 UI tests pass** on an iPhone 16 Pro Max simulator (iOS 26.2). Details and simulator screenshots: `docs/STATUS.md` |
| Verified on a physical iPhone | **Not yet.** Needs your device and Apple ID. Device checks are listed per row in `docs/STATUS.md` |
| External accounts | Not connected. Work email and Gmail stay off until you add your own client ID. WHOOP stays off: it needs a confidential token service |

## Install on your iPhone

You need a Mac with **Xcode 16.4 or newer** (iOS 18 SDK), an iPhone on **iOS 17 or newer**, a USB cable or the
same Wi-Fi network, and an Apple ID. A paid Apple Developer membership is not required to run your own
build; with a free Apple ID, Xcode-signed apps expire after a few days and must be re-run from Xcode.

1. **Get the code** on your Mac:
   ```sh
   git clone <this repository> && cd <repository>/amr-daily
   git checkout claude/dazzling-dijkstra-g9b897
   ```
2. **Install XcodeGen** (generates the Xcode project from `project.yml`):
   ```sh
   brew install xcodegen
   ```
3. **Set your bundle prefix and team.** Copy the example and edit it:
   ```sh
   cp Config/Local.xcconfig.example Config/Local.xcconfig
   ```
   - `AMR_BUNDLE_PREFIX`: something unique to you, for example `com.yourname`. The app becomes
     `com.yourname.amrdaily`, the App Group `group.com.yourname.amrdaily`.
   - `DEVELOPMENT_TEAM`: your Team ID. In Xcode go to Settings › Accounts, add your Apple ID and select
     the team. The ID is the 10-character code shown for it.
   - If Xcode says HealthKit is not available for your team, set
     `AMR_APP_ENTITLEMENTS = App/AmrDaily/AmrDaily-NoHealthKit.entitlements`. Apple Health then shows
     as unavailable and everything else keeps working.
4. **Generate and open the project:**
   ```sh
   xcodegen generate
   open AmrDaily.xcodeproj
   ```
5. **Signing.** Select the *AmrDaily* project › each target (AmrDaily, AmrDailyWidgets, AmrDailyShare) ›
   Signing & Capabilities. "Automatically manage signing" is on and the team comes from your xcconfig.
   Xcode registers the App Group `group.<prefix>.amrdaily` for all three targets the first time you build.
   If it asks, click the App Group's refresh or "+" to register it.
6. **Prepare the iPhone.** Connect it and tap *Trust*. On iOS 16 and later, turn on
   Settings › Privacy & Security › **Developer Mode**, then restart when asked.
7. **Run.** Choose your iPhone as the run destination and press ⌘R. The first time, iOS may block the app.
   Allow it in Settings › General › VPN & Device Management › your Apple ID › Trust.
8. **First launch.** The app opens on Today with your own (empty) profile. To look around with sample
   data, open Settings (the "AM" button) › Profiles and demo › Demo. The demo uses a separate store and a
   clock that starts on a sample weekday at 09:10. It never touches Calendar, Reminders, Health, WHOOP,
   email or your real ledger.

To update later, pull the latest code, run `xcodegen generate` again, then press ⌘R. Your data lives in the
App Group container on the phone and survives reinstalls from Xcode. Deleting the app deletes it, so
export a backup first (Settings › Data and backup).

### Run on the Simulator instead

```sh
xcodegen generate
xcodebuild -project AmrDaily.xcodeproj -scheme AmrDaily -destination 'platform=iOS Simulator,name=iPhone 16 Pro' CODE_SIGNING_ALLOWED=NO build
```
Or press ⌘R in Xcode with a simulator selected. Pass `-uiTestDemo` as a launch argument (Scheme › Run ›
Arguments) to start in a freshly reset demo with a frozen clock.

## Permissions and integrations

Every permission is asked for in context, from Settings › Connections, never at first launch.
Declining any of them leaves the dashboard, notes, timers, routines, planning, records and review working.

| Integration | What it does | How to turn it on | Automatic vs manual |
| --- | --- | --- | --- |
| Notifications | Morning brief, replan, close day, meeting heads-up, leave times, focus checkpoints. Quiet hours apply; only hard deadlines you mark can break through | Connections › Notifications › Connect, or Settings › Notifications | Scheduled locally from current records (at most 60 pending), refreshed whenever data changes |
| Calendar | Reads events into My day; checks conflicts before you accept. Writes **only** when you tap "Also add to Calendar" in a schedule preview | Connections › Calendar | Refresh on open, pull to refresh, background refresh when iOS allows |
| Reminders | Reads reminders that are due soon. Apple Reminders keeps its own alerts (no duplicate) | Connections › Reminders | As above |
| Apple Health | Reads workouts, sleep and steps. Never writes | Connections › Apple Health (needs the HealthKit entitlement) | Imported workouts are matched to planned sessions; uncertain matches wait for your review (A24) |
| Speech input | On-device dictation in English or Arabic where supported. Typing always works; the text is saved even if recognition fails | Tap the mic in Capture or Debrief; iOS asks for microphone and speech access | Manual |
| Travel time | Live travel estimate to the next place while the app is open; otherwise your saved buffers | Settings › Time and places › Travel time | Only while the app is in use |
| Share extension | Share text, links and images into your inbox from any app | Share sheet › More › Yawmi (enable it once) | Manual. Shared content is stored as content, never treated as instructions |
| Work email (Microsoft) / Gmail | Reads flagged or starred message **subjects** to propose follow-ups (A30). Never sends, moves or labels mail | Off by default. See "Provider sign-in" | Proposals only; you confirm each one |
| WHOOP | Recovery and workouts | **Off.** WHOOP's OAuth needs a confidential client secret, which must not ship in an app. See `backend/whoop-token-proxy/README.md` | — |

### Provider sign-in (optional)

Microsoft Graph and Gmail use the OAuth 2.0 authorization-code flow with PKCE as **public clients**, so no
client secret is involved. Tokens are stored in the Keychain on this device only.
- Register your own app with the provider and allow a mobile redirect:
  - Microsoft: redirect `msauth.<your bundle id>://auth`, delegated permissions `Mail.Read` and `offline_access`.
  - Google: an iOS OAuth client for your bundle id. Its redirect is `com.googleusercontent.apps.<client id prefix>:/oauth2redirect`. Scope `gmail.metadata`.
- Put the client IDs in `Config/Local.xcconfig` (`AMR_GRAPH_CLIENT_ID`, `AMR_GOOGLE_CLIENT_ID`), regenerate,
  and run. Until then both show "Needs a configured token service" and stay off.
- Client IDs of public clients are not secrets. Never put tokens or secrets in source, xcconfig, logs or
  chat. Your employer's tenant may block third-party mail apps; if so, share messages to Yawmi
  instead (A30's manual path).

## Widgets, Live Activities, controls, Action button

- **Home Screen widgets** ("Today"): long-press the Home Screen › + › Yawmi.
  - *Small:* Now, plus Start 5 min.
  - *Medium:* Now, the next commitment with its leave time, and the workout, plus Start and Capture.
  - *Large:* Now, today's timeline, Start and Capture, and the number of items you owe and are waiting for.
  Start 5 min runs right inside the widget (an App Intent), without opening the app.
- **Lock Screen** ("Next and Capture"): rectangular (next event and leave time), inline (next event), and
  circular (one-tap Capture).
- **Live Activity**: starts with a focus session, rest interval or live workout. It shows a countdown on the
  Lock Screen and in the Dynamic Island, with Pause and Resume buttons. The countdown is computed from
  stored dates, so it stays correct while the app is closed.
- **Control Center (iOS 18+)**: Control Center › + › Yawmi › *Capture idea* or *Start five minutes*.
- **Action button (iPhone 15 Pro and later)**: Settings › Action Button › Shortcut › Yawmi ›
  *Capture idea* (asks for text) or *Open capture* (opens the capture sheet).
- **Private display** (Settings › Privacy, on by default) makes widgets, Live Activities and notifications
  show generic titles ("Focus session", "Next commitment") and hide amounts.

## Siri and Shortcuts

App Shortcuts are available with no setup:

| Phrase (English) | Arabic manual example (type it, or run it from Shortcuts) | Action |
| --- | --- | --- |
| "Capture an idea in Yawmi" | «سجّل فكرة في يومي» | Capture idea |
| "Add a task in Yawmi" | «أضف مهمة في يومي» | Add task |
| "Start five minutes in Yawmi" | «ابدأ خمس دقائق في يومي» | Start 5 min |
| "Log an expense in Yawmi" | «سجّل مصروف في يومي» | Log expense (no amount → draft) |
| "Start my workout in Yawmi" | «ابدأ التمرين في يومي» | Start workout |
| "Brief me in Yawmi" | «لخّص اليوم في يومي» | Private brief (CarPlay-safe, A19) |
| "Close the day in Yawmi" | «اقفل اليوم في يومي» | Close the day |

Siri phrases are registered in English. The Arabic lines are examples to type or to use as Shortcut
names; Siri may not recognise them as spoken phrases.

**Personal automations** are the rules marked *Personal Shortcut*: A07 meeting debrief on leaving, A15
capture, A17 Work Focus, A18 Instagram check, A19 CarPlay, A20 gym arrival, A21 gym NFC, A25 Wallet, A27
screenshot, A28 notification. Each one has exact steps in Settings › Automations › the rule, and in
`docs/AUTOMATIONS.md`. A rule shows **Verified on this device** only after Shortcuts has really called it on your iPhone.
"I set up this Shortcut" is recorded as your own note, and a sample-data test is shown as a test.

## Automatic, manual and OS-specific

- **Automatic (local):** scheduled briefs (A01–A05), meeting prep (A06), due soon (A09), focus checkpoints
  (A13), budget alerts (A26). These are evaluated from current records when the app opens and when a
  notification fires. iOS decides when background refresh runs, so nothing depends on it.
- **Offers in the app only:** A10, A11, A12, A14, A15, A16, A23. They appear while you use the app and are never sent as alerts.
- **Needs a Shortcut you create:** A17–A21, A25, A27, A28, and optionally A07 and A15.
- **System sources:** A24 (Health), A29 (refresh all), A30 (mail), A31 (time zone).
- **OS-specific:** controls need iOS 18. A27 and A28 accept signals only where iOS offers them to
  Shortcuts; otherwise their manual path (share sheet, paste) is used. On iOS 17 everything else works.

## Data, backup and privacy

- Everything is stored in the App Group container on the phone as versioned JSON (schema v2). Writes are
  atomic and keep the previous generation. A damaged file is set aside, never deleted, and the app tells you.
- **Undo** is offered after every change (toast › Undo), including batch applies from a voice brain dump.
- **Export** (Settings › Data and backup) leaves out work and health records unless you include them.
  **Restore** previews counts first and refuses to merge a demo backup into your real profile.
- Delete all work or all personal records from the same screen. You can undo right after.
- External text (shared items, OCR, notifications, email subjects) is treated as content, never as instructions.
- `PrivacyInfo.xcprivacy` declares no tracking and no collected data.

## Development

```sh
scripts/test-core.sh                 # core tests: local Swift, or the swift:6.2 Docker image on Linux
xcodegen generate                    # on a Mac
xcodebuild build-for-testing -project AmrDaily.xcodeproj -scheme AmrDaily \
  -destination 'platform=iOS Simulator,name=iPhone 16 Pro' CODE_SIGNING_ALLOWED=NO
xcodebuild test-without-building -project AmrDaily.xcodeproj -scheme AmrDaily \
  -destination 'platform=iOS Simulator,name=iPhone 16 Pro'
python3 scripts/make_assets.py       # regenerate the icon and color assets
```
CI: `.github/workflows/amr-daily-ios.yml` runs the core tests on Linux, and on macOS generates the project,
builds, runs the unit and UI tests on a simulator, and uploads screenshots and logs as artifacts.

Implementation decisions (reversible):
- The core is a Foundation-only Swift package, so every rule is tested without a device.
- Extensions never write the store. They append to an intake queue (one atomic file per item) that the
  app applies exactly once.
- A single JSON snapshot is used rather than Core Data or SwiftData, for simple atomic writes, migration and export.
- The UI is in English, with Arabic labels for navigation and primary actions; untranslated text falls
  back to English. Arabic and mixed input is preserved everywhere, and layouts follow RTL automatically.

See `docs/STATUS.md` for the per-requirement table, the commands that were run with their results, the
screenshots, and the one-minute demo.
