import Foundation

public enum AutomationGroup: String, Codable, Hashable, Sendable, CaseIterable {
    case dailyRhythm, work, ideas, training, money, phone, sync
    public var title: String {
        switch self {
        case .dailyRhythm: return "Daily rhythm"
        case .work: return "Work"
        case .ideas: return "Ideas"
        case .training: return "Training"
        case .money: return "Money"
        case .phone: return "Phone and places"
        case .sync: return "Sync"
        }
    }
}

/// How a rule runs. See the README "Execution and consent" section.
public enum ExecutionKind: String, Codable, Hashable, Sendable {
    case local, shortcut, system, localOrShortcut, localOrSystem
    public var title: String {
        switch self {
        case .local: return "Local"
        case .shortcut: return "Personal Shortcut"
        case .system: return "System"
        case .localOrShortcut: return "Local or Shortcut"
        case .localOrSystem: return "Local or System"
        }
    }
    public var needsShortcut: Bool { self == .shortcut }
}

/// What a rule needs before it can run on a real device.
public enum Requirement: String, Codable, Hashable, Sendable {
    case notifications, calendar, reminders, health, whoop, mail, speech, location, shortcutsApp, iOS27, carPlay, nfc, wallet
}

public struct ShortcutRecipe: Codable, Hashable, Sendable {
    public var name: String
    public var trigger: String
    public var steps: [String]
    public var appAction: String
    public var runImmediately: String
    public var removal: String
    public init(name: String, trigger: String, steps: [String], appAction: String, runImmediately: String, removal: String) {
        self.name = name; self.trigger = trigger; self.steps = steps; self.appAction = appAction
        self.runImmediately = runImmediately; self.removal = removal
    }
}

public struct AutomationRuleDefinition: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var title: String
    public var group: AutomationGroup
    public var execution: ExecutionKind
    public var trigger: String
    public var behavior: String
    public var fallback: String
    public var defaultTime: LocalTime?
    public var defaultWeekday: Int?
    public var requirements: [Requirement]
    public var capability: String?
    public var recipe: ShortcutRecipe?
    public var manualPath: String
}

public enum AutomationCatalog {
    public static func definition(_ id: String) -> AutomationRuleDefinition? { rules.first { $0.id == id } }

    public static let rules: [AutomationRuleDefinition] = [
        .init(id: "A01", title: "Morning brief", group: .dailyRhythm, execution: .local,
              trigger: "At the morning time, or on the first open of the day",
              behavior: "Offers next commitments, top outcome, genuine gaps, leave times, the workout and relevant ideas, generated from current records on open. Optional read-aloud.",
              fallback: "Open Today → Morning brief at any time.", defaultTime: LocalTime(hour: 7), defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Today → ··· → Morning brief"),
        .init(id: "A02", title: "Midday replan", group: .dailyRhythm, execution: .local,
              trigger: "At the midday time, or when I tap Replan",
              behavior: "Recalculates unused time, interrupted work and feasible flexible blocks with a before-and-after preview. Dismissing keeps the existing day.",
              fallback: "Today → Replan.", defaultTime: LocalTime(hour: 12, minute: 30), defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Today → Replan"),
        .init(id: "A03", title: "Close the day", group: .dailyRhythm, execution: .local,
              trigger: "At the evening time, or when I tap Close day",
              behavior: "Compares planned and actual work, money, training, study and ideas; Keep, Move, Wait or Drop unfinished work; saves tomorrow's first step. Skipping preserves the day without bulk rollover.",
              fallback: "Today → Close day.", defaultTime: LocalTime(hour: 22, minute: 30), defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Today → Close day"),
        .init(id: "A04", title: "Thursday specs update", group: .work, execution: .local,
              trigger: "Thursday 19:00 Dubai (editable)",
              behavior: "Assembles current-week consultant updates in tables of four accounts, with outstanding dependencies listed separately. Never sends the report.",
              fallback: "Review → Specs update.", defaultTime: LocalTime(hour: 19), defaultWeekday: 5,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Review → Weekly specs update"),
        .init(id: "A05", title: "Weekly review", group: .dailyRhythm, execution: .local,
              trigger: "At my chosen weekly time",
              behavior: "Shows starred and resurfaced ideas, training adherence, course progress, expenses, career evidence and open opportunities, and offers a time for one experiment.",
              fallback: "Review → Week.", defaultTime: LocalTime(hour: 17), defaultWeekday: 6,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Review → Weekly review"),
        .init(id: "A06", title: "Meeting preparation", group: .work, execution: .local,
              trigger: "An editable lead time before an eligible meeting",
              behavior: "Offers agenda, last decision, evidence, promised documents and related ideas; deduplicated against the calendar's own alert.",
              fallback: "Open the meeting from My day.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "My day → meeting → Before"),
        .init(id: "A07", title: "Meeting debrief", group: .work, execution: .localOrShortcut,
              trigger: "A meeting ends, or I leave a selected meeting place",
              behavior: "Offers a typed or dictated debrief matched by event and time; asks when ambiguous; previews actions; suppresses duplicate time and location prompts.",
              fallback: "Meeting → Capture debrief.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: "F09",
              recipe: ShortcutRecipe(name: "Meeting follow-up", trigger: "Leave → choose the work location → any time",
                                     steps: ["Open Shortcuts → Automation → + → Leave.", "Choose the meeting location and a time range.", "Add the action Amr Daily → Prepare Meeting Debrief.", "Add Show Notification only if you want a visible prompt."],
                                     appAction: "Prepare Meeting Debrief", runImmediately: "Run Immediately is fine: the action only prepares a debrief and never writes records.",
                                     removal: "Shortcuts → Automation → swipe left → Delete. Pausing A07 here makes later runs return nothing."),
              manualPath: "Meeting → Capture debrief"),
        .init(id: "A08", title: "Departure watch", group: .phone, execution: .localOrSystem,
              trigger: "The next departure or its travel input changes",
              behavior: "Recomputes the leave time and schedules one updated alert; flags a now-impossible departure. Without maps uses my manual buffers.",
              fallback: "Departure times on My day.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Settings → Time and places → Travel time"),
        .init(id: "A09", title: "Promises, bills and renewals", group: .work, execution: .local,
              trigger: "A promise, bill, renewal or follow-up approaches its lead time",
              behavior: "Offers Done, Snooze, Reschedule or Waiting; never duplicates Apple Reminders alerts and never marks a bill paid from a due date.",
              fallback: "Commitments and Life rows.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Today → Commitments"),
        .init(id: "A10", title: "Before you say yes", group: .work, execution: .local,
              trigger: "A new commitment or a delay is proposed",
              behavior: "Shows the F03 comparison before changing anything; distinguishes imported conflicts from my proposed moves.",
              fallback: "Today → + → Check a new commitment.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F03", recipe: nil, manualPath: "My day → Before you say yes"),
        .init(id: "A11", title: "Second deferral", group: .work, execution: .local,
              trigger: "The second deliberate deferral of the same task",
              behavior: "Offers a smaller step, a dependency, a delegation record, a suitable gap or dropping it. Ordinary schedule changes are ignored.",
              fallback: "Task → Defer options.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: nil, recipe: nil, manualPath: "Task detail → Defer"),
        .init(id: "A12", title: "Productive procrastination check", group: .work, execution: .local,
              trigger: "The third unrelated completion inside a reserved block",
              behavior: "Applies F02 once per block. Silent if the pinned task is under way, blocked or reprioritised.",
              fallback: "Pinned task → Record progress.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F02", recipe: nil, manualPath: "Pinned task"),
        .init(id: "A13", title: "Focus interval", group: .dailyRhythm, execution: .local,
              trigger: "A focus interval ends or resumes",
              behavior: "Offers Continue, Finish step or Park; restores context after a capture or relaunch; never completes the parent task from a timeout.",
              fallback: "Now → session controls.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Now → Start 5 min"),
        .init(id: "A14", title: "Duration history", group: .work, execution: .local,
              trigger: "A comparable task finishes",
              behavior: "Recalculates F04 from eligible samples; a new estimate applies only to a plan I accept.",
              fallback: "Task → Time estimates.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F04", recipe: nil, manualPath: "Task detail → Estimate"),
        .init(id: "A15", title: "Capture intake", group: .ideas, execution: .localOrShortcut,
              trigger: "Text, dictation, share, Action button or Control Center",
              behavior: "Commits one capture first, then proposes F01 actions. Direct entry and Save + another stay faster than analysis.",
              fallback: "The center + button.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F01",
              recipe: ShortcutRecipe(name: "Capture on demand", trigger: "Action button, Control Center or Siri",
                                     steps: ["Settings → Action Button → Shortcut → Amr Daily → Capture Idea (iPhone 15 Pro and later).", "Or Control Center → + → Add a Control → Amr Daily → Capture.", "Or say “Capture idea in Amr Daily”."],
                                     appAction: "Capture Idea / Dictate Into Review", runImmediately: "Not an automation; runs when you press it.",
                                     removal: "Assign a different action to the button or remove the control."),
              manualPath: "Center + button"),
        .init(id: "A16", title: "Related ideas", group: .ideas, execution: .local,
              trigger: "A capture is tagged or a meeting is opened",
              behavior: "Matches confirmed project links and offers F05. Never creates a commitment from similarity alone.",
              fallback: "Ideas → Related ideas.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F05", recipe: nil, manualPath: "Ideas → Make an experiment"),
        .init(id: "A17", title: "Work Focus", group: .phone, execution: .shortcut,
              trigger: "A selected Work Focus turns on or off",
              behavior: "On start offers the pinned task and available time; on end offers a resume note. Never changes Focus settings.",
              fallback: "Now → Pinned task.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp], capability: nil,
              recipe: ShortcutRecipe(name: "Work context", trigger: "Focus → Work → When turning on / When turning off",
                                     steps: ["Shortcuts → Automation → + → Focus.", "Choose your Work Focus and When Turning On (create a second automation for When Turning Off).", "Add Amr Daily → Work Focus Changed and set State to On (or Off)."],
                                     appAction: "Work Focus Changed", runImmediately: "Run Immediately is fine: it prepares an in-app prompt only.",
                                     removal: "Delete both automations in Shortcuts; pausing A17 here ignores later runs."),
              manualPath: "Now → Pinned task"),
        .init(id: "A18", title: "Instagram check", group: .phone, execution: .shortcut,
              trigger: "Instagram opens during a work block",
              behavior: "Runs F08 once per eligible block with an optional return reminder. No reopening, surveillance or blocking.",
              fallback: "Add the Instagram Check shortcut to the Home Screen.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp], capability: "F08",
              recipe: ShortcutRecipe(name: "Instagram", trigger: "App → Instagram → Is Opened",
                                     steps: ["Shortcuts → Automation → + → App.", "Choose Instagram and Is Opened.", "Add Amr Daily → Instagram Opened.", "Choose Run Immediately or Run After Confirmation."],
                                     appAction: "Instagram Opened", runImmediately: "Run Immediately avoids an extra tap; the action asks at most once per work block.",
                                     removal: "Delete the automation in Shortcuts. Pausing A18 makes the action return immediately."),
              manualPath: "Settings → Automations → A18 → Run now"),
        .init(id: "A19", title: "CarPlay brief", group: .phone, execution: .shortcut,
              trigger: "CarPlay connects",
              behavior: "Returns a short privacy-safe spoken brief. No screen interaction while driving; skipped when disabled or private.",
              fallback: "Today → Morning brief → Read aloud.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .carPlay], capability: "F09",
              recipe: ShortcutRecipe(name: "Brief on the road", trigger: "CarPlay → Connects",
                                     steps: ["Shortcuts → Automation → + → CarPlay → Connects.", "Add Amr Daily → Get Private Brief.", "Add If → Brief has any value → Speak Text (Brief).", "Choose Run Immediately so it needs no interaction."],
                                     appAction: "Get Private Brief", runImmediately: "Run Immediately is required for hands-free use.",
                                     removal: "Delete the automation. Pausing A19 makes the brief empty, so nothing is spoken."),
              manualPath: "Today → Morning brief → Read aloud"),
        .init(id: "A20", title: "Arrive at the gym", group: .training, execution: .shortcut,
              trigger: "Arrive at the saved gym",
              behavior: "Offers the planned session and previous performance; never infers attendance from arrival.",
              fallback: "Training → Start.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .location], capability: "F09",
              recipe: ShortcutRecipe(name: "Training (arrival)", trigger: "Arrive → choose the gym",
                                     steps: ["Shortcuts → Automation → + → Arrive.", "Choose the gym location.", "Add Amr Daily → Preview Today's Workout with Source set to Arrival."],
                                     appAction: "Preview Today's Workout", runImmediately: "Run Immediately is fine: it only shows a preview and waits for Start.",
                                     removal: "Delete the automation; pausing A20 ignores later runs."),
              manualPath: "Training → Start"),
        .init(id: "A21", title: "Gym NFC tag", group: .training, execution: .shortcut,
              trigger: "Scan my chosen NFC tag",
              behavior: "Routes to the chosen template or focus action; deduplicated against arrival. Nothing personal is stored on the tag.",
              fallback: "Training → Start.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .nfc], capability: "F09",
              recipe: ShortcutRecipe(name: "Training (NFC)", trigger: "NFC → Scan → name the tag",
                                     steps: ["Shortcuts → Automation → + → NFC → Scan and name your tag.", "Add Amr Daily → Preview Today's Workout with Source set to NFC."],
                                     appAction: "Preview Today's Workout", runImmediately: "Run Immediately is fine.",
                                     removal: "Delete the automation; the tag itself stores nothing."),
              manualPath: "Training → Start"),
        .init(id: "A22", title: "Fit training to the window", group: .training, execution: .local,
              trigger: "Training approaches or the available window changes",
              behavior: "Shows gear, travel, changing and shower time; offers full, short, minimum, another slot or rest using F06; preserves fixed classes.",
              fallback: "Training → Adjust workout.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: "F06", recipe: nil, manualPath: "Training → Adjust workout"),
        .init(id: "A23", title: "Set, rest and round timers", group: .training, execution: .local,
              trigger: "A set, rest or round timer expires",
              behavior: "Advances the prompt with optional sound or haptic; survives the app being closed. Only my input records a set or round.",
              fallback: "The timer keeps its time when reopened.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.notifications], capability: nil, recipe: nil, manualPath: "Training → live session"),
        .init(id: "A24", title: "Health and WHOOP reconcile", group: .sync, execution: .system,
              trigger: "HealthKit or authorized WHOOP data becomes available",
              behavior: "Reconciles workouts and measurements against existing sessions; suggests uncertain matches; avoids double counting; keeps manual detail.",
              fallback: "Manual logging.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.health], capability: nil, recipe: nil, manualPath: "Connections → Refresh all"),
        .init(id: "A25", title: "Wallet expense", group: .money, execution: .shortcut,
              trigger: "An eligible selected Wallet card is tapped",
              behavior: "Offers an expense draft from the provided fields only; asks for missing amount and currency; checks duplicates; asks before posting.",
              fallback: "Life → Money → Add expense.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .wallet], capability: "F09",
              recipe: ShortcutRecipe(name: "Expense", trigger: "Transaction → choose the card",
                                     steps: ["Shortcuts → Automation → + → Transaction.", "Choose the card(s) and optional merchants or categories.", "Add Amr Daily → Prepare Expense and pass Amount, Merchant and Name from the Shortcut Input if offered."],
                                     appAction: "Prepare Expense", runImmediately: "Run Immediately is fine: it creates a draft that you confirm later.",
                                     removal: "Delete the automation; pausing A25 ignores later runs."),
              manualPath: "Today → ··· → Money → Log expense"),
        .init(id: "A26", title: "Receipts, CSV and budgets", group: .money, execution: .local,
              trigger: "A receipt is shared, a CSV is selected or a budget threshold is crossed",
              behavior: "Previews candidate entries and duplicates; a single chosen threshold alert per budget period; supports undo, corrections and refunds.",
              fallback: "Money → Import CSV.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: nil, recipe: nil, manualPath: "Today → ··· → Money → Import CSV"),
        .init(id: "A27", title: "Screenshot review", group: .phone, execution: .shortcut,
              trigger: "A screenshot is saved (supported iOS 27 systems)",
              behavior: "Offers local review, optional OCR, category and destination. Alternatives: Share, Paste and Pick image. No camera-roll ingestion.",
              fallback: "Share to Amr Daily, Paste, or Pick image.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .iOS27], capability: "F10",
              recipe: ShortcutRecipe(name: "Screenshot", trigger: "Screenshot (iOS 27 Shortcuts trigger, where offered)",
                                     steps: ["Shortcuts → Automation → + → Screenshot (only shown on supported iOS 27 systems).", "Add Amr Daily → Review Screenshot and pass the Shortcut Input if offered.", "If no image is passed, the app opens a review asking you to pick the screenshot."],
                                     appAction: "Review Screenshot", runImmediately: "Prefer Run After Confirmation so you choose which screenshots to review.",
                                     removal: "Delete the automation; Share to Amr Daily keeps working."),
              manualPath: "Share sheet → Amr Daily"),
        .init(id: "A28", title: "Notification capture", group: .phone, execution: .shortcut,
              trigger: "A matching notification from a chosen app (supported iOS 27 systems)",
              behavior: "Filters by app and keyword in Shortcuts; offers a draft such as linking a class booking to training; excludes sensitive categories.",
              fallback: "Paste the text into Capture.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.shortcutsApp, .iOS27], capability: "F10",
              recipe: ShortcutRecipe(name: "Notification", trigger: "Notification (iOS 27 Shortcuts trigger, where offered)",
                                     steps: ["Shortcuts → Automation → + → Notification (supported iOS 27 systems only).", "Choose one app (for example your class-booking app) and a keyword such as “booked”.", "Add Amr Daily → Review Notification and pass App, Title and Body if the trigger provides them."],
                                     appAction: "Review Notification", runImmediately: "Run After Confirmation is recommended.",
                                     removal: "Delete the automation. Banking, verification-code and medical messages are always ignored."),
              manualPath: "Capture → paste the text"),
        .init(id: "A29", title: "Refresh all sources", group: .sync, execution: .system,
              trigger: "Launch, foreground, provider change or Refresh all",
              behavior: "Imports enabled sources incrementally, shows freshness, partial success and retry; cancels pending work for disconnected sources.",
              fallback: "Connections → Refresh all.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: nil, recipe: nil, manualPath: "Connections → Refresh all"),
        .init(id: "A30", title: "Email follow-ups", group: .sync, execution: .system,
              trigger: "An approved flagged email or selected label changes",
              behavior: "When permitted, surfaces a source-linked follow-up proposal from the minimum fields; offers manual sharing when access is restricted.",
              fallback: "Share an email to Amr Daily.", defaultTime: nil, defaultWeekday: nil,
              requirements: [.mail], capability: nil, recipe: nil, manualPath: "Mail share sheet → Amr Daily"),
        .init(id: "A31", title: "Travel and time zones", group: .sync, execution: .localOrSystem,
              trigger: "Travel, day boundary, time-zone or clock change",
              behavior: "Preserves fixed instants, date-only records and home-time reporting; rebuilds alerts and widget entries; shows travel conflicts.",
              fallback: "Settings → Time → Rebuild alerts.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: nil, recipe: nil, manualPath: "Settings → Time and places"),
        .init(id: "A32", title: "Career evidence", group: .work, execution: .local,
              trigger: "A goal or achievement is reviewed",
              behavior: "Recalculates F07, flags opportunities without a next step and offers an evidence-based career note. No income, probabilities or value without evidence.",
              fallback: "Review → Career progress.", defaultTime: nil, defaultWeekday: nil,
              requirements: [], capability: "F07", recipe: nil, manualPath: "Review → Career")
    ]
}
