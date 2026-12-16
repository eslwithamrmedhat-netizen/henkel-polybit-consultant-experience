import AppIntents
import Foundation
import WidgetKit
import AmrDailyCore

// Intents used by widgets, the Control Center control, the Live Activity, Siri and Shortcuts.
// They never touch the store directly: each writes one intake item that the app applies exactly once.

struct StartFiveMinutesIntent: AppIntent {
    static var title: LocalizedStringResource = "Start five minutes"
    static var description = IntentDescription("Starts a five-minute focus timer on your current task.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Task ID") var taskID: String?

    init() {}
    init(taskID: UUID?) { self.taskID = taskID?.uuidString }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        try Intake.enqueue(.action(.startFocus(taskID: taskID.flatMap(UUID.init(uuidString:)), minutes: 5)), origin: "intent")
        if var w = WidgetStore.read() {
            let end = Date().addingTimeInterval(300)
            w.timerEnd = end; w.timerPaused = false; w.timerRemainingSeconds = 300
            WidgetStore.write(w)
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result(dialog: "Five minutes started.")
    }
}

struct PauseTimerIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pause timer"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Timer ID") var timerID: String
    init() { timerID = "" }
    init(timerID: UUID) { self.timerID = timerID.uuidString }
    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: timerID) { try Intake.enqueue(.action(.pauseTimer(timerID: id)), origin: "liveActivity") }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct ResumeTimerIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Resume timer"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Timer ID") var timerID: String
    init() { timerID = "" }
    init(timerID: UUID) { self.timerID = timerID.uuidString }
    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: timerID) { try Intake.enqueue(.action(.resumeTimer(timerID: id)), origin: "liveActivity") }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct CaptureIdeaIntent: AppIntent {
    static var title: LocalizedStringResource = "Capture idea"
    static var description = IntentDescription("Saves text to your Amr Daily inbox. Nothing is sent anywhere.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Idea", requestValueDialog: "What's the idea?") var text: String
    init() {}
    func perform() async throws -> some IntentResult & ProvidesDialog {
        try Intake.enqueue(.capture(text: text, source: .shortcut, attachments: [], projectHint: nil), origin: "shortcut")
        return .result(dialog: "Saved to your inbox.")
    }
}

struct AddTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "Add task"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Task", requestValueDialog: "What do you need to do?") var title: String
    init() {}
    func perform() async throws -> some IntentResult & ProvidesDialog {
        try Intake.enqueue(.action(.addTask(title: title)), origin: "shortcut")
        return .result(dialog: "Task added.")
    }
}

struct LogExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Log expense"
    static var description = IntentDescription("Logs an expense in your local ledger. A missing amount becomes a draft.")
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Amount") var amount: Double?
    @Parameter(title: "Currency", default: "AED") var currency: String
    @Parameter(title: "Merchant") var merchant: String?
    @Parameter(title: "Category") var category: String?
    init() {}
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let code = currency.uppercased()
        let minor = amount.map { Int64(($0 * Double(Money.scale(for: code))).rounded()) }
        try Intake.enqueue(.action(.logExpense(minorUnits: minor, currency: code, merchant: merchant, category: category)), origin: "shortcut")
        return .result(dialog: IntentDialog(stringLiteral: amount == nil ? "Draft saved. Add the amount in Amr Daily." : "Expense logged."))
    }
}

struct OpenCaptureIntent: AppIntent {
    static var title: LocalizedStringResource = "Open capture"
    static var description = IntentDescription("Opens Amr Daily straight to capture. Assign it to the Action button.")
    static var openAppWhenRun: Bool = true
    init() {}
    func perform() async throws -> some IntentResult {
        AppGroup.setPendingRoute("capture")
        return .result()
    }
}

struct StartWorkoutIntent: AppIntent {
    static var title: LocalizedStringResource = "Start workout"
    static var description = IntentDescription("Starts today's planned session and opens the logger.")
    static var openAppWhenRun: Bool = true
    init() {}
    func perform() async throws -> some IntentResult {
        try Intake.enqueue(.action(.startWorkout(sessionID: nil)), origin: "shortcut")
        AppGroup.setPendingRoute("workout")
        return .result()
    }
}
