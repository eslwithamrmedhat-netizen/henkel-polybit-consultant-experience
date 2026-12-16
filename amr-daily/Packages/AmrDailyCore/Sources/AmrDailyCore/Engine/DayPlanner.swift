import Foundation

/// One row on the "My day" timeline. Built from tasks, blocks, sessions, reminders and logs so a
/// record keeps a single identity everywhere it appears.
public struct AgendaItem: Hashable, Sendable, Identifiable {
    public enum Kind: String, Hashable, Sendable { case fixed, flexible, deadline, logged, reminder, training, departure }
    public var id: String
    public var ref: RecordRef
    public var title: String
    public var start: Date
    public var end: Date?
    public var kind: Kind
    public var category: BlockCategory
    public var subtitle: String
    public var leaveAt: Date?
    public var prepAt: Date?
    public var isConflict: Bool
    public var isAllDay: Bool
    public var area: Area
    public var linkedIdeaCount: Int
}

public struct UsableTime: Hashable, Sendable {
    public var minutes: Int
    public var until: Date?
    public var commitmentTitle: String?
    public var commitmentStart: Date?
    public var commitmentRef: RecordRef?
    /// Why the time ends where it does, e.g. "Prep at 09:35".
    public var explanation: String
}

public struct FitSuggestion: Hashable, Sendable, Identifiable {
    public var id: UUID { task.id }
    public var task: TaskItem
    public var minutesNeeded: Int
    public var explanation: String
}

public struct FitResult: Hashable, Sendable {
    public var usable: UsableTime
    public var fits: [FitSuggestion]
    public var doesNotFit: [FitSuggestion]
    /// Shown when nothing fits.
    public var upcomingTitle: String?
}

public struct Conflict: Hashable, Sendable {
    public var a: RecordRef
    public var b: RecordRef
    public var overlapMinutes: Int
    /// True when both sides came from an imported calendar: kept as-is and only flagged.
    public var imported: Bool
}

/// Reads one day of the snapshot. Pure: never mutates.
public struct DayPlanner: Sendable {
    public let snapshot: Snapshot
    public let ctx: TimeContext
    public let now: Date

    public init(snapshot: Snapshot, ctx: TimeContext, now: Date) {
        self.snapshot = snapshot; self.ctx = ctx; self.now = now
    }

    public var today: LocalDate { ctx.localDate(of: now) }

    private var prefs: Preferences { snapshot.preferences }

    /// The usable part of a day: from the end of sleep to the stop time.
    public func dayWindow(_ date: LocalDate) -> TimeSpan {
        let start = ctx.instant(on: date, at: prefs.sleepEnd)
        var end = ctx.instant(on: date, at: prefs.dayStopTime)
        if end <= start { end = ctx.dayInterval(date).end }
        return TimeSpan(start: start, end: end)
    }

    public func blocks(on date: LocalDate) -> [TimeBlock] {
        let day = ctx.dayInterval(date)
        return snapshot.blocks.filter { $0.span.overlaps(day) || ($0.isAllDay && ctx.localDate(of: $0.start) == date) }
    }

    public func sessions(on date: LocalDate) -> [PlannedSession] {
        snapshot.sessions.filter { $0.date == date && $0.status != .skipped }
    }

    /// Busy time including buffers. Fixed events, flexible plans and training all count;
    /// all-day reminders do not consume free minutes unless configured.
    public func busySpans(on date: LocalDate, excluding: Set<UUID> = [], fixedOnly: Bool = false) -> [TimeSpan] {
        var spans: [TimeSpan] = []
        for b in blocks(on: date) where b.countsAsBusy && !excluding.contains(b.id) && b.kind != .logged && b.kind != .deadline {
            if fixedOnly && b.kind != .fixed { continue }
            spans.append(b.busySpan)
        }
        for s in sessions(on: date) where !excluding.contains(s.id) {
            if fixedOnly && !s.isFixedClass { continue }
            spans.append(s.busySpan)
        }
        return Intervals.union(spans)
    }

    /// Free gaps within the day window (and after `from`, if given), at least `minMinutes` long.
    public func gaps(on date: LocalDate, from: Date? = nil, minMinutes: Int = 5, excluding: Set<UUID> = []) -> [TimeSpan] {
        var window = dayWindow(date)
        if let from, from > window.start { window = TimeSpan(start: min(from, window.end), end: window.end) }
        return Intervals.subtract(busySpans(on: date, excluding: excluding), from: window).filter { $0.minutes >= minMinutes }
    }

    public struct FixedCommitment: Hashable, Sendable {
        public var ref: RecordRef
        public var title: String
        public var start: Date
        public var busyStart: Date
        public var leaveAt: Date?
        public var prepAt: Date?
    }

    /// Fixed events and fixed classes, plus flexible training (it has a real departure), in order.
    public func commitments(on date: LocalDate) -> [FixedCommitment] {
        var list: [FixedCommitment] = []
        for b in blocks(on: date) where b.kind == .fixed && b.countsAsBusy {
            list.append(FixedCommitment(ref: RecordRef(.timeBlock, b.id), title: b.title, start: b.start,
                                        busyStart: b.busySpan.start, leaveAt: b.leaveAt, prepAt: b.prepStartsAt))
        }
        for s in sessions(on: date) {
            list.append(FixedCommitment(ref: RecordRef(.plannedSession, s.id), title: s.title, start: s.start,
                                        busyStart: s.busySpan.start, leaveAt: s.leaveAt, prepAt: nil))
        }
        return list.sorted { $0.busyStart < $1.busyStart }
    }

    public func nextCommitment(after date: Date) -> FixedCommitment? {
        commitments(on: ctx.localDate(of: date)).first { $0.start > date }
    }

    /// Minutes I can use before I must prepare for or leave to the next fixed commitment.
    public func usableTime(at instant: Date? = nil) -> UsableTime {
        let t = instant ?? now
        let date = ctx.localDate(of: t)
        let window = dayWindow(date)
        let fixedBusy = busySpans(on: date, fixedOnly: false)
        if fixedBusy.contains(where: { $0.contains(t) }) {
            let current = commitments(on: date).first { $0.busyStart <= t && $0.start.addingTimeInterval(60) > t }
            return UsableTime(minutes: 0, until: t, commitmentTitle: current?.title, commitmentStart: current?.start,
                              commitmentRef: current?.ref, explanation: "Busy now")
        }
        let safety = Double(prefs.safetyBufferMinutes) * 60
        if let next = nextCommitment(after: t) {
            let limit = next.busyStart.addingTimeInterval(-safety)
            let minutes = max(0, ctx.minutes(from: t, to: limit))
            let why: String
            if let prep = next.prepAt { why = "Prep at \(ctx.hhmm(prep))" }
            else if let leave = next.leaveAt { why = "Leave at \(ctx.hhmm(leave))" }
            else { why = "\(next.title) at \(ctx.hhmm(next.start))" }
            return UsableTime(minutes: minutes, until: limit, commitmentTitle: next.title, commitmentStart: next.start,
                              commitmentRef: next.ref, explanation: why)
        }
        let minutes = max(0, ctx.minutes(from: t, to: window.end))
        return UsableTime(minutes: minutes, until: window.end, commitmentTitle: nil, commitmentStart: nil, commitmentRef: nil,
                          explanation: "Until your stop time \(ctx.hhmm(window.end))")
    }

    /// Ready tasks that fit before the next commitment. Excludes blocked, waiting, done and
    /// future-only tasks; respects pinned work, deadlines, context and energy.
    public func whatFitsNow(context: String? = nil, energy: Int? = nil) -> FitResult {
        let usable = usableTime()
        var fits: [FitSuggestion] = []
        var noFit: [FitSuggestion] = []
        let endOfToday = ctx.dayInterval(today).end
        let candidates = snapshot.tasks.filter { task in
            guard task.status == .ready || task.status == .inProgress else { return false }
            if let start = task.plannedStart, start >= endOfToday { return false }
            if let dep = task.dependencyTaskID, snapshot.task(dep)?.status.isOpen == true { return false }
            if let context, let taskContext = task.context, taskContext != context { return false }
            if let energy, let need = task.energy, need > energy { return false }
            return task.parentTaskID == nil
        }
        let sorted = candidates.sorted { a, b in
            if a.pinned != b.pinned { return a.pinned }
            switch (a.hardDeadline, b.hardDeadline) {
            case let (x?, y?) where x != y: return x < y
            case (_?, nil): return true
            case (nil, _?): return false
            default: break
            }
            if a.priority != b.priority { return a.priority > b.priority }
            return a.createdAt < b.createdAt
        }
        for task in sorted {
            let need = task.estimateMinutes ?? snapshot.preferences.focusMinutes
            let label = "\(need) min task · \(usable.minutes) min free"
            let suggestion = FitSuggestion(task: task, minutesNeeded: need, explanation: label)
            if need <= usable.minutes { fits.append(suggestion) } else { noFit.append(suggestion) }
        }
        return FitResult(usable: usable, fits: fits, doesNotFit: noFit, upcomingTitle: fits.isEmpty ? usable.commitmentTitle : nil)
    }

    /// Genuine overlaps between busy commitments on a day. Imported overlaps are only flagged.
    public func conflicts(on date: LocalDate) -> [Conflict] {
        struct Item { var ref: RecordRef; var span: TimeSpan; var imported: Bool }
        var items: [Item] = []
        for b in blocks(on: date) where b.countsAsBusy && b.kind != .logged && b.kind != .deadline {
            items.append(Item(ref: RecordRef(.timeBlock, b.id), span: b.busySpan, imported: b.source != nil))
        }
        for s in sessions(on: date) { items.append(Item(ref: RecordRef(.plannedSession, s.id), span: s.busySpan, imported: false)) }
        var result: [Conflict] = []
        for i in 0..<items.count {
            for j in (i + 1)..<items.count where items[i].span.overlaps(items[j].span) {
                result.append(Conflict(a: items[i].ref, b: items[j].ref, overlapMinutes: items[i].span.overlapMinutes(items[j].span),
                                       imported: items[i].imported && items[j].imported))
            }
        }
        return result
    }

    /// Chronological timeline for "My day".
    public func agenda(on date: LocalDate) -> [AgendaItem] {
        let day = ctx.dayInterval(date)
        let conflictRefs = Set(conflicts(on: date).flatMap { [$0.a, $0.b] })
        var items: [AgendaItem] = []
        for b in blocks(on: date) {
            let kind: AgendaItem.Kind = b.kind == .fixed ? .fixed : b.kind == .flexible ? .flexible : b.kind == .deadline ? .deadline : .logged
            var subtitle: [String] = []
            if let prep = b.prepStartsAt { subtitle.append("Prep at \(ctx.hhmm(prep))") }
            if let leave = b.leaveAt { subtitle.append("Leave at \(ctx.hhmm(leave))") }
            if b.buffers.prepMinutes == 0 && b.leaveAt == nil { subtitle.append(b.area == .work ? "Work" : "Personal") }
            subtitle.append("\(b.span.minutes) min")
            let ideaCount = b.meetingID.flatMap { id in snapshot.meeting(id)?.attachedIdeaIDs.count } ?? 0
            if ideaCount > 0 { subtitle.append("\(ideaCount) linked idea\(ideaCount == 1 ? "" : "s")") }
            let ref = RecordRef(.timeBlock, b.id)
            items.append(AgendaItem(id: "b-\(b.id)", ref: ref, title: b.title, start: b.start, end: b.end, kind: kind,
                                    category: b.category, subtitle: subtitle.joined(separator: " · "), leaveAt: b.leaveAt,
                                    prepAt: b.prepStartsAt, isConflict: conflictRefs.contains(ref), isAllDay: b.isAllDay,
                                    area: b.area, linkedIdeaCount: ideaCount))
        }
        for s in sessions(on: date) {
            var subtitle: [String] = []
            if let leave = s.leaveAt { subtitle.append("Leave at \(ctx.hhmm(leave))") }
            subtitle.append("\(s.durationMinutes) min")
            if s.wasMoved { subtitle.append("Moved from \(ctx.hhmm(s.baselineStart))") }
            let ref = RecordRef(.plannedSession, s.id)
            items.append(AgendaItem(id: "s-\(s.id)", ref: ref, title: s.title, start: s.start, end: s.end, kind: .training,
                                    category: .training, subtitle: subtitle.joined(separator: " · "), leaveAt: s.leaveAt, prepAt: nil,
                                    isConflict: conflictRefs.contains(ref), isAllDay: false, area: .personal, linkedIdeaCount: 0))
        }
        let blockTaskIDs = Set(snapshot.blocks.compactMap(\.taskID))
        for t in snapshot.tasks where t.status.isOpen && !blockTaskIDs.contains(t.id) {
            if let start = t.plannedStart, day.contains(start) {
                let sub = [t.commitment == .iOwe ? "Follow-up" : (t.area == .work ? "Work" : "Personal"), t.estimateMinutes.map { "\($0) min" }]
                    .compactMap { $0 }.joined(separator: " · ")
                items.append(AgendaItem(id: "t-\(t.id)", ref: RecordRef(.task, t.id), title: t.title, start: start,
                                        end: t.estimateMinutes.map { start.addingTimeInterval(Double($0) * 60) }, kind: .flexible,
                                        category: .task, subtitle: sub, leaveAt: nil, prepAt: nil, isConflict: false, isAllDay: false,
                                        area: t.area, linkedIdeaCount: 0))
            } else if let deadline = t.hardDeadline, day.contains(deadline) {
                items.append(AgendaItem(id: "d-\(t.id)", ref: RecordRef(.task, t.id), title: t.title, start: deadline, end: nil,
                                        kind: .deadline, category: .task, subtitle: "Deadline", leaveAt: nil, prepAt: nil,
                                        isConflict: false, isAllDay: false, area: t.area, linkedIdeaCount: 0))
            }
        }
        for r in snapshot.reminders where r.status == .scheduled && day.contains(r.effectiveFireAt) && r.taskID == nil {
            items.append(AgendaItem(id: "r-\(r.id)", ref: RecordRef(.reminder, r.id), title: r.title, start: r.effectiveFireAt, end: nil,
                                    kind: .reminder, category: .personal, subtitle: "Reminder", leaveAt: nil, prepAt: nil,
                                    isConflict: false, isAllDay: false, area: r.area, linkedIdeaCount: 0))
        }
        for log in snapshot.workoutLogs where day.contains(log.startedAt) && log.sessionID == nil && log.linkedLogID == nil {
            items.append(AgendaItem(id: "l-\(log.id)", ref: RecordRef(.workoutLog, log.id), title: log.title, start: log.startedAt,
                                    end: log.endedAt, kind: .logged, category: .training,
                                    subtitle: log.activeMinutes.map { "Logged · \($0) min" } ?? "In progress", leaveAt: nil, prepAt: nil,
                                    isConflict: false, isAllDay: false, area: .personal, linkedIdeaCount: 0))
        }
        return items.sorted { ($0.isAllDay ? 0 : 1, $0.start, $0.title) < ($1.isAllDay ? 0 : 1, $1.start, $1.title) }
    }

    /// Open tasks without a scheduled time ("unscheduled tray").
    public func unscheduledTasks() -> [TaskItem] {
        let scheduled = Set(snapshot.blocks.compactMap(\.taskID))
        return snapshot.tasks.filter { $0.status.isOpen && $0.status != .waiting && $0.plannedStart == nil && !scheduled.contains($0.id) && $0.parentTaskID == nil }
    }

    public struct Counts: Hashable, Sendable { public var tasksDue: Int; public var iOwe: Int; public var waitingFor: Int }

    public func counts(on date: LocalDate) -> Counts {
        let day = ctx.dayInterval(date)
        let open = snapshot.tasks.filter { $0.status.isOpen }
        let due = open.filter { t in
            if let d = t.hardDeadline, day.contains(d) { return true }
            if let d = t.dueDate, d == date { return true }
            if let s = t.plannedStart, day.contains(s) { return true }
            return false
        }.count
        return Counts(tasksDue: due, iOwe: open.filter { $0.commitment == .iOwe }.count,
                      waitingFor: open.filter { $0.commitment == .waitingFor || $0.status == .waiting }.count)
    }
}

/// Editable first-step suggestions when a task has no recorded next action.
public enum FirstStepTemplates {
    public struct Template: Sendable { public var keywords: [String]; public var step: String }

    public static let templates: [Template] = [
        Template(keywords: ["ceresit review", "prepare ceresit", "management review", "draft review"],
                 step: "Open the draft and write the decision you need from management."),
        Template(keywords: ["gym", "workout", "جيم", "تمرين", "training"], step: "Put your shoes and water bottle by the door"),
        Template(keywords: ["technical submission", "submission", "test report"], step: "List the missing test reports"),
        Template(keywords: ["presentation", "deck", "cpd"], step: "Open the deck and write the title of the first slide"),
        Template(keywords: ["site visit", "site"], step: "Check the address and pack the sample kit"),
        Template(keywords: ["specification", "spec"], step: "Open the specification and mark the clause to change"),
        Template(keywords: ["call", "اتصل", "اكلم"], step: "Find the number and write the one question you need answered"),
        Template(keywords: ["study", "cpmai", "course", "german"], step: "Open the course and read for two minutes"),
        Template(keywords: ["report", "update"], step: "Open the report and list what is missing"),
        Template(keywords: ["email", "reply", "follow up", "follow-up"], step: "Open the thread and write the first sentence"),
        Template(keywords: ["review"], step: "Open the draft and write the decision you need from management.")
    ]

    public static let unclearOptions = ["Write the first line", "Set a two-minute step"]

    /// Returns the recorded next step, else a template match, else nil (the UI offers unclear options).
    public static func suggestion(for task: TaskItem) -> String? {
        if let next = task.nextStep, !next.trimmingCharacters(in: .whitespaces).isEmpty { return next }
        if let sub = task.subtasks.first(where: { !$0.done }) { return sub.title }
        let n = TextNormalizer.normalize(task.title)
        for t in templates where t.keywords.contains(where: { n.contains(TextNormalizer.normalize($0)) }) {
            return t.step
        }
        return nil
    }
}
