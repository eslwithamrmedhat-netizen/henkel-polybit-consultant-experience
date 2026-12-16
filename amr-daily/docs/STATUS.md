# Amr Daily: status, verification and demo

Last updated 16 December 2026. Each layer is reported separately: code written, core tests passed,
simulator verified, device verified, and still blocked. Nothing in this file claims a permission was
granted or an external account connected, because none were during development (synthetic fixtures only).

## Per-requirement status

Core paths are relative to `Packages/AmrDailyCore/Sources/AmrDailyCore/`. Tests are in
`Packages/AmrDailyCore/Tests/AmrDailyCoreTests/`, plus `App/AppTests` and `App/UITests` for the app.
"Simulator (CI)" means the app target compiled and the unit and UI tests passed on the GitHub macOS runner.
No row is device verified yet.

| ID | Name | Core implementation | App surface | Automated tests | Core tests (Linux) | Simulator (CI) | Still to check on your iPhone |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F01 | Voice brain dump | `Engine/BrainDump.swift, Engine/BilingualParser.swift` | Capture sheet → Review capture (ReviewCaptureView) | testF01FourProposalsLeaveTimeReapplyAndUndo, testF01AmbiguousTimeNeverGuessedAndKeepNote, ParserTests (10) | Pass | Builds; unit and UI tests green; UI test: capture and save | Real speech recognition in English, Egyptian Arabic and mixed speech; microphone permission prompt |
| F02 | Productive procrastination check | `Engine/Planning.swift (ProcrastinationCheck)` | Today prompt banner, Task detail good-enough prompt | testF02ThreeCompletionsAskOnce, testF02SilentCases, testF02GoodEnoughPrompt, testA12OncePerBlock | Pass | Builds; unit and UI tests green | Prompt timing during a real pinned block |
| F03 | Before you say yes | `Engine/Planning.swift (SchedulePreviewer)` | My day → Before you say yes (SchedulePreviewView), optional Add to Calendar | testF03TwentyMinuteOverlapAndCancelUnchanged, testF03ImportedConflictIsOnlyFlagged, testA10PreviewBeforeChange | Pass | Builds; unit and UI tests green; UI test: preview, review, cancel | Calendar write after an explicit tap, with your calendar permission |
| F04 | Time estimates from real sessions | `Engine/Planning.swift (DurationEstimator)` | Task detail → Estimate card | testF04MedianAndThresholds, testF04UnattendedTimerExcludedAndAcceptOnlyUpdatesPlan, testA14EstimateOnlyWithFiveSamples | Pass | Builds; unit and UI tests green | None beyond normal use |
| F05 | Related ideas into an experiment | `Engine/Ideas.swift` | Ideas → Build experiment, Experiment detail | testF05ExperimentFromThreeLinkedNotesAndDeleteKeepsOriginals, testF05UnrelatedIdeasDoNotCluster, testA16RelatedIdeasNoCommitments | Pass | Builds; unit and UI tests green | None |
| F06 | Adapt the workout to the gap | `Engine/TrainingEngine.swift (TrainingAdvisor)` | Training → Adjust workout | testF06SelectsFortyFiveAndKeepsPlan, testF06NoFitOffersSlotOrRestAndFixedClassPreserved, testA22TrainingApproaches | Pass | Builds; unit and UI tests green; UI test: adjust sheet opens | None |
| F07 | Career and commercial impact | `Engine/Work.swift (CareerEngine)` | Review → Career | testF07NoConfirmedWinsWithoutEvidenceAndMissingFollowUp, testA32CareerNoInventedValue | Pass | Builds; unit and UI tests green | None |
| F08 | Intentional Instagram use | `Engine/Transitions.swift (InstagramGate)` | Offer sheet (InstagramPromptView), A18 intent | testF08OncePerBlockAndSilentOutsideOrPaused, testA18InstagramUnavailableKeepsManual | Pass | Builds; unit and UI tests green | Create the "App is opened → Instagram" Shortcut automation and confirm it calls *Instagram opened* |
| F09 | Automate transitions | `Engine/Transitions.swift, Engine/Ledger.swift` | Offers for gym, Focus, Wallet and the drive brief; App Intents | testF09GymArrivalPlusNFCOneOfferNoAttendance, testF09WalletWithoutAmountStaysDraftAndPrivateDriveBrief | Pass | Builds; unit and UI tests green | Location, NFC, Wallet and CarPlay Shortcut triggers on a real device |
| F10 | Screenshot and notification capture | `Engine/Signals.swift (SignalImporter)` | Share extension, Review screenshot / Review notification intents, SignalReview | testF10FilteredBookingOffersOneLink, testF10UnsupportedSensitiveOrEmptyNeverCreates, testA27A28SignalsGatedByOS | Pass | Builds; unit and UI tests green | Which iOS version offers screenshot and notification triggers to Shortcuts on your device |

| ID | Rule | Runs as | Core implementation | Manual path in the app | Automated tests | Core tests (Linux) | Simulator (CI) | Still to check on your iPhone |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | Morning brief | local | `Automation/AutomationEngine.swift` | Today → ··· → Morning brief | testA01MorningBrief | Pass | Builds; unit and UI tests green | Notification delivery at 07:00; read-aloud voice |
| A02 | Midday replan | local | `Automation/AutomationEngine.swift` | Today → Replan | testA02Replan | Pass | Builds; unit and UI tests green | Notification at 12:30 |
| A03 | Close the day | local | `Automation/AutomationEngine.swift` | Today → Close day | testA03CloseDay | Pass | Builds; unit and UI tests green; UI test: Close the day opens | Notification at 22:30 |
| A04 | Thursday specs update | local | `Automation/AutomationEngine.swift` | Review → Weekly specs update | testA04WeeklyReportTablesOfFourAndCutoff, testA04BusyOffersAfterBlock | Pass | Builds; unit and UI tests green | Thursday 19:00 notification; copy the table into your email client |
| A05 | Weekly review | local | `Automation/AutomationEngine.swift` | Review → Weekly review | testA05WeeklyReview | Pass | Builds; unit and UI tests green | Weekly notification |
| A06 | Meeting preparation | local | `Automation/AutomationEngine.swift` | My day → meeting → Before | testA06MeetingPrepAndDedupe | Pass | Builds; unit and UI tests green | Heads-up with a real calendar event |
| A07 | Meeting debrief | localOrShortcut | `Automation/AutomationEngine.swift` | Meeting → Capture debrief | testA07DebriefMatchAmbiguityAndDuplicate | Pass | Builds; unit and UI tests green | Optional Leave-location Shortcut |
| A08 | Departure watch | localOrSystem | `Automation/AutomationEngine.swift` | Settings → Time and places → Travel time | testA08DepartureRecomputeAndImpossible | Pass | Builds; unit and UI tests green | Live travel estimate with location permission |
| A09 | Promises, bills and renewals | local | `Automation/AutomationEngine.swift` | Today → Commitments | testA09DueSoonNoDuplicateNativeAlertNoAutoPaid | Pass | Builds; unit and UI tests green | Reminders permission; no duplicate alert next to Apple Reminders |
| A10 | Before you say yes | local | `Automation/AutomationEngine.swift` | My day → Before you say yes | testA10PreviewBeforeChange | Pass | Builds; unit and UI tests green | None |
| A11 | Second deferral | local | `Automation/AutomationEngine.swift` | Task detail → Defer | testA11SecondDeferralOnly | Pass | Builds; unit and UI tests green | None |
| A12 | Productive procrastination check | local | `Automation/AutomationEngine.swift` | Pinned task | testA12OncePerBlock | Pass | Builds; unit and UI tests green | None |
| A13 | Focus interval | local | `Automation/AutomationEngine.swift` | Now → Start 5 min | testA13CheckpointNeverCompletes | Pass | Builds; unit and UI tests green; UI test: Start 5 min shows timer | Checkpoint notification and Live Activity while the app is closed |
| A14 | Duration history | local | `Automation/AutomationEngine.swift` | Task detail → Estimate | testA14EstimateOnlyWithFiveSamples | Pass | Builds; unit and UI tests green | None |
| A15 | Capture intake | localOrShortcut | `Automation/AutomationEngine.swift` | Center + button | testA15CaptureFirstThenPropose, testIntakeReplayProtection | Pass | Builds; unit and UI tests green | Action button / Control Center capture |
| A16 | Related ideas | local | `Automation/AutomationEngine.swift` | Ideas → Build experiment | testA16RelatedIdeasNoCommitments | Pass | Builds; unit and UI tests green | None |
| A17 | Work Focus | shortcut | `Automation/AutomationEngine.swift` | Now → Pinned task | testA17FocusStartEndAndPaused | Pass | Builds; unit and UI tests green | Work Focus Shortcut automation |
| A18 | Instagram check | shortcut | `Automation/AutomationEngine.swift` | Settings → Automations → A18 → Run now | testA18InstagramUnavailableKeepsManual | Pass | Builds; unit and UI tests green | App-opened Shortcut automation |
| A19 | CarPlay brief | shortcut | `Automation/AutomationEngine.swift` | Today → Morning brief → Read aloud | testA19DriveBriefAudioToggle | Pass | Builds; unit and UI tests green | CarPlay Shortcut automation; Siri reads the brief |
| A20 | Arrive at the gym | shortcut | `Automation/AutomationEngine.swift` | Training → Start | testA20A21ManualStartOnlyAndNFCFallback | Pass | Builds; unit and UI tests green | Arrive-at-gym Shortcut automation |
| A21 | Gym NFC tag | shortcut | `Automation/AutomationEngine.swift` | Training → Start | testA20A21ManualStartOnlyAndNFCFallback | Pass | Builds; unit and UI tests green | NFC tag Shortcut automation (needs an NFC tag) |
| A22 | Fit training to the window | local | `Automation/AutomationEngine.swift` | Training → Adjust workout | testA22TrainingApproaches | Pass | Builds; unit and UI tests green | None |
| A23 | Set, rest and round timers | local | `Automation/AutomationEngine.swift` | Training → live session | testA23IntervalsPausedAndOnlyInputRecords | Pass | Builds; unit and UI tests green | Live Activity pause/resume from the Lock Screen |
| A24 | Health and WHOOP reconcile | system | `Automation/AutomationEngine.swift` | Connections → Refresh all | testA24ReconcileAndDenied | Pass | Builds; unit and UI tests green | HealthKit permission and real workouts; WHOOP needs a token service |
| A25 | Wallet expense | shortcut | `Automation/AutomationEngine.swift` | Today → ··· → Money → Log expense | testA25WalletDraftAndDuplicate, testShortcutExpenseAndTaskActionsReplayOnce | Pass | Builds; unit and UI tests green | Wallet transaction Shortcut automation |
| A26 | Receipts, CSV and budgets | local | `Automation/AutomationEngine.swift` | Today → ··· → Money → Import CSV | testA26CSVPreviewBudgetOnceRefund | Pass | Builds; unit and UI tests green | Import a real bank CSV through the file picker |
| A27 | Screenshot review | shortcut | `Automation/AutomationEngine.swift` | Share sheet → Amr Daily | testA27A28SignalsGatedByOS | Pass | Builds; unit and UI tests green | Screenshot Shortcut trigger where iOS offers it |
| A28 | Notification capture | shortcut | `Automation/AutomationEngine.swift` | Capture → paste the text | testA27A28SignalsGatedByOS | Pass | Builds; unit and UI tests green | Notification Shortcut trigger where iOS offers it |
| A29 | Refresh all sources | system | `Automation/AutomationEngine.swift` | Connections → Refresh all | testA29RefreshPartialSuccess, testProviderOutageDuringEditShowsWhatStaysLocal | Pass | Builds; unit and UI tests green | Refresh with real Calendar, Reminders and Health |
| A30 | Email follow-ups | system | `Automation/AutomationEngine.swift` | Mail share sheet → Amr Daily | testA30EmailFollowUpProposalAndRestricted | Pass | Builds; unit and UI tests green | Your own Microsoft or Google client ID; tenant policy |
| A31 | Travel and time zones | localOrSystem | `Automation/AutomationEngine.swift` | Settings → Time and places | testA31TimeZoneChange, testAcceptance8NewTimeZoneKeepsInstants | Pass | Builds; unit and UI tests green | Travel to another time zone |
| A32 | Career evidence | local | `Automation/AutomationEngine.swift` | Review → Career | testA32CareerNoInventedValue | Pass | Builds; unit and UI tests green | None |

## Cross-cutting acceptance tests

`AcceptanceTests.swift` covers acceptance items 1–8 from the brief: usable time and the five-minute start,
dictation during a session, uncertain recognition, rapid ideas surviving relaunch, deferral and waiting,
schedule change, training, daily accounting, and reliability. Reliability includes declined permissions, a
revoked calendar, identical recurring events, a new time zone, a stale widget action, a double Done, a
missed timer, midnight, private display and export/restore.

`StoreTests.swift` covers:
- migration v1→v2, and refusal of a newer schema;
- recovery from an interrupted write, with quarantine;
- undo conflicts and intake replay;
- an export that leaves out work and health;
- text that saves without voice;
- a provider outage during an edit;
- bilingual search;
- a demo that stays demo-only.

## Commands and results

All commands below ran in this environment or on GitHub's hosted macOS runner. Nothing ran on a physical iPhone.

| Where | Command | Result |
| --- | --- | --- |
| Linux container, Swift 6.2 (Docker `swift:6.2-noble`) | `scripts/test-core.sh` (`swift test` in `Packages/AmrDailyCore`) | **92 tests, 0 failures** |
| GitHub macOS runner, Xcode 16.4 (16F6) | `swift test` in `Packages/AmrDailyCore` | **92 tests, 0 failures** |
| Same runner | `xcodegen generate`, then `xcodebuild build-for-testing -scheme AmrDaily CODE_SIGNING_ALLOWED=NO` (app, widgets, Live Activity, controls, share extension) | **TEST BUILD SUCCEEDED** |
| Same runner, iPhone 16 Pro Max simulator (iOS 26.2) | `xcodebuild test-without-building` | **TEST EXECUTE SUCCEEDED**: 8 of 8 app unit tests and 6 of 6 UI tests passed |

CI run `49823477821` on commit `e89e163` (workflow `.github/workflows/amr-daily-ios.yml`). The build is unsigned, so it proves
that the code compiles and runs in the simulator. It does not prove signing, entitlements or permission prompts on a device.

App unit tests (`App/AppTests`):
  - `testDeepLinksRoute`: passed
  - `testDemoProfileNeverReachesIntegrations`: passed
  - `testEveryRuleHasAScreen`: passed
  - `testIntakeActionAppliesExactlyOnce`: passed
  - `testShortcutExpenseWithoutAmountBecomesDraft`: passed
  - `testSimulatedRunIsNotReportedAsVerified`: passed
  - `testUndoRestoresPreviousState`: passed
  - `testWidgetSnapshotIsWrittenAfterChange`: passed

UI tests (`App/UITests`, demo profile with a frozen clock at 09:10 Dubai):
  - `testCloseDayFlow`: passed
  - `testDarkMode`: passed
  - `testDarkModeAndArabic`: passed
  - `testDemoTour`: passed
  - `testPlanningTrainingAndMoney`: passed
  - `testStartFiveMinutesShowsTimer`: passed

## Screenshots

Simulator screenshots from the UI tests in the same CI run, using the demo profile's invented sample data.
They are not device screenshots.

| Today | My day | Quick capture |
| --- | --- | --- |
| <img src="screenshots/01-today.jpg" width="230"> | <img src="screenshots/02-today-my-day.jpg" width="230"> | <img src="screenshots/03-capture.jpg" width="230"> |
| Ideas | Training | Review |
| <img src="screenshots/04-ideas.jpg" width="230"> | <img src="screenshots/05-training.jpg" width="230"> | <img src="screenshots/06-review.jpg" width="230"> |
| Settings | Automations | Automation detail |
| <img src="screenshots/07-settings.jpg" width="230"> | <img src="screenshots/08-automations.jpg" width="230"> | <img src="screenshots/09-automation-detail.jpg" width="230"> |
| Five-minute start running | Close the day | Arabic, right to left |
| <img src="screenshots/10-focus-running.jpg" width="230"> | <img src="screenshots/11-close-day.jpg" width="230"> | <img src="screenshots/12-arabic-rtl.jpg" width="230"> |
| Before you say yes | Before you say yes, alternatives | Adjust workout |
| <img src="screenshots/13-before-you-say-yes.jpg" width="230"> | <img src="screenshots/14-before-you-say-yes-impacts.jpg" width="230"> | <img src="screenshots/15-adjust-workout.jpg" width="230"> |
| Money | Today, dark appearance |
| <img src="screenshots/16-money.jpg" width="230"> | <img src="screenshots/17-today-dark.jpg" width="230"> |

## One-minute demo (demo profile)

The demo starts at 09:10 on a sample weekday (Wednesday 16 December 2026, Dubai).
1. **0:00–0:15 Capture during a five-minute session.** On Today, tap **Start 5 min** on the Now panel.
   The countdown appears in the panel and as a Live Activity. Tap the centre **+**, type or dictate
   "Idea: short video on primer coverage for the lab call", and tap **Save + return**. You are back on the
   running session, and the idea is in the inbox.
2. **0:15–0:30 Preview a schedule conflict.** In My day, tap **Before you say yes**. The sample "Call with the
   lab" (18:15–18:45) shows the overlap with the evening departure, the exact constraint it breaks, and
   the alternatives, with existing and proposed plans side by side. **Review changes** lists what would move
   and asks once more; **Cancel** leaves the plan unchanged.
3. **0:30–0:45 Fit in training.** Open Training › today's session › **Adjust workout**. The app subtracts travel and
   changing time from the gap and selects the saved option that fits (in the F06 fixture: 80 minutes minus
   35 minutes of overhead leaves the 45-minute option). The planned version is kept
   for comparison.
4. **0:45–1:00 Review the day.** Today › ··· › **Close day**. The screen shows planned and actual work. For each
   unfinished item choose Keep, Move, Wait or Drop, then write tomorrow's first step and tap **Save review**.
   Review shows the day, week and month.

## Still blocked or not verified

- **Physical iPhone:** not run. It needs your Apple ID, team and device. Follow README › Install on your iPhone.
- **Shortcuts personal automations:** they can only be created on the device. Status stays "Needs setup" until
  you create them, and "Verified on this device" appears only after a real call.
- **WHOOP:** needs a confidential token service (`backend/whoop-token-proxy/README.md`).
- **Work email and Gmail:** off until you register your own public client IDs.
- **Speech recognition quality** for Egyptian Arabic and mixed speech: device-dependent. Typing and pasting
  always work.
