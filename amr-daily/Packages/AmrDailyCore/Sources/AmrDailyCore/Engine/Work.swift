import Foundation

// MARK: - A04 Thursday consultant report

public struct ReportRow: Hashable, Sendable {
    public var account: String
    public var project: String
    public var actionCompleted: String
    public var action: String
    public var evidence: [EvidenceRef]
    public var flags: [String]
}

public struct ReportTable: Hashable, Sendable {
    public var rows: [ReportRow]
    public var accounts: [String]
    public var isPartial: Bool

    /// Tab-separated text for pasting into a spreadsheet or mail. Never sent by the app.
    public var copyText: String {
        var lines = ["Account\tProject\tAction Completed\tAction"]
        for r in rows { lines.append([r.account, r.project, r.actionCompleted, r.action].map { $0.replacingOccurrences(of: "\t", with: " ") }.joined(separator: "\t")) }
        return lines.joined(separator: "\n")
    }

    public var markdown: String {
        var lines = ["| Account | Project | Action Completed | Action |", "| --- | --- | --- | --- |"]
        for r in rows { lines.append("| \(r.account) | \(r.project) | \(r.actionCompleted) | \(r.action) |") }
        return lines.joined(separator: "\n")
    }
}

public struct OutstandingItem: Hashable, Sendable {
    public var account: String
    public var project: String
    public var summary: String
    public var since: Date
    public var nextAction: String?
}

public struct WeeklyReport: Hashable, Sendable {
    public var weekStart: Date
    public var cutoff: Date
    public var generatedAt: Date
    public var timeZoneID: String
    public var tables: [ReportTable]
    public var outstanding: [OutstandingItem]
    public var unknowns: [String]
    public var cutoffLabel: String
    public var scheduledCutoff: Date
}

public enum WeeklyReportGenerator {
    /// Builds tables of four consultant accounts each from work events whose event time falls
    /// inside the reporting week (Dubai by default) up to the cutoff. Editing or tagging a record
    /// later never moves it into a newer week: the event time is what counts.
    /// `refresh` moves the cutoff to now (still inside the same week); the scheduled cutoff stays visible.
    public static func generate(_ snapshot: Snapshot, now: Date, refresh: Bool = false, accountsPerTable: Int = 4) -> WeeklyReport {
        let ctx = snapshot.preferences.reportContext
        let week = ctx.weekInterval(containing: now)
        let reportDay = ctx.next(weekday: snapshot.preferences.reportWeekday, onOrAfter: ctx.localDate(of: week.start))
        let scheduledCutoff = ctx.instant(on: reportDay, at: snapshot.preferences.reportTime)
        let cutoff = refresh ? min(now, week.end) : min(now, scheduledCutoff)
        let window = TimeSpan(start: week.start, end: max(week.start, cutoff))
        let consultantAccounts = snapshot.accounts.filter(\.isConsultant).sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        var unknowns: [String] = []
        var rowsByAccount: [UUID: [ReportRow]] = [:]
        for event in snapshot.workEvents where window.contains(event.at) && event.kind.isCompletedAction {
            guard let accountID = event.accountID ?? snapshot.project(event.projectID)?.accountID,
                  let account = snapshot.account(accountID), account.isConsultant else { continue }
            var flags: [String] = []
            if account.classification == nil { flags.append("Account classification unknown") }
            if event.evidence.isEmpty { flags.append("No evidence attached") }
            let project = snapshot.project(event.projectID)?.name ?? "Unknown project"
            if event.projectID == nil { flags.append("Project not set") }
            let next = event.nextAction ?? "—"
            rowsByAccount[accountID, default: []].append(ReportRow(account: account.name, project: project,
                                                                   actionCompleted: event.summary, action: next,
                                                                   evidence: event.evidence, flags: flags))
            unknowns.append(contentsOf: flags.map { "\(account.name): \($0)" })
        }
        // Accounts in order; each account's rows stay together.
        let reported = consultantAccounts.filter { rowsByAccount[$0.id] != nil }
        var tables: [ReportTable] = []
        var index = 0
        while index < reported.count {
            let slice = Array(reported[index..<min(index + accountsPerTable, reported.count)])
            let rows = slice.flatMap { a in (rowsByAccount[a.id] ?? []).sorted { $0.project < $1.project } }
            tables.append(ReportTable(rows: rows, accounts: slice.map(\.name), isPartial: slice.count < accountsPerTable))
            index += accountsPerTable
        }
        // Older unresolved follow-ups, kept separate.
        let outstanding = snapshot.workEvents.filter { e in
            e.at < week.start && !e.resolved && (e.nextAction != nil || e.kind == .followUpSet || e.kind == .request)
        }.map { e in
            OutstandingItem(account: snapshot.account(e.accountID ?? snapshot.project(e.projectID)?.accountID)?.name ?? "Unknown account",
                            project: snapshot.project(e.projectID)?.name ?? "Unknown project", summary: e.summary, since: e.at, nextAction: e.nextAction)
        }.sorted { $0.since < $1.since }
        let waiting = snapshot.tasks.filter { $0.status == .waiting && $0.area == .work && $0.createdAt < week.start }.map {
            OutstandingItem(account: snapshot.account($0.accountID)?.name ?? "—", project: snapshot.project($0.projectID)?.name ?? "—",
                            summary: "Waiting: \($0.title)", since: $0.createdAt, nextAction: $0.dependencyNote)
        }
        let label = "Week of \(ctx.localDate(of: week.start).iso) · cutoff \(ctx.localDate(of: cutoff).iso) \(ctx.hhmm(cutoff)) \(ctx.timeZoneID)"
        return WeeklyReport(weekStart: week.start, cutoff: cutoff, generatedAt: now, timeZoneID: ctx.timeZoneID, tables: tables,
                            outstanding: outstanding + waiting, unknowns: Array(Set(unknowns)).sorted(), cutoffLabel: label,
                            scheduledCutoff: scheduledCutoff)
    }

    /// Whether the scheduled report time collides with a busy block; if so, offer the first free moment after it.
    public static func reviewTime(_ snapshot: Snapshot, now: Date) -> (scheduled: Date, offerAfter: Date?) {
        let ctx = snapshot.preferences.reportContext
        let week = ctx.weekInterval(containing: now)
        let day = ctx.next(weekday: snapshot.preferences.reportWeekday, onOrAfter: ctx.localDate(of: week.start))
        let scheduled = ctx.instant(on: day, at: snapshot.preferences.reportTime)
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let busy = Intervals.union(planner.busySpans(on: day))
        if let clash = busy.first(where: { $0.contains(scheduled) }) { return (scheduled, clash.end) }
        return (scheduled, nil)
    }
}

public extension Snapshot {
    /// Records a work event with its real event time (it may be earlier than now).
    @discardableResult
    mutating func logWorkEvent(kind: WorkEventKind, summary: String, at: Date, accountID: UUID?, projectID: UUID?,
                               nextAction: String? = nil, nextActionDate: LocalDate? = nil, evidence: [EvidenceRef] = [], env: ActionEnv) -> WorkEvent {
        var e = WorkEvent(id: env.ids.next(), at: at, recordedAt: env.now, accountID: accountID, projectID: projectID, kind: kind,
                          summary: summary, nextAction: nextAction, nextActionDate: nextActionDate, evidence: evidence)
        e.isDemo = profileKind == .demo
        workEvents.append(e)
        return e
    }

    /// Re-tagging an event changes its labels only; its event time (and report week) is unchanged.
    mutating func retagWorkEvent(_ id: UUID, projectID: UUID?, accountID: UUID?) {
        update(\.workEvents, id: id) { $0.projectID = projectID; $0.accountID = accountID }
    }
}

// MARK: - F07 Career and commercial impact, A32

public struct CategoryTime: Hashable, Sendable {
    public var category: CareerCategory
    public var minutes: Int
    public var targetMinutes: Int?
    public var entries: [RecordRef]
    public var outcomes: Int
}

public struct CareerSummary: Hashable, Sendable {
    public var week: TimeSpan
    public var byCategory: [CategoryTime]
    public var confirmedWins: [Opportunity]
    public var missingNextAction: [Opportunity]
    public var missingFollowUps: [WorkEvent]
    public var prompt: String
    public var coverageNote: String
}

public enum CareerEngine {
    /// Time per category from measured focus sessions and logged blocks (never double counted),
    /// plus documented outcomes. A confirmed win requires the stage and attached evidence.
    public static func summary(_ snapshot: Snapshot, week: TimeSpan) -> CareerSummary {
        var spansByCategory: [CareerCategory: [TimeSpan]] = [:]
        var entries: [CareerCategory: [RecordRef]] = [:]
        for t in snapshot.timers where t.kind == .focus {
            let end = t.endedAt ?? t.lastTransitionAt
            guard end > t.startedAt, let task = snapshot.task(t.taskID) else { continue }
            let span = TimeSpan(start: t.startedAt, end: end)
            guard let clipped = span.intersection(week) else { continue }
            let cat = task.activityType.careerCategory
            spansByCategory[cat, default: []].append(clipped)
            entries[cat, default: []].append(RecordRef(.task, task.id))
        }
        for b in snapshot.blocks where b.kind == .logged || (b.kind == .fixed && b.category == .meeting && b.end <= week.end) {
            guard let clipped = b.span.intersection(week) else { continue }
            let cat: CareerCategory
            switch b.category {
            case .meeting, .call: cat = .businessDevelopment
            case .siteVisit: cat = .technicalDelivery
            case .study: cat = .learning
            case .training, .personal, .meal, .travel, .errand: cat = .personal
            default: cat = snapshot.task(b.taskID)?.activityType.careerCategory ?? .administration
            }
            spansByCategory[cat, default: []].append(clipped)
            entries[cat, default: []].append(RecordRef(.timeBlock, b.id))
        }
        var outcomes: [CareerCategory: Int] = [:]
        let events = snapshot.workEvents.filter { week.contains($0.at) }
        for e in events where e.kind.isCompletedAction {
            let cat: CareerCategory
            switch e.kind {
            case .submission, .approval, .siteVisit, .documentSent: cat = .technicalDelivery
            case .confirmedWin, .meetingHeld, .presentation, .vendorListStatus: cat = .businessDevelopment
            default: cat = .administration
            }
            outcomes[cat, default: 0] += 1
            entries[cat, default: []].append(RecordRef(.workEvent, e.id))
        }
        let targets = snapshot.preferences.careerTargetsMinutes
        let rows = CareerCategory.allCases.filter { $0 != .personal }.map { c in
            CategoryTime(category: c, minutes: Intervals.totalMinutes(spansByCategory[c] ?? []), targetMinutes: targets[c.rawValue],
                         entries: entries[c] ?? [], outcomes: outcomes[c] ?? 0)
        }
        let wins = snapshot.opportunities.filter { $0.isConfirmedWin && week.contains($0.updatedAt) }
        let openOpps = snapshot.opportunities.filter { $0.stage != .confirmedWin && $0.stage != .lost }
        let missing = openOpps.filter { ($0.nextAction ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
        let followUps = events.filter { ($0.kind == .meetingHeld || $0.kind == .submission) && $0.nextAction == nil && !$0.resolved }
        return CareerSummary(week: week, byCategory: rows, confirmedWins: wins, missingNextAction: missing, missingFollowUps: followUps,
                             prompt: "Which result this week shows the most commercial ownership?",
                             coverageNote: "Time from focus sessions and logged blocks only; untracked work is not estimated")
    }

    /// Drafts an entry from a chosen work event. Contribution and evidence come only from records;
    /// no revenue, probability or win is asserted without evidence.
    public static func draftAchievement(from eventID: UUID, in snapshot: Snapshot, contribution: String?) -> (title: String, contribution: String, evidence: [EvidenceRef], outcome: String, questions: [String], category: CareerCategory)? {
        guard let e = snapshot.workEvents.first(where: { $0.id == eventID }) else { return nil }
        var questions: [String] = []
        if e.evidence.isEmpty { questions.append("What evidence documents this?") }
        if e.kind != .confirmedWin { questions.append("Has the client confirmed an outcome?") }
        if snapshot.account(e.accountID)?.classification == nil { questions.append("Account classification unknown") }
        let outcome: String
        switch e.kind {
        case .confirmedWin where !e.evidence.isEmpty: outcome = "Confirmed win (evidence attached)"
        case .approval where !e.evidence.isEmpty: outcome = "Approval documented"
        default: outcome = "\(e.kind.title) recorded; outcome not yet confirmed"
        }
        let category: CareerCategory = [.submission, .approval, .siteVisit, .documentSent].contains(e.kind) ? .technicalDelivery : .businessDevelopment
        return (e.summary, contribution ?? "My contribution: …", e.evidence, outcome, questions, category)
    }
}

public extension Snapshot {
    @discardableResult
    mutating func saveAchievement(title: String, contribution: String, evidence: [EvidenceRef], outcome: String,
                                  questions: [String], category: CareerCategory, eventIDs: [UUID], env: ActionEnv) -> Achievement {
        var a = Achievement(id: env.ids.next(), at: env.now, title: title, contribution: contribution, evidence: evidence,
                            outcome: outcome, unresolvedQuestions: questions, category: category, workEventIDs: eventIDs)
        a.isDemo = profileKind == .demo
        achievements.append(a)
        return a
    }

    /// Advancing to confirmed win without evidence is refused.
    @discardableResult
    mutating func setOpportunityStage(_ id: UUID, _ stage: OpportunityStage, evidence: [EvidenceRef] = [], env: ActionEnv) -> Bool {
        guard let o = opportunities.first(where: { $0.id == id }) else { return false }
        if stage == .confirmedWin && o.evidence.isEmpty && evidence.isEmpty { return false }
        update(\.opportunities, id: id) { $0.stage = stage; $0.evidence += evidence; $0.updatedAt = env.now }
        return true
    }
}

// MARK: - A06 Meeting prep and A07 debrief

public struct MeetingPrep: Hashable, Sendable {
    public var meetingID: UUID
    public var title: String
    public var startsAt: Date
    public var agenda: [String]
    public var lastDecision: String?
    public var evidence: [EvidenceRef]
    public var documentsPromised: [String]
    public var relatedIdeas: [Idea]
    public var lastOutcome: String?
}

public enum MeetingAssistant {
    public static func prep(_ snapshot: Snapshot, meetingID: UUID) -> MeetingPrep? {
        guard let m = snapshot.meeting(meetingID) else { return nil }
        let previous = snapshot.meetings.filter { $0.id != m.id && $0.end <= m.start && ($0.projectID == m.projectID && m.projectID != nil || $0.accountID == m.accountID && m.accountID != nil) }
            .max { $0.start < $1.start }
        let lastDecision = snapshot.decisions.filter { d in
            (d.meetingID != nil && d.meetingID == previous?.id) || (m.projectID != nil && d.projectID == m.projectID)
        }.max { $0.at < $1.at }?.text
        return MeetingPrep(meetingID: m.id, title: m.title, startsAt: m.start, agenda: m.agenda, lastDecision: lastDecision,
                           evidence: m.evidence + (previous?.evidence ?? []), documentsPromised: m.promisedDocuments + (previous?.debriefs.flatMap(\.promised) ?? []),
                           relatedIdeas: RelatedIdeas.forMeeting(m, in: snapshot), lastOutcome: previous?.outcome)
    }

    /// Meetings eligible for a prep offer: not all-day, with a lead time that has not passed.
    public static func eligibleForPrep(_ snapshot: Snapshot, now: Date, leadMinutes: Int) -> [Meeting] {
        snapshot.meetings.filter { m in
            let offerAt = m.start.addingTimeInterval(Double(-leadMinutes) * 60)
            return now >= offerAt && now < m.start
        }
    }

    public enum DebriefMatch: Hashable, Sendable { case matched(UUID), ambiguous([UUID]), none }

    /// Matches a debrief trigger (meeting end or leaving a place) to a meeting by time and location.
    public static func matchDebrief(_ snapshot: Snapshot, at: Date, location: String? = nil, windowMinutes: Int = 45) -> DebriefMatch {
        let candidates = snapshot.meetings.filter { m in
            let afterEnd = at.timeIntervalSince(m.end) / 60
            return (afterEnd >= -10 && afterEnd <= Double(windowMinutes)) || m.span.contains(at)
        }
        var filtered = candidates
        if let location, !location.isEmpty {
            let byPlace = candidates.filter { ($0.location.map(TextNormalizer.normalize) ?? "") == TextNormalizer.normalize(location) }
            if !byPlace.isEmpty { filtered = byPlace }
        }
        if filtered.count == 1 { return .matched(filtered[0].id) }
        if filtered.isEmpty { return .none }
        return .ambiguous(filtered.sorted { $0.end > $1.end }.map(\.id))
    }
}

public extension Snapshot {
    /// Saves a debrief once per meeting and trigger; duplicate time and location prompts are suppressed.
    @discardableResult
    mutating func saveDebrief(meetingID: UUID, text: String, promised: [String], owedToMe: [String], followUp: LocalDate?,
                              decisions: [String], captureID: UUID? = nil, env: ActionEnv) -> MeetingDebrief? {
        guard meeting(meetingID) != nil else { return nil }
        let d = MeetingDebrief(id: env.ids.next(), at: env.now, whatHappened: text, promised: promised, owedToMe: owedToMe, followUpDate: followUp, captureID: captureID)
        update(\.meetings, id: meetingID) { $0.debriefs.append(d); if $0.outcome == nil { $0.outcome = text } }
        let m = meeting(meetingID)!
        for p in promised {
            var t = addTask(p, env: env, area: m.area, activity: .businessDevelopment)
            t.commitment = .iOwe; t.projectID = m.projectID; t.accountID = m.accountID; t.dueDate = followUp
            upsert(\.tasks, t)
        }
        for o in owedToMe {
            var t = addTask(o, env: env, area: m.area, activity: .businessDevelopment)
            t.commitment = .waitingFor; t.status = .waiting; t.waitingReviewDate = followUp; t.projectID = m.projectID; t.accountID = m.accountID
            upsert(\.tasks, t)
        }
        for text in decisions {
            let dec = Decision(id: env.ids.next(), text: text, at: env.now, meetingID: meetingID, projectID: m.projectID, area: m.area)
            self.decisions.append(dec)
            update(\.meetings, id: meetingID) { $0.decisionIDs.append(dec.id) }
        }
        if m.area == .work {
            logWorkEvent(kind: .meetingHeld, summary: m.title, at: m.start, accountID: m.accountID, projectID: m.projectID,
                         nextAction: promised.first, nextActionDate: followUp, env: env)
        }
        return d
    }
}

// MARK: - Ask my day

public struct AskResult: Hashable, Sendable {
    public var question: String
    public var refs: [RecordRef]
    public var lines: [String]
    public var range: TimeSpan?
    public var coverage: String
}

public enum AskMyDay {
    public enum Question: String, CaseIterable, Sendable {
        case promisedThisWeek = "What did I promise this week?"
        case waitingOnOthers = "What's waiting on someone else?"
        case thoughtDuringTraining = "What did I think of during training?"
        case fitStudy = "When can I fit 30 minutes of study?"
        case keptMoving = "What did I keep moving?"
    }

    public static func answer(_ q: Question, snapshot: Snapshot, ctx: TimeContext, now: Date) -> AskResult {
        let week = ctx.weekInterval(containing: now)
        switch q {
        case .promisedThisWeek:
            let tasks = snapshot.tasks.filter { $0.commitment == .iOwe && week.contains($0.createdAt) }
            let reminders = snapshot.reminders.filter { $0.kind == .promise && week.contains($0.createdAt) }
            return AskResult(question: q.rawValue, refs: tasks.map { RecordRef(.task, $0.id) } + reminders.map { RecordRef(.reminder, $0.id) },
                             lines: tasks.map { "\($0.title)\($0.status.isOpen ? "" : " · done")" } + reminders.map(\.title), range: week,
                             coverage: "Tasks marked I owe and promise reminders created this week")
        case .waitingOnOthers:
            let tasks = snapshot.tasks.filter { $0.status == .waiting || $0.commitment == .waitingFor }.filter(\.status.isOpen)
            return AskResult(question: q.rawValue, refs: tasks.map { RecordRef(.task, $0.id) },
                             lines: tasks.map { t in [t.title, t.person, t.waitingReviewDate.map { "review \($0.iso)" }].compactMap { $0 }.joined(separator: " · ") },
                             range: nil, coverage: "All open waiting items")
        case .thoughtDuringTraining:
            let caps = snapshot.captures.filter { $0.context.workoutLogID != nil }
            return AskResult(question: q.rawValue, refs: caps.map { RecordRef(.capture, $0.id) }, lines: caps.map(\.workingText), range: nil,
                             coverage: "Captures saved while a workout log was open")
        case .fitStudy:
            let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
            var lines: [String] = []
            var date = planner.today
            for _ in 0..<7 {
                if let gap = planner.gaps(on: date, from: date == planner.today ? now : nil, minMinutes: 30).first {
                    lines.append("\(date.iso) \(ctx.hhmm(gap.start))–\(ctx.hhmm(gap.end))")
                }
                if lines.count >= 3 { break }
                date = ctx.adding(days: 1, to: date)
            }
            return AskResult(question: q.rawValue, refs: [], lines: lines, range: TimeSpan(start: now, end: ctx.adding(days: 7, to: now)),
                             coverage: "Gaps of 30+ minutes in the next 7 days, after buffers")
        case .keptMoving:
            let tasks = snapshot.tasks.filter { $0.deferrals.count >= 2 }.sorted { $0.deferrals.count > $1.deferrals.count }
            return AskResult(question: q.rawValue, refs: tasks.map { RecordRef(.task, $0.id) },
                             lines: tasks.map { "\($0.title) · moved \($0.deferrals.count)× (\($0.deliberateDeferralCount) by choice)" }, range: nil,
                             coverage: "Tasks with two or more recorded deferrals")
        }
    }
}
