import Foundation
import AmrDailyCore

/// Paths shared by the app, widgets and the share extension. Falls back to a private folder when the
/// App Group is not provisioned (for example an unsigned simulator build), so nothing crashes.
enum AppGroup {
    static var identifier: String {
        (Bundle.main.object(forInfoDictionaryKey: "AmrAppGroup") as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "group.com.example.amrdaily"
    }

    static var isProvisioned: Bool {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier) != nil
    }

    static var containerURL: URL {
        if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier) { return url }
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("AmrDailyShared", isDirectory: true)
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base
    }

    static var intakeURL: URL { containerURL.appendingPathComponent("Intake", isDirectory: true) }
    static var widgetSnapshotURL: URL { containerURL.appendingPathComponent(WidgetSnapshot.fileName) }

    static func profileURL(_ kind: ProfileKind) -> URL {
        let url = containerURL.appendingPathComponent("Profiles", isDirectory: true).appendingPathComponent(kind.rawValue, isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    static var defaults: UserDefaults { UserDefaults(suiteName: identifier) ?? .standard }

    /// A route the app should open the next time it becomes active (set by an intent that opens the app).
    static func setPendingRoute(_ route: String) { defaults.set(route, forKey: "pendingRoute") }
    static func takePendingRoute() -> String? {
        let r = defaults.string(forKey: "pendingRoute"); defaults.removeObject(forKey: "pendingRoute"); return r
    }
}

enum WidgetStore {
    static func encoder() -> JSONEncoder {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; return e
    }
    static func decoder() -> JSONDecoder {
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d
    }
    static func read() -> WidgetSnapshot? {
        guard let data = try? Data(contentsOf: AppGroup.widgetSnapshotURL) else { return nil }
        return try? decoder().decode(WidgetSnapshot.self, from: data)
    }
    static func write(_ snapshot: WidgetSnapshot) {
        guard let data = try? encoder().encode(snapshot) else { return }
        try? data.write(to: AppGroup.widgetSnapshotURL, options: .atomic)
    }
}

/// Everything written outside the app process goes through the intake queue: one atomic file per item,
/// applied exactly once by the app (idempotency key per item).
enum Intake {
    /// Set by the app at launch so an intent running inside the app process is applied immediately.
    nonisolated(unsafe) static var onEnqueue: (@Sendable () -> Void)?

    @discardableResult
    static func enqueue(_ payload: IntakePayload, origin: String) throws -> IntakeItem {
        let item = IntakeItem(id: UUID(), createdAt: Date(), origin: origin, payload: payload)
        try IntakeQueue(directory: AppGroup.intakeURL).enqueue(item)
        onEnqueue?()
        return item
    }
}
