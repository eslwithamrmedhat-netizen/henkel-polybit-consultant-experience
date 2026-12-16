import Foundation

// MARK: - Full-text bilingual search

public struct SearchHit: Hashable, Sendable, Identifiable {
    public var id: String { "\(ref.kind.rawValue)-\(ref.id.uuidString)" }
    public var ref: RecordRef
    public var title: String
    public var snippet: String
    public var date: Date
    public var score: Double
    public var area: Area
}

public enum SearchIndex {
    /// Searches captures, ideas, notes, tasks, decisions, meetings and expenses using a normalized copy
    /// (Arabic-Indic digits, diacritics and letter variants folded). Originals are never altered.
    public static func search(_ query: String, in s: Snapshot, area: Area? = nil, kinds: Set<RecordKind>? = nil, limit: Int = 50) -> [SearchHit] {
        let q = TextNormalizer.normalize(query)
        let terms = q.split(separator: " ").map(String.init).filter { !$0.isEmpty }
        guard !terms.isEmpty else { return [] }
        var hits: [SearchHit] = []
        func consider(_ kind: RecordKind, _ id: UUID, _ title: String, _ body: String, _ tags: [String], _ date: Date, _ recordArea: Area) {
            if let kinds, !kinds.contains(kind) { return }
            if let area, recordArea != area { return }
            let nt = TextNormalizer.normalize(title), nb = TextNormalizer.normalize(body), ng = TextNormalizer.normalize(tags.joined(separator: " "))
            var score = 0.0
            for term in terms {
                let stem = TextNormalizer.stem(term)
                if nt.contains(term) { score += 3 } else if nt.contains(stem) { score += 2 }
                if ng.contains(term) { score += 2 }
                if nb.contains(term) { score += 1 } else if nb.contains(stem) { score += 0.5 }
                if !nt.contains(stem) && !nb.contains(stem) && !ng.contains(term) { return }
            }
            let snippet = body.isEmpty ? title : String(body.prefix(120))
            hits.append(SearchHit(ref: RecordRef(kind, id), title: title, snippet: snippet, date: date, score: score, area: recordArea))
        }
        for c in s.captures { consider(.capture, c.id, String(c.workingText.prefix(60)), c.workingText, c.tags, c.createdAt, c.area) }
        for i in s.ideas { consider(.idea, i.id, i.title, i.body + " " + i.followUps.map(\.text).joined(separator: " "), i.tags, i.createdAt, i.area) }
        for n in s.notes { consider(.note, n.id, n.title ?? String(n.body.prefix(60)), n.body, n.tags, n.createdAt, n.area) }
        for t in s.tasks { consider(.task, t.id, t.title, [t.nextStep, t.resumeNote, t.finishCriteria, t.person].compactMap { $0 }.joined(separator: " "), [], t.createdAt, t.area) }
        for d in s.decisions { consider(.decision, d.id, d.text, "", [], d.at, d.area) }
        for m in s.meetings { consider(.meeting, m.id, m.title, m.notes + " " + m.agenda.joined(separator: " "), [], m.start, m.area) }
        for e in s.expenses { consider(.expense, e.id, e.merchant ?? e.category, [e.note, e.category].compactMap { $0 }.joined(separator: " "), [], e.at, e.area) }
        for p in s.projects { consider(.project, p.id, p.name, p.aliases.joined(separator: " "), p.tags, p.archived ? .distantPast : Date(timeIntervalSince1970: 0), p.area) }
        return Array(hits.sorted { ($0.score, $0.date) > ($1.score, $1.date) }.prefix(limit))
    }
}

// MARK: - Export / restore

public struct ExportOptions: Hashable, Sendable {
    public var includeWork: Bool
    public var includeHealth: Bool
    public init(includeWork: Bool = false, includeHealth: Bool = false) { self.includeWork = includeWork; self.includeHealth = includeHealth }
}

public struct RestorePreview: Hashable, Sendable {
    public var allowed: Bool
    public var reason: String?
    public var counts: [String: Int]
    public var currentCounts: [String: Int]
    public var schemaVersion: Int
}

public enum Backup {
    /// User-initiated export. Work data and health measurements are excluded unless chosen.
    public static func export(_ s: Snapshot, options: ExportOptions = ExportOptions()) throws -> Data {
        var copy = s
        if !options.includeWork {
            copy.tasks.removeAll { $0.area == .work }
            copy.blocks.removeAll { $0.area == .work }
            copy.meetings.removeAll { $0.area == .work }
            copy.workEvents = []; copy.opportunities = []; copy.achievements = []; copy.accounts = []
            copy.projects.removeAll { $0.area == .work }
            copy.captures.removeAll { $0.area == .work }
            copy.ideas.removeAll { $0.area == .work }
            copy.notes.removeAll { $0.area == .work }
            copy.decisions.removeAll { $0.area == .work }
            copy.expenses.removeAll { $0.area == .work }
            copy.reminders.removeAll { $0.area == .work }
        }
        if !options.includeHealth {
            copy.measurements = []
            copy.workoutLogs.removeAll { $0.source == .healthKit || $0.source == .whoop }
        }
        copy.idempotency = [:]
        copy.runHistory = []
        return try SnapshotCodec.encode(copy)
    }

    public static func counts(_ s: Snapshot) -> [String: Int] {
        ["captures": s.captures.count, "ideas": s.ideas.count, "notes": s.notes.count, "tasks": s.tasks.count, "reminders": s.reminders.count,
         "blocks": s.blocks.count, "meetings": s.meetings.count, "sessions": s.sessions.count, "workouts": s.workoutLogs.count,
         "expenses": s.expenses.count, "workEvents": s.workEvents.count]
    }

    /// Dry run: nothing changes. A Demo file can never be restored into a real profile and vice versa.
    public static func preview(_ data: Data, into current: Snapshot) -> RestorePreview {
        guard let (incoming, _) = try? SnapshotCodec.decode(data) else {
            return RestorePreview(allowed: false, reason: "The file can't be read", counts: [:], currentCounts: counts(current), schemaVersion: 0)
        }
        if incoming.profileKind != current.profileKind {
            return RestorePreview(allowed: false, reason: incoming.profileKind == .demo ? "Demo data can't be restored into your real profile" : "Real data can't be restored into the Demo profile",
                                  counts: counts(incoming), currentCounts: counts(current), schemaVersion: incoming.schemaVersion)
        }
        if incoming.schemaVersion > Snapshot.currentSchemaVersion {
            return RestorePreview(allowed: false, reason: "Made by a newer version of the app", counts: counts(incoming), currentCounts: counts(current), schemaVersion: incoming.schemaVersion)
        }
        return RestorePreview(allowed: true, reason: nil, counts: counts(incoming), currentCounts: counts(current), schemaVersion: incoming.schemaVersion)
    }

    /// Restores by replacing the profile (the previous state stays in the store's previous-generation file and undo).
    public static func restore(_ data: Data, into store: DataStore) throws -> RestorePreview {
        let p = preview(data, into: store.snapshot)
        guard p.allowed else { throw StoreError.restoreRejected(p.reason ?? "Rejected") }
        let (incoming, _) = try SnapshotCodec.decode(data)
        store.replace(with: incoming)
        return p
    }

    /// Confirmed deletion by area.
    public static func deleteArea(_ area: Area, in s: inout Snapshot) {
        s.tasks.removeAll { $0.area == area }; s.blocks.removeAll { $0.area == area && $0.source == nil }
        s.captures.removeAll { $0.area == area }; s.ideas.removeAll { $0.area == area }; s.notes.removeAll { $0.area == area }
        s.decisions.removeAll { $0.area == area }; s.meetings.removeAll { $0.area == area }; s.reminders.removeAll { $0.area == area }
        s.expenses.removeAll { $0.area == area }; s.projects.removeAll { $0.area == area }
        if area == .work { s.workEvents = []; s.opportunities = []; s.achievements = []; s.accounts = [] }
    }
}

// MARK: - Widget snapshot (shared through the App Group; minimal, no journals or health data)

public struct WidgetSnapshot: Codable, Hashable, Sendable {
    public struct Row: Codable, Hashable, Sendable {
        public var time: String
        public var title: String
        public var kind: String
    }
    public var generatedAt: Date
    public var nowTitle: String
    public var nowSubtitle: String
    public var usableMinutes: Int
    public var activeTimerID: UUID?
    public var timerEnd: Date?
    public var timerPaused: Bool
    public var timerRemainingSeconds: Int?
    public var pinnedTaskID: UUID?
    public var nextCommitmentTitle: String?
    public var nextCommitmentTime: Date?
    public var leaveAt: Date?
    public var nextWorkoutTitle: String?
    public var nextWorkoutTime: Date?
    public var timeline: [Row]
    public var tasks: [Row]
    public var followUps: [Row]
    public var privateDisplay: Bool
    public var counts: [String: Int]
    /// Home time zone, so the widget shows the same clock times as the app.
    public var timeZoneID: String? = nil

    public static let fileName = "widget-snapshot.json"

    /// Neutral content for widget previews and the first install, before the app has run.
    public static func placeholder(now: Date) -> WidgetSnapshot {
        WidgetSnapshot(generatedAt: now, nowTitle: "Open Amr Daily", nowSubtitle: "Pin one task to start", usableMinutes: 0,
                       activeTimerID: nil, timerEnd: nil, timerPaused: false, timerRemainingSeconds: nil, pinnedTaskID: nil,
                       nextCommitmentTitle: nil, nextCommitmentTime: nil, leaveAt: nil, nextWorkoutTitle: nil, nextWorkoutTime: nil,
                       timeline: [], tasks: [], followUps: [], privateDisplay: true, counts: [:])
    }

    /// Titles are replaced with generic text when Private display is on.
    public static func build(_ s: Snapshot, ctx: TimeContext, now: Date) -> WidgetSnapshot {
        let planner = DayPlanner(snapshot: s, ctx: ctx, now: now)
        let priv = s.preferences.privateDisplay
        func t(_ title: String, _ generic: String) -> String { priv ? generic : title }
        let timer = s.activeFocusTimer
        let usable = planner.usableTime()
        let next = planner.nextCommitment(after: now)
        let workout = planner.sessions(on: planner.today).first { $0.end > now && $0.status != .skipped && $0.status != .completed }
        let nowTitle: String
        let nowSubtitle: String
        if let timer {
            nowTitle = t(s.task(timer.taskID)?.title ?? timer.title, "Focus session")
            nowSubtitle = timer.state == .paused ? "Paused" : "In progress"
        } else if let pinned = s.pinnedTask {
            nowTitle = t(pinned.title, "Pinned task")
            nowSubtitle = "\(usable.minutes) min free"
        } else {
            nowTitle = "Nothing pinned"
            nowSubtitle = "\(usable.minutes) min free"
        }
        let agenda = planner.agenda(on: planner.today).filter { ($0.end ?? $0.start) > now }.prefix(6).map {
            Row(time: ctx.hhmm($0.start), title: t($0.title, $0.kind == .training ? "Training" : "Busy"), kind: $0.kind.rawValue)
        }
        let open = planner.whatFitsNow().fits.prefix(4).map { Row(time: "\($0.minutesNeeded)m", title: t($0.task.title, "Task"), kind: "task") }
        let follow = s.tasks.filter { $0.status.isOpen && ($0.commitment != .none) }.prefix(3).map {
            Row(time: $0.followUpDate?.iso ?? "", title: t($0.title, $0.commitment == .iOwe ? "Promise" : "Waiting"), kind: $0.commitment.rawValue)
        }
        let c = planner.counts(on: planner.today)
        return WidgetSnapshot(generatedAt: now, nowTitle: nowTitle, nowSubtitle: nowSubtitle, usableMinutes: usable.minutes,
                              activeTimerID: timer?.id, timerEnd: timer.flatMap { $0.state == .running ? $0.expectedEnd(at: now) : nil },
                              timerPaused: timer?.state == .paused, timerRemainingSeconds: timer?.remainingSeconds(at: now).map { Int($0) },
                              pinnedTaskID: s.pinnedTask?.id,
                              nextCommitmentTitle: next.map { t($0.title, "Next commitment") }, nextCommitmentTime: next?.start, leaveAt: next?.leaveAt,
                              nextWorkoutTitle: workout.map { t($0.title, "Training") }, nextWorkoutTime: workout?.start,
                              timeline: Array(agenda), tasks: Array(open), followUps: Array(follow), privateDisplay: priv,
                              counts: ["due": c.tasksDue, "iOwe": c.iOwe, "waiting": c.waitingFor], timeZoneID: ctx.timeZoneID)
    }
}
