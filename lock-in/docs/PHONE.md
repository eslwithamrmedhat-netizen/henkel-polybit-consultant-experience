# LOCK IN on your iPhone — no Apple Developer account

LOCK IN installs straight from Safari as a home-screen app: own icon, full screen, works offline, all data stays on your phone.

**App link:** https://eslwithamrmedhat-netizen.github.io/henkel-polybit-consultant-experience/

## 1 · Turn on hosting (one time, on github.com)

Repository → **Settings → Pages** → Build and deployment → Source: **Deploy from a branch** → Branch: **gh-pages** / **(root)** → **Save**. After a minute the link above works. Every update to the app republishes automatically.

## 2 · Install on the iPhone

Open the link in **Safari** → **Share** → **Add to Home Screen** → Add. Open LOCK IN from the new icon (not from Safari — the home-screen app keeps its own data).

## 3 · Reminders

**Notifications (iOS 16.4+):** open LOCK IN from the home-screen icon → More → **Notifications** → **Turn on notifications** → Allow. Reminders then arrive even when the app is closed. This needs the LOCK IN site on Netlify with push set up (README → Web push).

**Or Calendar:** More → **Notifications** → set times/types → **Add events to Calendar** → choose a new calendar named “LOCK IN” → Add All. Use one or the other, not both, or you'll get every reminder twice.
If nothing happens from the home-screen app, tap **Open in Safari** and add from there. After rescheduling or changing times, delete the “LOCK IN” calendar and add again.

## 4 · Garmin Instinct via Apple Health (Shortcut)

Garmin Connect → Settings → Connected Apps → **Apple Health** → on. Then build the free Shortcut once (steps are in LOCK IN → More → WHOOP & Apple Health). Each morning in the check-in: **Run Shortcut** → come back → **Paste**.

## 5 · WHOOP

WHOOP doesn't share recovery or HRV with Apple Health. Type recovery % and HRV from the WHOOP app into the check-in — two numbers.

## What's different from the native iOS app

| | Home-screen app | Native app (needs Apple Developer) |
|---|---|---|
| Training app, logging, progress, PDF import | ✓ | ✓ |
| Works offline | ✓ | ✓ |
| Reminders | web push notifications (iOS 16.4+) or Calendar alerts | in-app notifications |
| Garmin / Apple Health | Shortcut + Paste | automatic |
| WHOOP | type 2 numbers | automatic |

Back up from More → Export & backup now and then: if you delete the home-screen icon, iOS deletes its data too.
