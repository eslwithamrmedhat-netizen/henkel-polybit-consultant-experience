import Foundation

/// Actions that widgets, controls, Live Activities and intents can request without opening the app.
public enum QuickAction: Codable, Hashable, Sendable {
    case startFocus(taskID: UUID?, minutes: Int)
    case markTaskDone(taskID: UUID)
    case pauseTimer(timerID: UUID)
    case resumeTimer(timerID: UUID)
    case finishTimer(timerID: UUID)
    case startWorkout(sessionID: UUID?)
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
