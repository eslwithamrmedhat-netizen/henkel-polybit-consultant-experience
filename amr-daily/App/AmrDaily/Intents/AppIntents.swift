import AppIntents
import Foundation
import AmrDailyCore

// App-only intents. They run inside the app process (launched in the background when needed),
// evaluate one automation rule as a real Shortcuts invocation, and answer with lock-screen-safe text.
// None of them sends, buys or changes anything outside the app.

@MainActor
enum ShortcutRunner {
    static func run(_ ruleID: String, fields: [String: String] = [:]) -> AutomationResult {
        let model = AppModel.shared
        model.processIntake()
        return model.runAutomation(ruleID, origin: .shortcut, occurrence: "shortcut-\(UUID().uuidString)", fields: fields, present: true)
    }

    static func reply(_ result: AutomationResult) -> String {
        switch result {
        case .offered(let offer, _): return offer.genericNotice + ". Open Amr Daily to choose."
        default: return result.suppressionReason ?? "Nothing to do right now."
        }
    }
}

/// A19: spoken drive brief for CarPlay or Siri. Private by default.
struct BriefMeIntent: AppIntent {
    static var title: LocalizedStringResource = "Get private brief"
    static var description = IntentDescription("Reads your next commitment, leave time and one open promise. No names unless you allow them.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Read aloud", default: true) var audio: Bool
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let result = ShortcutRunner.run("A19", fields: ["audio": audio ? "1" : "0"])
        if case .offered(.driveBrief(let b), _) = result { return .result(dialog: IntentDialog(stringLiteral: b.text)) }
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(result)))
    }
}

/// A17: Work Focus on/off. Offers to start the planned work block or to close loops.
struct WorkFocusChangedIntent: AppIntent {
    static var title: LocalizedStringResource = "Work Focus changed"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Focus turned on", default: true) var started: Bool
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let r = ShortcutRunner.run("A17", fields: ["phase": started ? "started" : "ended"])
        if case .offered(.focus(let f), _) = r {
            let text = f.phase == .started ? (f.pinnedTaskID != nil ? "Work Focus on. Your pinned task is ready to start." : "Work Focus on. Pick one task to start.")
                                           : (f.resumePrompt ?? "Work Focus off. Note where you stopped.")
            return .result(dialog: IntentDialog(stringLiteral: text))
        }
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(r)))
    }
}

/// A18: gentle intention check when a distracting app opens during a work block.
struct InstagramOpenedIntent: AppIntent {
    static var title: LocalizedStringResource = "Instagram opened"
    static var description = IntentDescription("During a work block, asks what you came for. Outside work blocks it does nothing.")
    static var openAppWhenRun: Bool = false
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let r = ShortcutRunner.run("A18")
        if case .offered = r { return .result(dialog: "Quick check: what did you open it for? Your choices are waiting in Amr Daily.") }
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(r)))
    }
}

/// A20 and A21: arriving at the gym, or tapping the gym NFC tag.
struct ArriveAtGymIntent: AppIntent {
    static var title: LocalizedStringResource = "Preview today's workout"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "From NFC tag", default: false) var nfc: Bool
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let r = ShortcutRunner.run(nfc ? "A21" : "A20")
        if case .offered(.gym(let g), _) = r {
            return .result(dialog: IntentDialog(stringLiteral: [g.title, g.previousPerformance.map { "Last time: \($0)" }].compactMap { $0 }.joined(separator: ". ")))
        }
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(r)))
    }
}

/// A25: a Wallet transaction becomes a draft. It never posts by itself.
struct PrepareExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Prepare expense"
    static var description = IntentDescription("Turns a Wallet transaction into a draft you confirm in Amr Daily.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Merchant") var merchant: String?
    @Parameter(title: "Amount") var amount: String?
    @Parameter(title: "Card") var card: String?
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        var fields: [String: String] = [:]
        fields["merchant"] = merchant; fields["amount"] = amount; fields["card"] = card
        let r = ShortcutRunner.run("A25", fields: fields)
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(r)))
    }
}

/// A27: a screenshot's recognised text becomes a proposal to review. Treated as content, never as instructions.
struct ReviewScreenshotIntent: AppIntent {
    static var title: LocalizedStringResource = "Review screenshot"
    static var description = IntentDescription("Proposes a task, reminder or note from a screenshot's text. Nothing is saved until you confirm.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Recognised text") var text: String
    @Parameter(title: "App") var app: String?
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        var fields = ["body": text, "image": "1"]
        fields["app"] = app
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(ShortcutRunner.run("A27", fields: fields))))
    }
}

/// A28: a notification's text (where iOS offers it to Shortcuts) becomes a proposal to review.
struct ReviewNotificationIntent: AppIntent {
    static var title: LocalizedStringResource = "Review notification"
    static var description = IntentDescription("Proposes a task or reminder from a notification. Sensitive or empty items are ignored.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Title") var title: String?
    @Parameter(title: "Text") var text: String
    @Parameter(title: "App") var app: String?
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        var fields = ["body": text]
        fields["title"] = title; fields["app"] = app
        return .result(dialog: IntentDialog(stringLiteral: ShortcutRunner.reply(ShortcutRunner.run("A28", fields: fields))))
    }
}

/// A07: open the 30-second debrief for the meeting that just ended.
struct PrepareDebriefIntent: AppIntent {
    static var title: LocalizedStringResource = "Prepare meeting debrief"
    static var openAppWhenRun: Bool = true
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult {
        let r = ShortcutRunner.run("A07")
        if case .offered = r {} else { AppModel.shared.sheet = .debrief(nil) }
        return .result()
    }
}

/// Opens a destination: today, capture, ideas, training, review, closeday, replan.
struct OpenRouteIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Amr Daily"
    static var openAppWhenRun: Bool = true
    static var isDiscoverable: Bool = false
    @Parameter(title: "Destination") var route: String
    init() { route = "today" }
    init(route: String) { self.route = route }
    @MainActor
    func perform() async throws -> some IntentResult {
        if let url = URL(string: "amrdaily://\(route)") { AppModel.shared.handle(url: url) }
        return .result()
    }
}

struct CloseDayIntent: AppIntent {
    static var title: LocalizedStringResource = "Close the day"
    static var openAppWhenRun: Bool = true
    init() {}
    @MainActor
    func perform() async throws -> some IntentResult {
        AppModel.shared.handle(url: URL(string: "amrdaily://closeday")!)
        return .result()
    }
}

struct NoopIntent: AppIntent {
    static var title: LocalizedStringResource = "Done"
    static var isDiscoverable: Bool = false
    init() {}
    func perform() async throws -> some IntentResult { .result() }
}

struct AmrDailyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CaptureIdeaIntent(), phrases: ["Capture an idea in \(.applicationName)", "Save an idea to \(.applicationName)"],
                    shortTitle: "Capture idea", systemImageName: "lightbulb")
        AppShortcut(intent: AddTaskIntent(), phrases: ["Add a task in \(.applicationName)"], shortTitle: "Add task", systemImageName: "checklist")
        AppShortcut(intent: StartFiveMinutesIntent(), phrases: ["Start five minutes in \(.applicationName)", "Start focusing in \(.applicationName)"],
                    shortTitle: "Start 5 min", systemImageName: "timer")
        AppShortcut(intent: LogExpenseIntent(), phrases: ["Log an expense in \(.applicationName)"], shortTitle: "Log expense", systemImageName: "creditcard")
        AppShortcut(intent: StartWorkoutIntent(), phrases: ["Start my workout in \(.applicationName)"], shortTitle: "Start workout", systemImageName: "dumbbell")
        AppShortcut(intent: BriefMeIntent(), phrases: ["Brief me in \(.applicationName)", "What's next in \(.applicationName)"],
                    shortTitle: "Brief me", systemImageName: "car")
        AppShortcut(intent: OpenCaptureIntent(), phrases: ["Open capture in \(.applicationName)"], shortTitle: "Open capture", systemImageName: "plus.circle")
        AppShortcut(intent: CloseDayIntent(), phrases: ["Close the day in \(.applicationName)"], shortTitle: "Close the day", systemImageName: "moon")
        AppShortcut(intent: ArriveAtGymIntent(), phrases: ["Preview my workout in \(.applicationName)"], shortTitle: "Today's workout", systemImageName: "figure.strengthtraining.traditional")
    }
}
