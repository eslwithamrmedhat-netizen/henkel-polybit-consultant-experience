import Foundation

/// Actions that widgets, controls, Live Activities and intents can request without opening the app.
public enum QuickAction: Codable, Hashable, Sendable {
    case startFocus(taskID: UUID?, minutes: Int)
    case markTaskDone(taskID: UUID)
    case pauseTimer(timerID: UUID)
    case resumeTimer(timerID: UUID)
    case finishTimer(timerID: UUID)
    case startWorkout(sessionID: UUID?)
    /// Logged by me through Shortcuts or a widget. A missing amount becomes a draft; a likely duplicate becomes a draft.
    case logExpense(minorUnits: Int64?, currency: String, merchant: String?, category: String?)
    case addTask(title: String)
}

/// A system or Shortcut signal for an automation rule. Fields carry only what the trigger provided.
public struct AutomationSignal: Codable, Hashable, Sendable {
    public var ruleID: String
    public var fields: [String: String]
    public var receivedAt: Date
    public var simulated: Bool
    public init(ruleID: String, fields: [String: String] = [:], receivedAt: Date, simulated: Bool = false) {
        self.ruleID = ruleID; self.fields = fields; self.receivedAt = receivedAt; self.simulated = simulated
    }
}

public enum IntakePayload: Codable, Hashable, Sendable {
    case capture(text: String, source: CaptureSource, attachments: [AttachmentRef], projectHint: String?)
    case action(QuickAction)
    case signal(AutomationSignal)
}

public struct IntakeItem: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var createdAt: Date
    public var origin: String
    public var payload: IntakePayload
    public init(id: UUID, createdAt: Date, origin: String, payload: IntakePayload) {
        self.id = id; self.createdAt = createdAt; self.origin = origin; self.payload = payload
    }

    public var idempotencyKey: String { "intake:\(id.uuidString)" }
}

/// A folder of one-file-per-item JSON envelopes inside the App Group. Extensions only append; the app
/// drains. Each file is written atomically, so an interrupted write never corrupts another item, and a
/// replayed file is ignored by its idempotency key.
public struct IntakeQueue: Sendable {
    public let directory: URL

    public init(directory: URL) { self.directory = directory }

    public func enqueue(_ item: IntakeItem) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let name = String(format: "%.6f", item.createdAt.timeIntervalSince1970) + "-" + item.id.uuidString + ".json"
        let data = try SnapshotCodec.encoder().encode(item)
        #if os(iOS)
        try data.write(to: directory.appendingPathComponent(name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try data.write(to: directory.appendingPathComponent(name), options: [.atomic])
        #endif
    }

    /// Pending items in arrival order. Unreadable files are skipped and reported by name.
    public func pending() -> (items: [IntakeItem], unreadable: [String]) {
        let fm = FileManager.default
        guard let names = try? fm.contentsOfDirectory(atPath: directory.path) else { return ([], []) }
        var items: [IntakeItem] = []
        var bad: [String] = []
        for name in names.sorted() where name.hasSuffix(".json") {
            let url = directory.appendingPathComponent(name)
            if let data = try? Data(contentsOf: url), let item = try? SnapshotCodec.decoder().decode(IntakeItem.self, from: data) {
                items.append(item)
            } else {
                bad.append(name)
            }
        }
        return (items, bad)
    }

    public func remove(_ id: UUID) {
        let fm = FileManager.default
        guard let names = try? fm.contentsOfDirectory(atPath: directory.path) else { return }
        for name in names where name.contains(id.uuidString) {
            try? fm.removeItem(at: directory.appendingPathComponent(name))
        }
    }
}

public enum IntakeOutcome: Sendable {
    case captured(UUID)
    case applied(String)
    case automation(AutomationResult)
    case duplicate
    case ignored(String)
}

public extension Snapshot {
    /// Applies one intake item exactly once. Stale actions (a timer already finished, a task already
    /// done) are ignored safely instead of repeating a write.
    mutating func processIntake(_ item: IntakeItem, env: ActionEnv, inputs: AutomationInputs = AutomationInputs()) -> IntakeOutcome {
        guard claim(item.idempotencyKey, at: env.now) else { return .duplicate }
        switch item.payload {
        case let .capture(text, source, attachments, projectHint):
            let project = projectHint.flatMap { hint in projects.first { TextNormalizer.normalize($0.name) == TextNormalizer.normalize(hint) } }
            if case .saved(let c) = commitCapture(text: text, source: source, env: env, projectID: project?.id, attachments: attachments, id: item.id) {
                return .captured(c.id)
            }
            return .ignored("Empty capture")
        case .action(let action):
            switch action {
            case let .startFocus(taskID, minutes):
                if let taskID, task(taskID)?.status.isOpen != true { return .ignored("Task is no longer open") }
                _ = startFocus(taskID: taskID, minutes: minutes, env: env)
                return .applied("Started")
            case .markTaskDone(let id):
                guard task(id)?.status.isOpen == true else { return .ignored("Already done") }
                completeTask(id, env: env)
                return .applied("Done")
            case .pauseTimer(let id):
                guard timer(id)?.state == .running else { return .ignored("Timer not running") }
                pauseTimer(id, env: env); return .applied("Paused")
            case .resumeTimer(let id):
                guard timer(id)?.state == .paused else { return .ignored("Timer not paused") }
                resumeTimer(id, env: env); return .applied("Resumed")
            case .finishTimer(let id):
                guard timer(id)?.isActive == true else { return .ignored("Timer already ended") }
                finishTimer(id, stepDone: false, env: env); return .applied("Finished")
            case .startWorkout(let sid):
                _ = startWorkout(sessionID: sid, env: env); return .applied("Workout started")
            case let .logExpense(minor, currency, merchant, category):
                let amount = minor.map { Money(minorUnits: $0, currency: currency) }
                let duplicate = Ledger.findDuplicate(amount: amount, merchant: merchant, at: env.now, in: self)
                let cat = category ?? BilingualParser.category(for: merchant ?? "")
                _ = postExpense(amount: amount, category: cat, merchant: merchant, at: env.now, source: .manual,
                                status: duplicate == nil ? .posted : .draft, env: env)
                if duplicate != nil { return .applied("Saved as a draft: looks like an existing expense") }
                return .applied(amount == nil ? "Draft saved: add the amount" : "Expense logged")
            case .addTask(let title):
                let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !t.isEmpty else { return .ignored("Empty task") }
                _ = addTask(t, env: env, area: .personal)
                return .applied("Task added")
            }
        case .signal(let signal):
            let event = AutomationEvent(ruleID: signal.ruleID, origin: signal.simulated ? .simulated : .shortcut,
                                        occurrence: signal.fields["occurrence"] ?? item.id.uuidString, fields: signal.fields)
            return .automation(AutomationEngine.run(event, snapshot: &self, env: env, inputs: inputs))
        }
    }
}
