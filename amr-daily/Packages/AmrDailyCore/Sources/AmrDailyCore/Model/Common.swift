import Foundation

public enum Area: String, Codable, Hashable, Sendable, CaseIterable {
    case work, personal
}

public enum RecordKind: String, Codable, Hashable, Sendable, CaseIterable {
    case capture, idea, note, task, reminder, decision, timeBlock, meeting, experiment
    case plannedSession, workoutLog, workoutTemplate, measurement, expense, budget, bill, savingsGoal
    case project, account, workEvent, opportunity, achievement, lifeItem
}

/// A typed pointer to any record. One record keeps one identity across all views.
public struct RecordRef: Codable, Hashable, Sendable {
    public var kind: RecordKind
    public var id: UUID
    public init(_ kind: RecordKind, _ id: UUID) { self.kind = kind; self.id = id }
}

/// Where an imported record came from. Local-only records have no source.
public enum Provider: String, Codable, Hashable, Sendable, CaseIterable {
    case eventKitCalendar, eventKitReminders, healthKit, whoop, outlookMail, gmail, csv, wallet, shortcut, shareExtension
}

public enum SyncState: String, Codable, Hashable, Sendable {
    case synced, pendingWrite, writeFailed, conflict, removedAtSource, localOnly
}

public struct ExternalSource: Codable, Hashable, Sendable {
    public var provider: Provider
    public var accountID: String?
    public var externalID: String
    public var containerID: String?
    /// For a recurring series, the original start of this occurrence.
    public var occurrenceStart: Date?
    public var externalRevision: String?
    public var lastSyncedAt: Date?
    public var syncState: SyncState
    public var sourceLink: String?

    public init(provider: Provider, accountID: String? = nil, externalID: String, containerID: String? = nil,
                occurrenceStart: Date? = nil, externalRevision: String? = nil, lastSyncedAt: Date? = nil,
                syncState: SyncState = .synced, sourceLink: String? = nil) {
        self.provider = provider; self.accountID = accountID; self.externalID = externalID
        self.containerID = containerID; self.occurrenceStart = occurrenceStart
        self.externalRevision = externalRevision; self.lastSyncedAt = lastSyncedAt
        self.syncState = syncState; self.sourceLink = sourceLink
    }

    /// Identity of one occurrence: identical recurring events stay distinct.
    public var occurrenceKey: String {
        let occ = occurrenceStart.map { String(Int($0.timeIntervalSince1970)) } ?? "-"
        return "\(provider.rawValue)|\(accountID ?? "-")|\(externalID)|\(occ)"
    }
}

public struct AttachmentRef: Codable, Hashable, Sendable, Identifiable {
    public enum Kind: String, Codable, Sendable { case url, image, pdf, file, audio, text }
    public var id: UUID
    public var kind: Kind
    /// A URL string for links, or a file name inside the app's protected attachment folder.
    public var location: String
    public var title: String?
    public init(id: UUID, kind: Kind, location: String, title: String? = nil) {
        self.id = id; self.kind = kind; self.location = location; self.title = title
    }
}

/// Evidence attached to work outcomes, career notes and reports.
public struct EvidenceRef: Codable, Hashable, Sendable {
    public var label: String
    public var record: RecordRef?
    public var link: String?
    public init(label: String, record: RecordRef? = nil, link: String? = nil) {
        self.label = label; self.record = record; self.link = link
    }
}

public struct Recurrence: Codable, Hashable, Sendable {
    public enum Frequency: String, Codable, Sendable { case daily, weekly, monthly, yearly }
    public var frequency: Frequency
    public var interval: Int
    /// Gregorian weekdays (1 = Sunday) for weekly rules.
    public var weekdays: [Int]
    public var end: LocalDate?

    public init(frequency: Frequency, interval: Int = 1, weekdays: [Int] = [], end: LocalDate? = nil) {
        self.frequency = frequency; self.interval = max(1, interval); self.weekdays = weekdays; self.end = end
    }

    /// Next occurrence date strictly after `date`.
    public func next(after date: LocalDate, in ctx: TimeContext) -> LocalDate? {
        var candidate: LocalDate
        switch frequency {
        case .daily:
            candidate = ctx.adding(days: interval, to: date)
        case .weekly:
            if weekdays.isEmpty {
                candidate = ctx.adding(days: 7 * interval, to: date)
            } else {
                candidate = ctx.adding(days: 1, to: date)
                var guardCount = 0
                while !weekdays.contains(ctx.weekday(of: candidate)) && guardCount < 14 {
                    candidate = ctx.adding(days: 1, to: candidate); guardCount += 1
                }
            }
        case .monthly:
            let d = ctx.calendar.date(byAdding: .month, value: interval, to: ctx.startOfDay(date))!
            candidate = ctx.localDate(of: d)
        case .yearly:
            let d = ctx.calendar.date(byAdding: .year, value: interval, to: ctx.startOfDay(date))!
            candidate = ctx.localDate(of: d)
        }
        if let end, candidate > end { return nil }
        return candidate
    }
}

/// One substantive change to a record. Reports and "what happened" use this history, never a
/// record's last-opened or last-tagged time.
public struct ChangeEvent: Codable, Hashable, Sendable, Identifiable {
    public enum Kind: String, Codable, Sendable {
        case created, started, progress, paused, blocked, unblocked, deferred, scheduled, moved, completed, reopened
        case edited, resumeNote, pinned, unpinned, priorityChanged, dropped, waiting, delegated, split, linked, unlinked
    }
    public var id: UUID
    public var at: Date
    public var kind: Kind
    public var note: String?
    public init(id: UUID, at: Date, kind: Kind, note: String? = nil) {
        self.id = id; self.at = at; self.kind = kind; self.note = note
    }
}
