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
| F01 | Voice brain dump | `Engine/BrainDump.swift, Engine/BilingualParser.swift` | Capture sheet → Review capture (ReviewCaptureView) | testF01FourProposalsLeaveTimeReapplyAndUndo, testF01AmbiguousTimeNeverGuessedAndKeepNote, ParserTests (10) | Pass | Pending CI | Real speech recognition in English, Egyptian Arabic and mixed speech; microphone permission prompt |
| F02 | Productive procrastination check | `Engine/Planning.swift (ProcrastinationCheck)` | Today prompt banner, Task detail good-enough prompt | testF02ThreeCompletionsAskOnce, testF02SilentCases, testF02GoodEnoughPrompt, testA12OncePerBlock | Pass | Pending CI | Prompt timing during a real pinned block |
| F03 | Before you say yes | `Engine/Planning.swift (SchedulePreviewer)` | My day → Before you say yes (SchedulePreviewView), optional Add to Calendar | testF03TwentyMinuteOverlapAndCancelUnchanged, testF03ImportedConflictIsOnlyFlagged, testA10PreviewBeforeChange | Pass | Pending CI | Calendar write after an explicit tap, with your calendar permission |
| F04 | Time estimates from real sessions | `Engine/Planning.swift (DurationEstimator)` | Task detail → Estimate card | testF04MedianAndThresholds, testF04UnattendedTimerExcludedAndAcceptOnlyUpdatesPlan, testA14EstimateOnlyWithFiveSamples | Pass | Pending CI | None beyond normal use |
| F05 | Related ideas into an experiment | `Engine/Ideas.swift` | Ideas → Build experiment, Experiment detail | testF05ExperimentFromThreeLinkedNotesAndDeleteKeepsOriginals, testF05UnrelatedIdeasDoNotCluster, testA16RelatedIdeasNoCommitments | Pass | Pending CI | None |
| F06 | Adapt the workout to the gap | `Engine/TrainingEngine.swift (TrainingAdvisor)` | Training → Adjust workout | testF06SelectsFortyFiveAndKeepsPlan, testF06NoFitOffersSlotOrRestAndFixedClassPreserved, testA22TrainingApproaches | Pass | Pending CI | None |
| F07 | Career and commercial impact | `Engine/Work.swift (CareerEngine)` | Review → Career | testF07NoConfirmedWinsWithoutEvidenceAndMissingFollowUp, testA32CareerNoInventedValue | Pass | Pending CI | None |
| F08 | Intentional Instagram use | `Engine/Transitions.swift (InstagramGate)` | Offer sheet (InstagramPromptView), A18 intent | testF08OncePerBlockAndSilentOutsideOrPaused, testA18InstagramUnavailableKeepsManual | Pass | Pending CI | Create the "App is opened → Instagram" Shortcut automation and confirm it calls *Instagram opened* |
| F09 | Automate transitions | `Engine/Transitions.swift, Engine/Ledger.swift` | Offers for gym, Focus, Wallet and the drive brief; App Intents | testF09GymArrivalPlusNFCOneOfferNoAttendance, testF09WalletWithoutAmountStaysDraftAndPrivateDriveBrief | Pass | Pending CI | Location, NFC, Wallet and CarPlay Shortcut triggers on a real device |
| F10 | Screenshot and notification capture | `Engine/Signals.swift (SignalImporter)` | Share extension, Review screenshot / Review notification intents, SignalReview | testF10FilteredBookingOffersOneLink, testF10UnsupportedSensitiveOrEmptyNeverCreates, testA27A28SignalsGatedByOS | Pass | Pending CI | Which iOS version offers screenshot and notification triggers to Shortcuts on your device |

| ID | Rule | Runs as | Core implementation | Manual path in the app | Automated tests | Core tests (Linux) | Simulator (CI) | Still to check on your iPhone |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | Morning brief | local | `Automation/AutomationEngine.swift` | Today → ··· → Morning brief | testA01MorningBrief | Pass | Pending CI | Notification delivery at 07:00; read-aloud voice |
| A02 | Midday replan | local | `Automation/AutomationEngine.swift` | Today → Replan | testA02Replan | Pass | Pending CI | Notification at 12:30 |
| A03 | Close the day | local | `Automation/AutomationEngine.swift` | Today → Close day | testA03CloseDay | Pass | Pending CI | Notification at 22:30 |
| A04 | Thursday specs update | local | `Automation/AutomationEngine.swift` | Review → Weekly specs update | testA04WeeklyReportTablesOfFourAndCutoff, testA04BusyOffersAfterBlock | Pass | Pending CI | Thursday 19:00 notification; copy the table into your email client |
| A05 | Weekly review | local | `Automation/AutomationEngine.swift` | Review → Weekly review | testA05WeeklyReview | Pass | Pending CI | Weekly notification |
| A06 | Meeting preparation | local | `Automation/AutomationEngine.swift` | My day → meeting → Before | testA06MeetingPrepAndDedupe | Pass | Pending CI | Heads-up with a real calendar event |
| A07 | Meeting debrief | localOrShortcut | `Automation/AutomationEngine.swift` | Meeting → Capture debrief | testA07DebriefMatchAmbiguityAndDuplicate | Pass | Pending CI | Optional Leave-location Shortcut |
| A08 | Departure watch | localOrSystem | `Automation/AutomationEngine.swift` | Settings → Time and places → Travel time | testA08DepartureRecomputeAndImpossible | Pass | Pending CI | Live travel estimate with location permission |
| A09 | Promises, bills and renewals | local | `Automation/AutomationEngine.swift` | Today → Commitments | testA09DueSoonNoDuplicateNativeAlertNoAutoPaid | Pass | Pending CI | Reminders permission; no duplicate alert next to Apple Reminders |
| A10 | Before you say yes | local | `Automation/AutomationEngine.swift` | My day → Before you say yes | testA10PreviewBeforeChange | Pass | Pending CI | None |
| A11 | Second deferral | local | `Automation/AutomationEngine.swift` | Task detail → Defer | testA11SecondDeferralOnly | Pass | Pending CI | None |
| A12 | Productive procrastination check | local | `Automation/AutomationEngine.swift` | Pinned task | testA12OncePerBlock | Pass | Pending CI | None |
| A13 | Focus interval | local | `Automation/AutomationEngine.swift` | Now → Start 5 min | testA13CheckpointNeverCompletes | Pass | Pending CI | Checkpoint notification and Live Activity while the app is closed |
| A14 | Duration history | local | `Automation/AutomationEngine.swift` | Task detail → Estimate | testA14EstimateOnlyWithFiveSamples | Pass | Pending CI | None |
| A15 | Capture intake | localOrShortcut | `Automation/AutomationEngine.swift` | Center + button | testA15CaptureFirstThenPropose, testIntakeReplayProtection | Pass | Pending CI | Action button / Control Center capture |
| A16 | Related ideas | local | `Automation/AutomationEngine.swift` | Ideas → Build experiment | testA16RelatedIdeasNoCommitments | Pass | Pending CI | None |
| A17 | Work Focus | shortcut | `Automation/AutomationEngine.swift` | Now → Pinned task | testA17FocusStartEndAndPaused | Pass | Pending CI | Work Focus Shortcut automation |
| A18 | Instagram check | shortcut | `Automation/AutomationEngine.swift` | Settings → Automations → A18 → Run now | testA18InstagramUnavailableKeepsManual | Pass | Pending CI | App-opened Shortcut automation |
| A19 | CarPlay brief | shortcut | `Automation/AutomationEngine.swift` | Today → Morning brief → Read aloud | testA19DriveBriefAudioToggle | Pass | Pending CI | CarPlay Shortcut automation; Siri reads the brief |
| A20 | Arrive at the gym | shortcut | `Automation/AutomationEngine.swift` | Training → Start | testA20A21ManualStartOnlyAndNFCFallback | Pass | Pending CI | Arrive-at-gym Shortcut automation |
| A21 | Gym NFC tag | shortcut | `Automation/AutomationEngine.swift` | Training → Start | testA20A21ManualStartOnlyAndNFCFallback | Pass | Pending CI | NFC tag Shortcut automation (needs an NFC tag) |
| A22 | Fit training to the window | local | `Automation/AutomationEngine.swift` | Training → Adjust workout | testA22TrainingApproaches | Pass | Pending CI | None |
| A23 | Set, rest and round timers | local | `Automation/AutomationEngine.swift` | Training → live session | testA23IntervalsPausedAndOnlyInputRecords | Pass | Pending CI | Live Activity pause/resume from the Lock Screen |
| A24 | Health and WHOOP reconcile | system | `Automation/AutomationEngine.swift` | Connections → Refresh all | testA24ReconcileAndDenied | Pass | Pending CI | HealthKit permission and real workouts; WHOOP needs a token service |
| A25 | Wallet expense | shortcut | `Automation/AutomationEngine.swift` | Today → ··· → Money → Log expense | testA25WalletDraftAndDuplicate, testShortcutExpenseAndTaskActionsReplayOnce | Pass | Pending CI | Wallet transaction Shortcut automation |
| A26 | Receipts, CSV and budgets | local | `Automation/AutomationEngine.swift` | Today → ··· → Money → Import CSV | testA26CSVPreviewBudgetOnceRefund | Pass | Pending CI | Import a real bank CSV through the file picker |
| A27 | Screenshot review | shortcut | `Automation/AutomationEngine.swift` | Share sheet → Amr Daily | testA27A28SignalsGatedByOS | Pass | Pending CI | Screenshot Shortcut trigger where iOS offers it |
| A28 | Notification capture | shortcut | `Automation/AutomationEngine.swift` | Capture → paste the text | testA27A28SignalsGatedByOS | Pass | Pending CI | Notification Shortcut trigger where iOS offers it |
| A29 | Refresh all sources | system | `Automation/AutomationEngine.swift` | Connections → Refresh all | testA29RefreshPartialSuccess, testProviderOutageDuringEditShowsWhatStaysLocal | Pass | Pending CI | Refresh with real Calendar, Reminders and Health |
| A30 | Email follow-ups | system | `Automation/AutomationEngine.swift` | Mail share sheet → Amr Daily | testA30EmailFollowUpProposalAndRestricted | Pass | Pending CI | Your own Microsoft or Google client ID; tenant policy |
| A31 | Travel and time zones | localOrSystem | `Automation/AutomationEngine.swift` | Settings → Time and places | testA31TimeZoneChange, testAcceptance8NewTimeZoneKeepsInstants | Pass | Pending CI | Travel to another time zone |
| A32 | Career evidence | local | `Automation/AutomationEngine.swift` | Review → Career | testA32CareerNoInventedValue | Pass | Pending CI | None |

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

CI_RESULTS_PLACEHOLDER

## Screenshots

SCREENSHOTS_PLACEHOLDER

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
