import Foundation

// MARK: - A01 Morning brief

public struct MorningBrief: Hashable, Sendable {
    public var date: LocalDate
    public var commitments: [DayPlanner.FixedCommitment]
    public var topOutcome: String?
    public var gaps: [TimeSpan]
    public var leaveTimes: [(title: String, at: Date)]
    public var workout: PlannedSession?
    public var ideas: [Idea]
    public var spoken: String

    public static func == (a: MorningBrief, b: MorningBrief) -> Bool { a.date == b.date && a.spoken == b.spoken }
    public func hash(into h: inout Hasher) { h.combine(date); h.combine(spoken) }
}

public enum Rhythm {
    public static func morningBrief(_ snapshot: Snapshot, ctx: TimeContext, now: Date) -> MorningBrief {
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let today = planner.today
        let commitments = planner.commitments(on: today).filter { $0.start >= now }
        let gaps = planner.gaps(on: today, from: now, minMinutes: 25)
        let leaves = commitments.compactMap { c in c.leaveAt.map { (c.title, $0) } }
        let workout = planner.sessions(on: today).first { $0.status == .planned || $0.status == .moved }
        let top = snapshot.pinnedTask?.title ?? snapshot.tasks.filter { $0.status.isOpen && $0.status != .waiting }.min { $0.priority < $1.priority }?.title
        let projectIDs = Set(snapshot.meetings.filter { ctx.localDate(of: $0.start) == today }.compactMap(\.projectID))
        let ideas = snapshot.ideas.filter { $0.stage != .archived && ($0.starred || ($0.projectID.map(projectIDs.contains) ?? false)) }.prefix(3)
        let privateMode = snapshot.preferences.privateDisplay
        var spoken: [String] = []
        spoken.append(commitments.isEmpty ? "No fixed commitments left today." : "\(commitments.count) commitment\(commitments.count == 1 ? "" : "s") today, first at \(ctx.hhmm(commitments[0].start)).")
        if let leave = leaves.first { spoken.append("Leave by \(ctx.hhmm(leave.1)).") }
        if let g = gaps.first { spoken.append("Longest early gap: \(g.minutes) minutes from \(ctx.hhmm(g.start)).") }
        if let w = workout { spoken.append(privateMode ? "Training is planned." : "\(w.title) at \(ctx.hhmm(w.start)).") }
        if let top, !privateMode { spoken.append("Top outcome: \(top).") }
        return MorningBrief(date: today, commitments: commitments, topOutcome: top, gaps: gaps, leaveTimes: leaves, workout: workout,
                            ideas: Array(ideas), spoken: spoken.joined(separator: " "))
    }

    // MARK: A03 Close the day

    public struct DayCloseItem: Hashable, Sendable, Identifiable {
        public var id: UUID { taskID }
        public var taskID: UUID
        public var title: String
        public var suggestion: CloseChoice
    }

    public struct DayCloseSummary: Hashable, Sendable {
        public var date: LocalDate
        public var plannedMinutes: Int
        public var actualMinutes: Int
        public var completed: [UUID]
        public var open: [DayCloseItem]
        public var spent: [String: Money]
        public var training: String
        public var ideasCaptured: Int
        public var studyMinutes: Int
    }

    public static func closeSummary(_ snapshot: Snapshot, ctx: TimeContext, date: LocalDate) -> DayCloseSummary {
        let day = ctx.dayInterval(date)
        let planned = Intervals.totalMinutes(snapshot.blocks.filter { $0.kind != .logged && $0.countsAsBusy }.compactMap { $0.span.intersection(day) }
                                             + snapshot.sessions.filter { $0.date == date }.map(\.span))
        let actualSpans = snapshot.timers.compactMap { t -> TimeSpan? in
            let end = t.endedAt ?? t.lastTransitionAt
            return end > t.startedAt ? TimeSpan(start: t.startedAt, end: end).intersection(day) : nil
        } + snapshot.blocks.filter { $0.kind == .logged }.compactMap { $0.span.intersection(day) }
            + snapshot.workoutLogs.filter { $0.source == .manual }.compactMap { $0.span?.intersection(day) }
        let completed = snapshot.tasks.filter { $0.completedAt.map(day.contains) ?? false }.map(\.id)
        let open = snapshot.tasks.filter { t in
            t.status.isOpen && ((t.plannedStart.map(day.contains) ?? false) || t.dueDate == date || t.pinned)
        }.map { t -> DayCloseItem in
            let suggestion: CloseChoice = t.status == .waiting ? .wait : (t.deferrals.count >= 3 ? .drop : (t.pinned ? .keep : .move))
            return DayCloseItem(taskID: t.id, title: t.title, suggestion: suggestion)
        }
        let sessions = snapshot.sessions.filter { $0.date == date }
        let training = sessions.isEmpty ? "No training planned" : sessions.map { "\($0.title): \($0.status.rawValue)" }.joined(separator: ", ")
        let study = Intervals.totalMinutes(snapshot.timers.compactMap { t -> TimeSpan? in
            guard snapshot.task(t.taskID)?.activityType == .study else { return nil }
            let end = t.endedAt ?? t.lastTransitionAt
            return end > t.startedAt ? TimeSpan(start: t.startedAt, end: end).intersection(day) : nil
        })
        return DayCloseSummary(date: date, plannedMinutes: planned, actualMinutes: Intervals.totalMinutes(actualSpans), completed: completed,
                               open: open, spent: Ledger.totals(snapshot, in: day), training: training,
                               ideasCaptured: snapshot.ideas.filter { day.contains($0.createdAt) }.count + snapshot.captures.filter { day.contains($0.createdAt) && $0.state == .unprocessed }.count,
                               studyMinutes: study)
    }

    // MARK: A08 Departure

    public struct Departure: Hashable, Sendable {
        public var ref: RecordRef
        public var title: String
        public var leaveAt: Date
        public var travelMinutes: Int
        public var usedManualBuffer: Bool
        public var impossible: Bool
        public var alertKey: String
    }

    /// The next departure, recomputed from current travel input (or manual buffers when maps are unavailable).
    public static func nextDeparture(_ snapshot: Snapshot, ctx: TimeContext, now: Date, liveTravelMinutes: [UUID: Int] = [:]) -> Departure? {
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let upcoming = planner.commitments(on: planner.today).filter { $0.start > now && $0.leaveAt != nil }
        guard let c = upcoming.first else { return nil }
        var buffers: BufferSpec
        switch c.ref.kind {
        case .plannedSession: buffers = snapshot.session(c.ref.id)?.buffers ?? .none
        default: buffers = snapshot.block(c.ref.id)?.buffers ?? .none
        }
        let manual = liveTravelMinutes[c.ref.id] == nil
        if let live = liveTravelMinutes[c.ref.id] { buffers.travelBeforeMinutes = live }
        let leave = c.start.addingTimeInterval(Double(-(buffers.departureLeadMinutes)) * 60)
        return Departure(ref: c.ref, title: c.title, leaveAt: leave, travelMinutes: buffers.travelBeforeMinutes, usedManualBuffer: manual,
                         impossible: leave < now, alertKey: "leave:\(c.ref.id.uuidString):\(Int(leave.timeIntervalSince1970))")
    }

    // MARK: A09 Due soon

    public struct DueItem: Hashable, Sendable, Identifiable {
        public enum Kind: String, Hashable, Sendable { case promise, bill, renewal, followUp, reminder }
        public var id: String
        public var ref: RecordRef
        public var kind: Kind
        public var title: String
        public var due: Date
        public var ownedByAppleReminders: Bool
        public var options: [String]
    }

    public static func dueSoon(_ snapshot: Snapshot, ctx: TimeContext, now: Date, horizonDays: Int = 3) -> [DueItem] {
        let horizon = ctx.adding(days: horizonDays, to: now)
        var items: [DueItem] = []
        let options = ["Done", "Snooze", "Reschedule", "Waiting"]
        for r in snapshot.reminders where r.status == .scheduled || r.status == .snoozed {
            let fire = r.effectiveFireAt.addingTimeInterval(Double(-r.leadMinutes) * 60)
            guard fire <= horizon && r.effectiveFireAt >= now.addingTimeInterval(-86400) else { continue }
            let kind: DueItem.Kind = r.kind == .promise ? .promise : r.kind == .followUp ? .followUp : r.kind == .bill ? .bill : r.kind == .renewal ? .renewal : .reminder
            items.append(DueItem(id: "r-\(r.id)", ref: RecordRef(.reminder, r.id), kind: kind, title: r.title, due: r.effectiveFireAt,
                                 ownedByAppleReminders: r.alertOwnedByAppleReminders, options: options))
        }
        for b in snapshot.bills {
            let due = ctx.instant(on: b.nextDue, at: LocalTime(hour: 9))
            let offer = ctx.adding(days: -b.leadDays, to: due)
            guard now >= offer, b.lastMarkedPaid.map({ $0 < b.nextDue }) ?? true, due <= horizon || now >= offer else { continue }
            items.append(DueItem(id: "b-\(b.id)", ref: RecordRef(.bill, b.id), kind: b.kind == .renewal ? .renewal : .bill,
                                 title: b.name, due: due, ownedByAppleReminders: false, options: ["Mark paid", "Snooze", "Reschedule"]))
        }
        for t in snapshot.tasks where t.status.isOpen && (t.commitment == .iOwe || t.followUpDate != nil) {
            guard let d = t.followUpDate ?? t.dueDate else { continue }
            let due = ctx.instant(on: d, at: LocalTime(hour: 9))
            guard due <= horizon else { continue }
            items.append(DueItem(id: "t-\(t.id)", ref: RecordRef(.task, t.id), kind: t.commitment == .iOwe ? .promise : .followUp,
                                 title: t.title, due: due, ownedByAppleReminders: false, options: options))
        }
        return items.sorted { $0.due < $1.due }
    }

    // MARK: A31 Time-zone change

    public struct TimeZoneChange: Hashable, Sendable {
        public var from: String
        public var to: String
        public var conflicts: [Conflict]
        public var rebuiltAlerts: Int
        public var note: String
    }

    /// Fixed instants stay fixed; date-only records keep their date; reports stay in home time.
    /// Returns the conflicts to show in the new zone.
    public static func timeZoneChanged(_ snapshot: Snapshot, from: String, to: String, now: Date) -> TimeZoneChange {
        let newCtx = TimeContext(timeZoneID: to, firstWeekday: snapshot.preferences.firstWeekday)
        let planner = DayPlanner(snapshot: snapshot, ctx: newCtx, now: now)
        let conflicts = planner.conflicts(on: planner.today) + planner.conflicts(on: newCtx.adding(days: 1, to: planner.today))
        let alerts = snapshot.reminders.filter { $0.status == .scheduled && $0.fireAt > now }.count
        return TimeZoneChange(from: from, to: to, conflicts: conflicts, rebuiltAlerts: alerts,
                              note: "Times shown in \(to). Work report stays in \(snapshot.preferences.reportTimeZoneID).")
    }
}

public extension Snapshot {
    /// Records close-day decisions. Skipping preserves the day as-is (no bulk rollover).
    @discardableResult
    mutating func closeDay(_ date: LocalDate, choices: [UUID: CloseChoice], firstStepTomorrow: String?, skipped: Bool = false, env: ActionEnv) -> DayClose {
        let close = DayClose(id: env.ids.next(), date: date, closedAt: env.now, firstStepTomorrow: firstStepTomorrow, choices: skipped ? [:] : choices, skipped: skipped)
        dayCloses.removeAll { $0.date == date }
        dayCloses.append(close)
        guard !skipped else { return close }
        let tomorrow = env.ctx.adding(days: 1, to: date)
        for (id, choice) in choices {
            switch choice {
            case .keep: break
            case .move:
                let from = task(id)?.plannedStart
                update(\.tasks, id: id) {
                    $0.plannedStart = nil; $0.dueDate = $0.dueDate.map { max($0, tomorrow) }
                    $0.deferrals.append(Deferral(at: env.now, from: from, to: nil, reason: .intentionalReschedule))
                    $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .moved, note: "Close day"))
                }
            case .wait: moveToWaiting(id, on: nil, review: env.ctx.adding(days: 2, to: date), env: env)
            case .drop: dropTask(id, env: env)
            }
        }
        if let step = firstStepTomorrow, !step.isEmpty, let pinned = pinnedTask { update(\.tasks, id: pinned.id) { $0.nextStep = step } }
        return close
    }

    // MARK: A09 actions

    mutating func reminderDone(_ id: UUID) { update(\.reminders, id: id) { $0.status = .done } }
    mutating func snoozeReminder(_ id: UUID, minutes: Int, env: ActionEnv) {
        update(\.reminders, id: id) { $0.status = .snoozed; $0.snoozedUntil = env.now.addingTimeInterval(Double(minutes) * 60) }
    }
    mutating func rescheduleReminder(_ id: UUID, to date: Date) {
        update(\.reminders, id: id) { $0.fireAt = date; $0.snoozedUntil = nil; $0.status = .scheduled }
    }
    @discardableResult
    mutating func addReminder(_ title: String, at: Date, kind: ReminderKind, taskID: UUID? = nil, lead: Int = 0, area: Area = .personal, env: ActionEnv) -> ReminderItem {
        var r = ReminderItem(id: env.ids.next(), title: title, fireAt: at, timeZoneID: env.ctx.timeZoneID, kind: kind, taskID: taskID, leadMinutes: lead, createdAt: env.now, area: area)
        r.isDemo = profileKind == .demo
        reminders.append(r)
        return r
    }
}

// MARK: - Review (Day / Week / Month) and A05 weekly review

public struct ReviewMetrics: Hashable, Sendable {
    public enum Period: String, CaseIterable, Sendable { case day, week, month }
    public var period: Period
    public var span: TimeSpan
    public var plannedMinutes: Int
    public var actualMinutes: Int
    public var tasksDone: Int
    public var iOweOpen: Int
    public var waitingOpen: Int
    public var ideasCaptured: Int
    public var experiments: Int
    public var trainingDone: Int
    public var trainingPlanned: Int
    public var spent: [String: Money]
    public var categoryTotals: [(category: String, total: Money)]
    public var perDay: [(date: LocalDate, planned: Int, actual: Int)]
    public var coverage: [String]

    public static func == (a: ReviewMetrics, b: ReviewMetrics) -> Bool { a.span == b.span && a.actualMinutes == b.actualMinutes && a.plannedMinutes == b.plannedMinutes && a.tasksDone == b.tasksDone }
    public func hash(into h: inout Hasher) { h.combine(span); h.combine(actualMinutes) }
}

public enum ReviewAggregator {
    public static func metrics(_ snapshot: Snapshot, period: ReviewMetrics.Period, ctx: TimeContext, reference: Date) -> ReviewMetrics {
        let span: TimeSpan
        switch period {
        case .day: span = ctx.dayInterval(ctx.localDate(of: reference))
        case .week: span = ctx.weekInterval(containing: reference)
        case .month: span = ctx.monthInterval(containing: reference)
        }
        var perDay: [(LocalDate, Int, Int)] = []
        var date = ctx.localDate(of: span.start)
        var planned = 0, actual = 0
        while ctx.instant(on: date, at: LocalTime(hour: 0)) < span.end {
            let s = Rhythm.closeSummary(snapshot, ctx: ctx, date: date)
            perDay.append((date, s.plannedMinutes, s.actualMinutes))
            planned += s.plannedMinutes; actual += s.actualMinutes
            date = ctx.adding(days: 1, to: date)
        }
        let currency = snapshot.preferences.currency
        let adherence = TrainingAdvisor.adherence(snapshot, week: span)
        var coverage = ["Actual time is measured from timers, logged blocks and manual workout logs only"]
        if snapshot.connection(.calendar).status != .connected { coverage.append("Calendar not connected: planned time covers local blocks only") }
        if snapshot.connection(.health).status != .connected { coverage.append("Apple Health not connected") }
        return ReviewMetrics(period: period, span: span, plannedMinutes: planned, actualMinutes: actual,
                             tasksDone: snapshot.tasks.filter { $0.completedAt.map(span.contains) ?? false }.count,
                             iOweOpen: snapshot.tasks.filter { $0.commitment == .iOwe && $0.status.isOpen }.count,
                             waitingOpen: snapshot.tasks.filter { ($0.status == .waiting || $0.commitment == .waitingFor) && $0.status.isOpen }.count,
                             ideasCaptured: snapshot.ideas.filter { span.contains($0.createdAt) }.count,
                             experiments: snapshot.experiments.filter { span.contains($0.createdAt) }.count,
                             trainingDone: adherence.done, trainingPlanned: adherence.planned,
                             spent: Ledger.totals(snapshot, in: span), categoryTotals: Ledger.categoryTotals(snapshot, in: span, currency: currency),
                             perDay: perDay.map { (date: $0.0, planned: $0.1, actual: $0.2) }, coverage: coverage)
    }

    public struct WeeklyReview: Sendable {
        public var starredIdeas: [Idea]
        public var resurfaced: [Idea]
        public var training: (done: Int, planned: Int)
        public var courses: [LifeItem]
        public var spent: [String: Money]
        public var career: CareerSummary
        public var openOpportunities: [Opportunity]
        public var experimentSlot: TimeSpan?
    }

    public static func weeklyReview(_ snapshot: Snapshot, ctx: TimeContext, now: Date) -> WeeklyReview {
        let week = ctx.weekInterval(containing: now)
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        var slot: TimeSpan?
        var d = planner.today
        for _ in 0..<7 where slot == nil {
            if let g = planner.gaps(on: d, from: d == planner.today ? now : nil, minMinutes: 45).first { slot = TimeSpan(start: g.start, minutes: 45) }
            d = ctx.adding(days: 1, to: d)
        }
        return WeeklyReview(starredIdeas: snapshot.ideas.filter { $0.starred && $0.stage != .archived },
                            resurfaced: RelatedIdeas.resurfaced(in: snapshot, now: now).filter { !$0.starred },
                            training: TrainingAdvisor.adherence(snapshot, week: week),
                            courses: snapshot.lifeItems.filter { ($0.kind == .course || $0.kind == .studyLog) && !$0.archived },
                            spent: Ledger.totals(snapshot, in: week), career: CareerEngine.summary(snapshot, week: week),
                            openOpportunities: snapshot.opportunities.filter { $0.stage != .confirmedWin && $0.stage != .lost },
                            experimentSlot: slot)
    }
}
