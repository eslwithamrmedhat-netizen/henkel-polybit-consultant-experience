import Foundation

// MARK: - Provider-neutral import records (A29, A30)

public struct ExternalEvent: Hashable, Sendable {
    public var externalID: String
    public var calendarID: String?
    public var title: String
    public var start: Date
    public var end: Date
    public var isAllDay: Bool
    public var location: String?
    public var revision: String?
    public var occurrenceStart: Date?
    public var isWork: Bool
    public var link: String?
    public init(externalID: String, calendarID: String? = nil, title: String, start: Date, end: Date, isAllDay: Bool = false,
                location: String? = nil, revision: String? = nil, occurrenceStart: Date? = nil, isWork: Bool = true, link: String? = nil) {
        self.externalID = externalID; self.calendarID = calendarID; self.title = title; self.start = start; self.end = end
        self.isAllDay = isAllDay; self.location = location; self.revision = revision; self.occurrenceStart = occurrenceStart
        self.isWork = isWork; self.link = link
    }
}

public struct ExternalReminder: Hashable, Sendable {
    public var externalID: String
    public var title: String
    public var due: Date?
    public var hasAlarm: Bool
    public var completed: Bool
    public var revision: String?
    public init(externalID: String, title: String, due: Date?, hasAlarm: Bool, completed: Bool = false, revision: String? = nil) {
        self.externalID = externalID; self.title = title; self.due = due; self.hasAlarm = hasAlarm; self.completed = completed; self.revision = revision
    }
}

public struct ProviderBatch: Sendable {
    public var kind: ConnectionKind
    public var events: [ExternalEvent]
    public var reminders: [ExternalReminder]
    public var workouts: [WorkoutLog]
    public var measurements: [Measurement]
    public var emails: [IncomingSignal]
    /// True when the batch is the full window (enables detecting removals); false for incremental pages.
    public var complete: Bool
    public var window: TimeSpan?
    public init(kind: ConnectionKind, events: [ExternalEvent] = [], reminders: [ExternalReminder] = [], workouts: [WorkoutLog] = [],
                measurements: [Measurement] = [], emails: [IncomingSignal] = [], complete: Bool = false, window: TimeSpan? = nil) {
        self.kind = kind; self.events = events; self.reminders = reminders; self.workouts = workouts
        self.measurements = measurements; self.emails = emails; self.complete = complete; self.window = window
    }
}

public enum ProviderFailure: Error, Hashable, Sendable {
    case denied, restricted, unavailable, needsBackend, network(String), revoked
    public var status: ConnectionStatus {
        switch self {
        case .denied, .revoked: return .denied
        case .restricted: return .restricted
        case .unavailable: return .unavailable
        case .needsBackend: return .needsBackend
        case .network: return .error
        }
    }
    public var message: String {
        switch self {
        case .denied: return "Access was declined. Open Settings to allow it."
        case .revoked: return "Access was turned off. Imported items stay local and read-only."
        case .restricted: return "Access is restricted on this device."
        case .unavailable: return "Not available on this device."
        case .needsBackend: return "Needs a configured token service before it can be connected."
        case .network(let m): return "Couldn't refresh: \(m)"
        }
    }
}

/// Async source adapters live in the app layer (EventKit, HealthKit, Graph, Gmail, WHOOP).
public protocol SourceProvider: Sendable {
    var kind: ConnectionKind { get }
    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch
}

public struct SyncReport: Hashable, Sendable {
    public var kind: ConnectionKind
    public var added: Int = 0
    public var updated: Int = 0
    public var removedAtSource: Int = 0
    public var unchanged: Int = 0
    public var failed: ProviderFailure?
    public var proposals: Int = 0
    public var localOnlyNote: String?
    public init(kind: ConnectionKind) { self.kind = kind }
}

public enum SyncReconciler {
    static func provider(for kind: ConnectionKind) -> Provider {
        switch kind {
        case .calendar: return .eventKitCalendar
        case .reminders: return .eventKitReminders
        case .health: return .healthKit
        case .whoop: return .whoop
        case .outlookMail: return .outlookMail
        case .gmail: return .gmail
        default: return .shortcut
        }
    }
}

public extension Snapshot {
    /// Applies a provider batch incrementally and idempotently. Imported events are keyed by
    /// provider, calendar, ID and occurrence start, so identical recurring events stay distinct.
    @discardableResult
    mutating func applyProviderBatch(_ batch: ProviderBatch, env: ActionEnv) -> SyncReport {
        var report = SyncReport(kind: batch.kind)
        guard connection(batch.kind).enabled else { report.localOnlyNote = "Source is off; nothing imported"; return report }
        let provider = SyncReconciler.provider(for: batch.kind)
        var seenKeys: Set<String> = []
        for e in batch.events {
            var source = ExternalSource(provider: provider, externalID: e.externalID, containerID: e.calendarID)
            source.occurrenceStart = e.occurrenceStart ?? e.start
            source.externalRevision = e.revision
            source.lastSyncedAt = env.now
            source.syncState = .synced
            source.sourceLink = e.link
            let key = source.occurrenceKey
            seenKeys.insert(key)
            if let i = blocks.firstIndex(where: { $0.source?.occurrenceKey == key }) {
                let b = blocks[i]
                if b.start == e.start && b.end == e.end && b.title == e.title && b.source?.externalRevision == e.revision && b.source?.syncState == .synced {
                    report.unchanged += 1; continue
                }
                if b.start != e.start || b.end != e.end {
                    blocks[i].revisions.append(BlockRevision(at: env.now, start: b.start, end: b.end, reason: "Changed at source"))
                }
                blocks[i].title = e.title; blocks[i].start = e.start; blocks[i].end = e.end; blocks[i].location = e.location
                blocks[i].isAllDay = e.isAllDay; blocks[i].source = source
                report.updated += 1
            } else {
                var b = TimeBlock(id: env.ids.next(), title: e.title, kind: .fixed, category: .meeting, start: e.start, end: e.end,
                                  timeZoneID: env.ctx.timeZoneID, buffers: BufferSpec(prep: e.isWork ? preferences.meetingPrepMinutes : 0),
                                  area: e.isWork ? .work : .personal)
                b.isAllDay = e.isAllDay
                b.location = e.location
                b.source = source
                b.isDemo = profileKind == .demo
                blocks.append(b)
                report.added += 1
            }
        }
        if batch.complete, let window = batch.window, !batch.events.isEmpty || batch.kind == .calendar {
            for i in blocks.indices where blocks[i].source?.provider == provider && window.contains(blocks[i].start) {
                if let key = blocks[i].source?.occurrenceKey, !seenKeys.contains(key), blocks[i].source?.syncState != .removedAtSource {
                    blocks[i].source?.syncState = .removedAtSource
                    report.removedAtSource += 1
                }
            }
        }
        for r in batch.reminders {
            var source = ExternalSource(provider: provider, externalID: r.externalID)
            source.externalRevision = r.revision; source.lastSyncedAt = env.now
            if let i = reminders.firstIndex(where: { $0.source?.externalID == r.externalID && $0.source?.provider == provider }) {
                reminders[i].title = r.title
                if let due = r.due { reminders[i].fireAt = due }
                reminders[i].alertOwnedByAppleReminders = r.hasAlarm
                if r.completed { reminders[i].status = .done }
                reminders[i].source = source
                report.updated += 1
            } else if let due = r.due, !r.completed {
                var item = ReminderItem(id: env.ids.next(), title: r.title, fireAt: due, timeZoneID: env.ctx.timeZoneID, kind: .task, createdAt: env.now)
                item.alertOwnedByAppleReminders = r.hasAlarm
                item.source = source
                item.isDemo = profileKind == .demo
                reminders.append(item)
                report.added += 1
            }
        }
        if !batch.workouts.isEmpty {
            let o = importWorkouts(batch.workouts, env: env)
            report.added += o.added + o.linked + o.needsReview
            report.unchanged += o.skippedDuplicates
            report.proposals += o.needsReview
        }
        if !batch.measurements.isEmpty { report.added += importMeasurements(batch.measurements, env: env) }
        // A30: flagged emails become proposals only (never tasks without my approval).
        report.proposals += batch.emails.count
        updateConnection(batch.kind) {
            $0.status = .connected; $0.lastAttempt = env.now; $0.lastSuccessfulRefresh = env.now; $0.lastError = nil
            $0.importedCount += report.added
        }
        return report
    }

    /// A failed refresh keeps every local record; imported items stay visible with their last sync time.
    @discardableResult
    mutating func recordProviderFailure(_ kind: ConnectionKind, _ failure: ProviderFailure, env: ActionEnv) -> SyncReport {
        var report = SyncReport(kind: kind)
        report.failed = failure
        let provider = SyncReconciler.provider(for: kind)
        let localCount = blocks.filter { $0.source?.provider == provider }.count + reminders.filter { $0.source?.provider == provider }.count
        report.localOnlyNote = "\(localCount) imported item\(localCount == 1 ? "" : "s") remain local and read-only; local tasks, notes and plans are unaffected"
        updateConnection(kind) { $0.status = failure.status; $0.lastAttempt = env.now; $0.lastError = failure.message }
        if failure == .revoked || failure == .denied {
            for i in blocks.indices where blocks[i].source?.provider == provider && blocks[i].source?.syncState == .pendingWrite {
                blocks[i].source?.syncState = .writeFailed
            }
        }
        return report
    }

    /// Disconnecting stops processing and keeps imported items only if I choose.
    mutating func disconnectSource(_ kind: ConnectionKind, removeImported: Bool, env: ActionEnv) {
        updateConnection(kind) { $0.status = .disconnected; $0.enabled = false; $0.lastAttempt = env.now }
        let provider = SyncReconciler.provider(for: kind)
        if removeImported {
            blocks.removeAll { $0.source?.provider == provider }
            reminders.removeAll { $0.source?.provider == provider }
        } else {
            for i in blocks.indices where blocks[i].source?.provider == provider { blocks[i].source?.syncState = .localOnly }
        }
    }

    mutating func enableSource(_ kind: ConnectionKind, status: ConnectionStatus) {
        updateConnection(kind) { $0.enabled = status == .connected; $0.status = status }
    }
}

// MARK: - Refresh-all orchestration

public struct RefreshAllResult: Sendable {
    public var reports: [SyncReport]
    public var partial: Bool { reports.contains { $0.failed != nil } && reports.contains { $0.failed == nil } }
}

public enum RefreshAll {
    /// Fetches every enabled source concurrently. Cancellation drops results for sources
    /// disconnected while the fetch was running.
    public static func fetch(_ providers: [any SourceProvider], enabled: Set<ConnectionKind>, since: [ConnectionKind: Date],
                             window: TimeSpan) async -> [(ConnectionKind, Result<ProviderBatch, ProviderFailure>)] {
        await withTaskGroup(of: (ConnectionKind, Result<ProviderBatch, ProviderFailure>).self) { group in
            for p in providers where enabled.contains(p.kind) {
                group.addTask {
                    if Task.isCancelled { return (p.kind, .failure(.network("Cancelled"))) }
                    do { return (p.kind, .success(try await p.fetch(since: since[p.kind], window: window))) }
                    catch let f as ProviderFailure { return (p.kind, .failure(f)) }
                    catch { return (p.kind, .failure(.network(String(describing: type(of: error))))) }
                }
            }
            var out: [(ConnectionKind, Result<ProviderBatch, ProviderFailure>)] = []
            for await r in group { out.append(r) }
            return out.sorted { $0.0.rawValue < $1.0.rawValue }
        }
    }

    /// Applies fetched results to the snapshot, skipping sources that were disconnected meanwhile.
    public static func apply(_ results: [(ConnectionKind, Result<ProviderBatch, ProviderFailure>)], to snapshot: inout Snapshot, env: ActionEnv) -> RefreshAllResult {
        var reports: [SyncReport] = []
        for (kind, result) in results {
            guard snapshot.connection(kind).enabled else { continue }
            switch result {
            case .success(let batch): reports.append(snapshot.applyProviderBatch(batch, env: env))
            case .failure(let f): reports.append(snapshot.recordProviderFailure(kind, f, env: env))
            }
        }
        return RefreshAllResult(reports: reports)
    }
}
