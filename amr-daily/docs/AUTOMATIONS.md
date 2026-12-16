# Automation reference (A01–A32)

Generated from `AutomationCatalog.swift`. Every rule only offers; nothing is sent, bought or changed outside the app without your tap.

## Daily rhythm

### A01 · Morning brief

- **Runs as:** Local
- **Trigger:** At the morning time, or on the first open of the day
- **Behavior:** Offers next commitments, top outcome, genuine gaps, leave times, the workout and relevant ideas, generated from current records on open. Optional read-aloud.
- **Default time:** 07:00
- **Needs:** notifications
- **Manual path:** Today → ··· → Morning brief
- **Fallback:** Open Today → Morning brief at any time.

### A02 · Midday replan

- **Runs as:** Local
- **Trigger:** At the midday time, or when I tap Replan
- **Behavior:** Recalculates unused time, interrupted work and feasible flexible blocks with a before-and-after preview. Dismissing keeps the existing day.
- **Default time:** 12:30
- **Needs:** notifications
- **Manual path:** Today → Replan
- **Fallback:** Today → Replan.

### A03 · Close the day

- **Runs as:** Local
- **Trigger:** At the evening time, or when I tap Close day
- **Behavior:** Compares planned and actual work, money, training, study and ideas; Keep, Move, Wait or Drop unfinished work; saves tomorrow's first step. Skipping preserves the day without bulk rollover.
- **Default time:** 22:30
- **Needs:** notifications
- **Manual path:** Today → Close day
- **Fallback:** Today → Close day.

### A05 · Weekly review

- **Runs as:** Local
- **Trigger:** At my chosen weekly time
- **Behavior:** Shows starred and resurfaced ideas, training adherence, course progress, expenses, career evidence and open opportunities, and offers a time for one experiment.
- **Default time:** 17:00 (weekday 6)
- **Needs:** notifications
- **Manual path:** Review → Weekly review
- **Fallback:** Review → Week.

### A13 · Focus interval

- **Runs as:** Local
- **Trigger:** A focus interval ends or resumes
- **Behavior:** Offers Continue, Finish step or Park; restores context after a capture or relaunch; never completes the parent task from a timeout.
- **Needs:** notifications
- **Manual path:** Now → Start 5 min
- **Fallback:** Now → session controls.

## Work

### A04 · Thursday specs update

- **Runs as:** Local
- **Trigger:** Thursday 19:00 Dubai (editable)
- **Behavior:** Assembles current-week consultant updates in tables of four accounts, with outstanding dependencies listed separately. Never sends the report.
- **Default time:** 19:00 (weekday 5)
- **Needs:** notifications
- **Manual path:** Review → Weekly specs update
- **Fallback:** Review → Specs update.

### A06 · Meeting preparation

- **Runs as:** Local
- **Trigger:** An editable lead time before an eligible meeting
- **Behavior:** Offers agenda, last decision, evidence, promised documents and related ideas; deduplicated against the calendar's own alert.
- **Needs:** notifications
- **Manual path:** My day → meeting → Before
- **Fallback:** Open the meeting from My day.

### A07 · Meeting debrief

- **Runs as:** Local or Shortcut
- **Trigger:** A meeting ends, or I leave a selected meeting place
- **Behavior:** Offers a typed or dictated debrief matched by event and time; asks when ambiguous; previews actions; suppresses duplicate time and location prompts.
- **Needs:** notifications
- **Capability:** F09
- **Manual path:** Meeting → Capture debrief
- **Fallback:** Meeting → Capture debrief.

**Personal Shortcut — Meeting follow-up** (trigger: Leave → choose the work location → any time)

1. Open Shortcuts → Automation → + → Leave.
2. Choose the meeting location and a time range.
3. Add the action Amr Daily → Prepare Meeting Debrief.
4. Add Show Notification only if you want a visible prompt.

App action: *Prepare Meeting Debrief*. Run Immediately is fine: the action only prepares a debrief and never writes records. To remove: Shortcuts → Automation → swipe left → Delete. Pausing A07 here makes later runs return nothing.

### A09 · Promises, bills and renewals

- **Runs as:** Local
- **Trigger:** A promise, bill, renewal or follow-up approaches its lead time
- **Behavior:** Offers Done, Snooze, Reschedule or Waiting; never duplicates Apple Reminders alerts and never marks a bill paid from a due date.
- **Needs:** notifications
- **Manual path:** Today → Commitments
- **Fallback:** Commitments and Life rows.

### A10 · Before you say yes

- **Runs as:** Local
- **Trigger:** A new commitment or a delay is proposed
- **Behavior:** Shows the F03 comparison before changing anything; distinguishes imported conflicts from my proposed moves.
- **Capability:** F03
- **Manual path:** My day → Before you say yes
- **Fallback:** Today → + → Check a new commitment.

### A11 · Second deferral

- **Runs as:** Local
- **Trigger:** The second deliberate deferral of the same task
- **Behavior:** Offers a smaller step, a dependency, a delegation record, a suitable gap or dropping it. Ordinary schedule changes are ignored.
- **Manual path:** Task detail → Defer
- **Fallback:** Task → Defer options.

### A12 · Productive procrastination check

- **Runs as:** Local
- **Trigger:** The third unrelated completion inside a reserved block
- **Behavior:** Applies F02 once per block. Silent if the pinned task is under way, blocked or reprioritised.
- **Capability:** F02
- **Manual path:** Pinned task
- **Fallback:** Pinned task → Record progress.

### A14 · Duration history

- **Runs as:** Local
- **Trigger:** A comparable task finishes
- **Behavior:** Recalculates F04 from eligible samples; a new estimate applies only to a plan I accept.
- **Capability:** F04
- **Manual path:** Task detail → Estimate
- **Fallback:** Task → Time estimates.

### A32 · Career evidence

- **Runs as:** Local
- **Trigger:** A goal or achievement is reviewed
- **Behavior:** Recalculates F07, flags opportunities without a next step and offers an evidence-based career note. No income, probabilities or value without evidence.
- **Capability:** F07
- **Manual path:** Review → Career
- **Fallback:** Review → Career progress.

## Ideas

### A15 · Capture intake

- **Runs as:** Local or Shortcut
- **Trigger:** Text, dictation, share, Action button or Control Center
- **Behavior:** Commits one capture first, then proposes F01 actions. Direct entry and Save + another stay faster than analysis.
- **Capability:** F01
- **Manual path:** Center + button
- **Fallback:** The center + button.

**Personal Shortcut — Capture on demand** (trigger: Action button, Control Center or Siri)

1. Settings → Action Button → Shortcut → Amr Daily → Capture Idea (iPhone 15 Pro and later).
2. Or Control Center → + → Add a Control → Amr Daily → Capture.
3. Or say “Capture idea in Amr Daily”.

App action: *Capture Idea / Dictate Into Review*. Not an automation; runs when you press it. To remove: Assign a different action to the button or remove the control.

### A16 · Related ideas

- **Runs as:** Local
- **Trigger:** A capture is tagged or a meeting is opened
- **Behavior:** Matches confirmed project links and offers F05. Never creates a commitment from similarity alone.
- **Capability:** F05
- **Manual path:** Ideas → Make an experiment
- **Fallback:** Ideas → Related ideas.

## Training

### A20 · Arrive at the gym

- **Runs as:** Personal Shortcut
- **Trigger:** Arrive at the saved gym
- **Behavior:** Offers the planned session and previous performance; never infers attendance from arrival.
- **Needs:** shortcutsApp, location
- **Capability:** F09
- **Manual path:** Training → Start
- **Fallback:** Training → Start.

**Personal Shortcut — Training (arrival)** (trigger: Arrive → choose the gym)

1. Shortcuts → Automation → + → Arrive.
2. Choose the gym location.
3. Add Amr Daily → Preview Today's Workout with Source set to Arrival.

App action: *Preview Today's Workout*. Run Immediately is fine: it only shows a preview and waits for Start. To remove: Delete the automation; pausing A20 ignores later runs.

### A21 · Gym NFC tag

- **Runs as:** Personal Shortcut
- **Trigger:** Scan my chosen NFC tag
- **Behavior:** Routes to the chosen template or focus action; deduplicated against arrival. Nothing personal is stored on the tag.
- **Needs:** shortcutsApp, nfc
- **Capability:** F09
- **Manual path:** Training → Start
- **Fallback:** Training → Start.

**Personal Shortcut — Training (NFC)** (trigger: NFC → Scan → name the tag)

1. Shortcuts → Automation → + → NFC → Scan and name your tag.
2. Add Amr Daily → Preview Today's Workout with Source set to NFC.

App action: *Preview Today's Workout*. Run Immediately is fine. To remove: Delete the automation; the tag itself stores nothing.

### A22 · Fit training to the window

- **Runs as:** Local
- **Trigger:** Training approaches or the available window changes
- **Behavior:** Shows gear, travel, changing and shower time; offers full, short, minimum, another slot or rest using F06; preserves fixed classes.
- **Needs:** notifications
- **Capability:** F06
- **Manual path:** Training → Adjust workout
- **Fallback:** Training → Adjust workout.

### A23 · Set, rest and round timers

- **Runs as:** Local
- **Trigger:** A set, rest or round timer expires
- **Behavior:** Advances the prompt with optional sound or haptic; survives the app being closed. Only my input records a set or round.
- **Needs:** notifications
- **Manual path:** Training → live session
- **Fallback:** The timer keeps its time when reopened.

## Money

### A25 · Wallet expense

- **Runs as:** Personal Shortcut
- **Trigger:** An eligible selected Wallet card is tapped
- **Behavior:** Offers an expense draft from the provided fields only; asks for missing amount and currency; checks duplicates; asks before posting.
- **Needs:** shortcutsApp, wallet
- **Capability:** F09
- **Manual path:** Today → ··· → Money → Log expense
- **Fallback:** Life → Money → Add expense.

**Personal Shortcut — Expense** (trigger: Transaction → choose the card)

1. Shortcuts → Automation → + → Transaction.
2. Choose the card(s) and optional merchants or categories.
3. Add Amr Daily → Prepare Expense and pass Amount, Merchant and Name from the Shortcut Input if offered.

App action: *Prepare Expense*. Run Immediately is fine: it creates a draft that you confirm later. To remove: Delete the automation; pausing A25 ignores later runs.

### A26 · Receipts, CSV and budgets

- **Runs as:** Local
- **Trigger:** A receipt is shared, a CSV is selected or a budget threshold is crossed
- **Behavior:** Previews candidate entries and duplicates; a single chosen threshold alert per budget period; supports undo, corrections and refunds.
- **Manual path:** Today → ··· → Money → Import CSV
- **Fallback:** Money → Import CSV.

## Phone and places

### A08 · Departure watch

- **Runs as:** Local or System
- **Trigger:** The next departure or its travel input changes
- **Behavior:** Recomputes the leave time and schedules one updated alert; flags a now-impossible departure. Without maps uses my manual buffers.
- **Needs:** notifications
- **Manual path:** Settings → Time and places → Travel time
- **Fallback:** Departure times on My day.

### A17 · Work Focus

- **Runs as:** Personal Shortcut
- **Trigger:** A selected Work Focus turns on or off
- **Behavior:** On start offers the pinned task and available time; on end offers a resume note. Never changes Focus settings.
- **Needs:** shortcutsApp
- **Manual path:** Now → Pinned task
- **Fallback:** Now → Pinned task.

**Personal Shortcut — Work context** (trigger: Focus → Work → When turning on / When turning off)

1. Shortcuts → Automation → + → Focus.
2. Choose your Work Focus and When Turning On (create a second automation for When Turning Off).
3. Add Amr Daily → Work Focus Changed and set State to On (or Off).

App action: *Work Focus Changed*. Run Immediately is fine: it prepares an in-app prompt only. To remove: Delete both automations in Shortcuts; pausing A17 here ignores later runs.

### A18 · Instagram check

- **Runs as:** Personal Shortcut
- **Trigger:** Instagram opens during a work block
- **Behavior:** Runs F08 once per eligible block with an optional return reminder. No reopening, surveillance or blocking.
- **Needs:** shortcutsApp
- **Capability:** F08
- **Manual path:** Settings → Automations → A18 → Run now
- **Fallback:** Add the Instagram Check shortcut to the Home Screen.

**Personal Shortcut — Instagram** (trigger: App → Instagram → Is Opened)

1. Shortcuts → Automation → + → App.
2. Choose Instagram and Is Opened.
3. Add Amr Daily → Instagram Opened.
4. Choose Run Immediately or Run After Confirmation.

App action: *Instagram Opened*. Run Immediately avoids an extra tap; the action asks at most once per work block. To remove: Delete the automation in Shortcuts. Pausing A18 makes the action return immediately.

### A19 · CarPlay brief

- **Runs as:** Personal Shortcut
- **Trigger:** CarPlay connects
- **Behavior:** Returns a short privacy-safe spoken brief. No screen interaction while driving; skipped when disabled or private.
- **Needs:** shortcutsApp, carPlay
- **Capability:** F09
- **Manual path:** Today → Morning brief → Read aloud
- **Fallback:** Today → Morning brief → Read aloud.

**Personal Shortcut — Brief on the road** (trigger: CarPlay → Connects)

1. Shortcuts → Automation → + → CarPlay → Connects.
2. Add Amr Daily → Get Private Brief.
3. Add If → Brief has any value → Speak Text (Brief).
4. Choose Run Immediately so it needs no interaction.

App action: *Get Private Brief*. Run Immediately is required for hands-free use. To remove: Delete the automation. Pausing A19 makes the brief empty, so nothing is spoken.

### A27 · Screenshot review

- **Runs as:** Personal Shortcut
- **Trigger:** A screenshot is saved (supported iOS 27 systems)
- **Behavior:** Offers local review, optional OCR, category and destination. Alternatives: Share, Paste and Pick image. No camera-roll ingestion.
- **Needs:** shortcutsApp, iOS27
- **Capability:** F10
- **Manual path:** Share sheet → Amr Daily
- **Fallback:** Share to Amr Daily, Paste, or Pick image.

**Personal Shortcut — Screenshot** (trigger: Screenshot (iOS 27 Shortcuts trigger, where offered))

1. Shortcuts → Automation → + → Screenshot (only shown on supported iOS 27 systems).
2. Add Amr Daily → Review Screenshot and pass the Shortcut Input if offered.
3. If no image is passed, the app opens a review asking you to pick the screenshot.

App action: *Review Screenshot*. Prefer Run After Confirmation so you choose which screenshots to review. To remove: Delete the automation; Share to Amr Daily keeps working.

### A28 · Notification capture

- **Runs as:** Personal Shortcut
- **Trigger:** A matching notification from a chosen app (supported iOS 27 systems)
- **Behavior:** Filters by app and keyword in Shortcuts; offers a draft such as linking a class booking to training; excludes sensitive categories.
- **Needs:** shortcutsApp, iOS27
- **Capability:** F10
- **Manual path:** Capture → paste the text
- **Fallback:** Paste the text into Capture.

**Personal Shortcut — Notification** (trigger: Notification (iOS 27 Shortcuts trigger, where offered))

1. Shortcuts → Automation → + → Notification (supported iOS 27 systems only).
2. Choose one app (for example your class-booking app) and a keyword such as “booked”.
3. Add Amr Daily → Review Notification and pass App, Title and Body if the trigger provides them.

App action: *Review Notification*. Run After Confirmation is recommended. To remove: Delete the automation. Banking, verification-code and medical messages are always ignored.

## Sync

### A24 · Health and WHOOP reconcile

- **Runs as:** System
- **Trigger:** HealthKit or authorized WHOOP data becomes available
- **Behavior:** Reconciles workouts and measurements against existing sessions; suggests uncertain matches; avoids double counting; keeps manual detail.
- **Needs:** health
- **Manual path:** Connections → Refresh all
- **Fallback:** Manual logging.

### A29 · Refresh all sources

- **Runs as:** System
- **Trigger:** Launch, foreground, provider change or Refresh all
- **Behavior:** Imports enabled sources incrementally, shows freshness, partial success and retry; cancels pending work for disconnected sources.
- **Manual path:** Connections → Refresh all
- **Fallback:** Connections → Refresh all.

### A30 · Email follow-ups

- **Runs as:** System
- **Trigger:** An approved flagged email or selected label changes
- **Behavior:** When permitted, surfaces a source-linked follow-up proposal from the minimum fields; offers manual sharing when access is restricted.
- **Needs:** mail
- **Manual path:** Mail share sheet → Amr Daily
- **Fallback:** Share an email to Amr Daily.

### A31 · Travel and time zones

- **Runs as:** Local or System
- **Trigger:** Travel, day boundary, time-zone or clock change
- **Behavior:** Preserves fixed instants, date-only records and home-time reporting; rebuilds alerts and widget entries; shows travel conflicts.
- **Manual path:** Settings → Time and places
- **Fallback:** Settings → Time → Rebuild alerts.
