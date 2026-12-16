import Foundation

public enum ProposalSection: String, Codable, Hashable, Sendable, CaseIterable {
    case new, updateExisting, possibleDuplicate, needsClarification
    public var title: String {
        switch self {
        case .new: return "New"
        case .updateExisting: return "Update existing"
        case .possibleDuplicate: return "Possible duplicate"
        case .needsClarification: return "Needs clarification"
        }
    }
}

public struct ClarificationOption: Codable, Hashable, Sendable, Identifiable {
    public var id: String { label }
    public var label: String
    public var time: LocalTime?
    public var currency: String?
}

public struct Clarification: Codable, Hashable, Sendable {
    public enum Field: String, Codable, Sendable { case time, date, currency, target }
    public var field: Field
    public var question: String
    public var options: [ClarificationOption]
}

/// One editable suggestion derived from one phrase of a capture.
public struct Proposal: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: ProposalKind
    public var section: ProposalSection
    public var phrase: String
    public var title: String
    public var detail: String
    public var date: LocalDate?
    public var time: LocalTime?
    public var durationMinutes: Int?
    public var amount: Money?
    public var category: String?
    public var projectID: UUID?
    public var target: RecordRef?
    public var duplicateOf: RecordRef?
    public var clarification: Clarification?
    public var conflicts: [String]
    public var notes: [String]
    public var newLeaveAt: Date?
    public var linkedTaskID: UUID?
    public var selected: Bool

    /// Stable identity used to make re-applying safe.
    public var fingerprint: String {
        let subject = TextNormalizer.fingerprint(title)
        let amountKey = amount.map { "\($0.minorUnits)\($0.currency)" } ?? "-"
        return [kind.rawValue, subject, date?.iso ?? "-", time?.hhmm ?? "-", amountKey, target.map { $0.id.uuidString } ?? "-"].joined(separator: "|")
    }

    public var isApplicable: Bool { selected && clarification == nil }
}

public struct BrainDumpPreview: Hashable, Sendable {
    public var captureID: UUID
    public var original: String
    public var proposals: [Proposal]
    /// The same recording was imported before: matching proposals start deselected.
    public var isRepeatImport: Bool

    public func proposals(in section: ProposalSection) -> [Proposal] { proposals.filter { $0.section == section } }
    public var selectedCount: Int { proposals.filter(\.isApplicable).count }
}

public struct ApplyResult: Hashable, Sendable {
    public var created: [RecordRef]
    public var updated: [RecordRef]
    public var skippedAsAlreadyApplied: Int
    /// Proposals the user may also send to an external service (e.g. Apple Reminders). Never automatic.
    public var externalWriteCandidates: [RecordRef]
}

/// F01: turns one capture into a reviewable set of proposals against existing records.
public struct BrainDumpPlanner: Sendable {
    public let snapshot: Snapshot
    public let env: ActionEnv

    public init(snapshot: Snapshot, env: ActionEnv) { self.snapshot = snapshot; self.env = env }

    private var ctx: TimeContext { env.ctx }
    private var today: LocalDate { ctx.localDate(of: env.now) }

    public func preview(captureID: UUID) -> BrainDumpPreview? {
        guard let capture = snapshot.capture(captureID) else { return nil }
        return preview(text: capture.workingText, captureID: captureID, fingerprint: capture.fingerprint)
    }

    public func preview(text: String, captureID: UUID, fingerprint: String? = nil) -> BrainDumpPreview {
        let parser = BilingualParser(context: ctx, now: env.now)
        let clauses = parser.parse(text)
        var proposals: [Proposal] = []
        let project = snapshot.matchProject(in: text)
        for clause in clauses {
            proposals.append(contentsOf: propose(clause, parser: parser, projectID: project?.id))
        }
        // Repeat import: an earlier capture with the same words already applied these proposals.
        let fp = fingerprint ?? TextNormalizer.fingerprint(text)
        let earlier = snapshot.captures.filter { $0.id != captureID && $0.fingerprint == fp }
        let applied = Set(earlier.flatMap(\.appliedProposalFingerprints))
        var repeatImport = !earlier.isEmpty
        for i in proposals.indices where applied.contains(proposals[i].fingerprint) && proposals[i].section != .possibleDuplicate {
            proposals[i].section = .possibleDuplicate
            proposals[i].selected = false
            proposals[i].notes.append("Already applied from an earlier capture")
            repeatImport = true
        }
        return BrainDumpPreview(captureID: captureID, original: text, proposals: proposals, isRepeatImport: repeatImport)
    }

    private func newProposal(_ kind: ProposalKind, _ clause: ParsedClause, title: String) -> Proposal {
        Proposal(id: env.ids.next(), kind: kind, section: .new, phrase: clause.original, title: title, detail: "",
                 date: nil, time: nil, durationMinutes: nil, amount: nil, category: nil, projectID: nil, target: nil,
                 duplicateOf: nil, clarification: nil, conflicts: [], notes: [], newLeaveAt: nil, linkedTaskID: nil, selected: true)
    }

    private func timeClarification(_ options: [LocalTime], clause: ParsedClause) -> Clarification {
        let label = clause.timePhrase.map { "“\($0)”" } ?? "that time"
        return Clarification(field: .time, question: "Which \(label) do you mean?",
                             options: options.map { ClarificationOption(label: $0.hhmm, time: $0, currency: nil) })
    }

    func propose(_ clause: ParsedClause, parser: BilingualParser, projectID: UUID?) -> [Proposal] {
        switch clause.kind {
        case .moveTraining: return [proposeTrainingMove(clause)]
        case .reminder: return [proposeReminder(clause, projectID: projectID)]
        case .expense: return proposeExpenses(clause)
        case .idea: return [proposeIdea(clause, projectID: projectID)]
        case .task, .waiting: return [proposeTask(clause, projectID: projectID)]
        case .decision:
            var p = newProposal(.decision, clause, title: clause.subject)
            p.detail = "Decision"; p.projectID = projectID
            return [p]
        case .note, .workout:
            // A plain sentence with a number but no currency may be an expense: ask only about currency.
            if let amount = unlabeledAmount(clause) {
                var p = newProposal(.expense, clause, title: amount.label)
                p.category = BilingualParser.category(for: clause.original)
                p.amount = Money(minorUnits: amount.minor, currency: snapshot.preferences.currency)
                p.clarification = Clarification(field: .currency, question: "Which currency is \(amount.text)?",
                                                options: ["AED", "USD", "EUR"].map { ClarificationOption(label: $0, time: nil, currency: $0) })
                p.section = .needsClarification
                p.detail = "Expense · currency not said"
                return [p]
            }
            var p = newProposal(.note, clause, title: clause.subject)
            p.detail = "Note"; p.projectID = projectID
            return [p]
        }
    }

    private func unlabeledAmount(_ clause: ParsedClause) -> (minor: Int64, text: String, label: String)? {
        let cues = ["paid", "spent", "cost", "دفعت", "parking", "taxi", "lunch", "coffee", "باركنج", "تاكسي", "قهوه", "غداء"]
        guard cues.contains(where: { clause.normalized.contains($0) }),
              let r = clause.normalized.range(of: "\\d+(\\.\\d+)?", options: .regularExpression),
              let money = Money(parsing: String(clause.normalized[r])) else { return nil }
        let label = clause.original.split(separator: " ").first.map(String.init) ?? "Expense"
        return (money.minorUnits, String(clause.normalized[r]), label.capitalized)
    }

    // MARK: Training

    func proposeTrainingMove(_ clause: ParsedClause) -> Proposal {
        let date = clause.date ?? today
        let candidates = snapshot.sessions.filter { s in
            s.date == date && s.status != .completed && s.status != .skipped && (clause.trainingType == nil || clause.trainingType == .gym || s.type == clause.trainingType)
        }.sorted { $0.start < $1.start }
        var p = newProposal(.moveTraining, clause, title: "Move training")
        p.date = date
        guard let session = candidates.first else {
            p.section = .needsClarification
            p.clarification = Clarification(field: .target, question: "No planned training on \(date.iso). Add a new session instead?", options: [])
            p.detail = "No matching session"
            return p
        }
        p.title = "Move \(session.title)"
        p.target = RecordRef(.plannedSession, session.id)
        p.durationMinutes = session.durationMinutes
        p.section = .updateExisting
        switch clause.time {
        case .ambiguous(let options)?:
            p.section = .needsClarification
            p.clarification = timeClarification(options, clause: clause)
            p.detail = "\(ctx.hhmm(session.start)) to ?"
            return p
        case .exact(let time)?:
            p.time = time
            let newStart = ctx.instant(on: date, at: time)
            let newEnd = newStart.addingTimeInterval(Double(session.durationMinutes) * 60)
            let lead = session.buffers.departureLeadMinutes
            let leave = lead > 0 ? newStart.addingTimeInterval(Double(-lead) * 60) : nil
            p.newLeaveAt = leave
            p.detail = "\(ctx.hhmm(session.start)) to \(ctx.hhmm(newStart))" + (leave.map { " · Leave at \(ctx.hhmm($0))" } ?? "")
            if newStart == session.start {
                p.section = .possibleDuplicate; p.selected = false; p.duplicateOf = p.target
                p.notes.append("Already planned at \(time.hhmm)")
            }
            if session.isFixedClass {
                p.notes.append("\(session.title) has a published start. Moving it changes your plan, not the class.")
                p.selected = false
            }
            let newBusy = TimeSpan(start: newStart.addingTimeInterval(Double(-session.buffers.beforeMinutes) * 60),
                                   end: newEnd.addingTimeInterval(Double(session.buffers.afterMinutes) * 60))
            let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: env.now)
            for b in planner.blocks(on: date) where b.countsAsBusy && b.kind != .logged && b.kind != .deadline && b.busySpan.overlaps(newBusy) {
                p.conflicts.append("Overlaps \(b.title) (\(ctx.hhmm(b.start))–\(ctx.hhmm(b.end)))")
            }
            if let stop = Optional(ctx.instant(on: date, at: snapshot.preferences.dayStopTime)), newEnd > stop {
                p.conflicts.append("Ends after your stop time \(snapshot.preferences.dayStopTime.hhmm)")
            }
            return p
        case nil:
            p.section = .needsClarification
            p.clarification = Clarification(field: .time, question: "What time should training move to?", options: [])
            return p
        }
    }

    // MARK: Reminders

    func proposeReminder(_ clause: ParsedClause, projectID: UUID?) -> Proposal {
        var p = newProposal(.reminder, clause, title: clause.subject)
        p.projectID = projectID
        p.date = clause.date
        switch clause.time {
        case .exact(let t)?:
            p.time = t
            if p.date == nil {
                let candidate = ctx.instant(on: today, at: t)
                if candidate > env.now { p.date = today } else {
                    p.section = .needsClarification
                    p.clarification = Clarification(field: .date, question: "\(t.hhmm) has passed today. Which day?", options: [
                        ClarificationOption(label: "Tomorrow", time: t, currency: nil)])
                }
            }
        case .ambiguous(let options)?:
            p.section = .needsClarification
            p.clarification = timeClarification(options, clause: clause)
        case nil:
            p.section = .needsClarification
            p.clarification = Clarification(field: .time, question: "When should I remind you?", options: [])
        }
        if let d = p.date, let t = p.time {
            let dayLabel = d == ctx.adding(days: 1, to: today) ? "Tomorrow" : (d == today ? "Today" : d.iso)
            p.detail = "\(dayLabel) · \(t.hhmm) \(ctx.timeZoneID == TimeContext.dubaiID ? "Dubai" : ctx.timeZoneID)"
            let fire = ctx.instant(on: d, at: t)
            let subjectKeys = TextNormalizer.keywords(p.title)
            for r in snapshot.reminders where r.status == .scheduled {
                let similar = Similarity.jaccard(subjectKeys, TextNormalizer.keywords(r.title)) >= 0.6
                guard similar else { continue }
                if r.fireAt == fire {
                    p.section = .possibleDuplicate; p.selected = false; p.duplicateOf = RecordRef(.reminder, r.id)
                    p.notes.append("A reminder already exists at this time")
                } else if ctx.localDate(of: r.fireAt) == d {
                    p.section = .updateExisting; p.target = RecordRef(.reminder, r.id)
                    p.notes.append("Changes the existing reminder from \(ctx.hhmm(r.fireAt))")
                }
            }
            if p.target == nil, p.duplicateOf == nil,
               let task = snapshot.tasks.first(where: { $0.status.isOpen && Similarity.jaccard(subjectKeys, TextNormalizer.keywords($0.title)) >= 0.6 }) {
                p.notes.append("Linked to task “\(task.title)”")
                p.linkedTaskID = task.id
            }
        }
        return p
    }

    // MARK: Expenses

    func proposeExpenses(_ clause: ParsedClause) -> [Proposal] {
        clause.amounts.map { amount in
            var p = newProposal(.expense, clause, title: amount.label)
            p.amount = amount.money
            p.category = amount.category
            p.date = clause.date ?? today
            p.detail = "Expense · \(amount.category)"
            let day = ctx.dayInterval(p.date!)
            if let dup = snapshot.expenses.first(where: { e in
                e.status != .voided && e.amount == amount.money && day.contains(e.at) &&
                (e.category == amount.category || TextNormalizer.normalize(e.merchant ?? "") == TextNormalizer.normalize(amount.label))
            }) {
                p.section = .possibleDuplicate; p.selected = false; p.duplicateOf = RecordRef(.expense, dup.id)
                p.notes.append("Same amount already recorded today")
            }
            return p
        }
    }

    // MARK: Ideas and tasks

    func proposeIdea(_ clause: ParsedClause, projectID: UUID?) -> Proposal {
        var p = newProposal(.idea, clause, title: clause.subject)
        p.projectID = projectID
        p.detail = "Idea" + (projectID.flatMap { snapshot.project($0)?.name }.map { " · \($0)" } ?? "")
        let fp = TextNormalizer.fingerprint(clause.subject)
        if let dup = snapshot.ideas.first(where: { TextNormalizer.fingerprint($0.title) == fp }) {
            p.section = .possibleDuplicate; p.selected = false; p.duplicateOf = RecordRef(.idea, dup.id)
        }
        return p
    }

    func proposeTask(_ clause: ParsedClause, projectID: UUID?) -> Proposal {
        var p = newProposal(clause.kind == .waiting ? .waiting : .task, clause, title: clause.subject)
        p.projectID = projectID
        p.date = clause.date
        if case .exact(let t)? = clause.time { p.time = t }
        if case .ambiguous(let options)? = clause.time {
            p.section = .needsClarification; p.clarification = timeClarification(options, clause: clause)
        }
        p.detail = clause.kind == .waiting ? "Waiting for" : "Task"
        let keys = TextNormalizer.keywords(clause.subject)
        if let dup = snapshot.tasks.first(where: { $0.status.isOpen && Similarity.jaccard(keys, TextNormalizer.keywords($0.title)) >= 0.8 }) {
            p.section = .possibleDuplicate; p.selected = false; p.duplicateOf = RecordRef(.task, dup.id)
        }
        return p
    }
}

public enum Similarity {
    public static func jaccard(_ a: Set<String>, _ b: Set<String>) -> Double {
        if a.isEmpty || b.isEmpty { return 0 }
        return Double(a.intersection(b).count) / Double(a.union(b).count)
    }
}

// MARK: - Applying

public extension Snapshot {
    /// Resolves a clarification by choosing an option.
    static func resolve(_ proposal: Proposal, with option: ClarificationOption, ctx: TimeContext, today: LocalDate) -> Proposal {
        var p = proposal
        switch proposal.clarification?.field {
        case .time?:
            p.time = option.time
            if p.date == nil { p.date = today }
            if p.target != nil && p.kind == .moveTraining { p.section = .updateExisting } else { p.section = .new }
        case .date?:
            p.date = ctx.adding(days: 1, to: today)
            p.section = .new
        case .currency?:
            if let c = option.currency, let amount = p.amount { p.amount = Money(minorUnits: amount.minorUnits, currency: c) }
            p.section = .new
        default:
            break
        }
        p.clarification = nil
        p.selected = true
        return p
    }

    /// Applies the selected, clarified proposals of one capture as one change. Safe to call twice:
    /// a proposal already applied from this or an identical capture is skipped.
    @discardableResult
    mutating func applyProposals(_ proposals: [Proposal], captureID: UUID, env: ActionEnv) -> ApplyResult {
        var created: [RecordRef] = []
        var updated: [RecordRef] = []
        var skipped = 0
        var external: [RecordRef] = []
        let capture = self.capture(captureID)
        let alreadyApplied = Set(captures.filter { $0.fingerprint == capture?.fingerprint || $0.id == captureID }
            .flatMap(\.appliedProposalFingerprints))
        var appliedNow: [String] = []
        let ctx = env.ctx
        for p in proposals where p.isApplicable {
            if alreadyApplied.contains(p.fingerprint) { skipped += 1; continue }
            switch p.kind {
            case .moveTraining:
                guard let target = p.target, let date = p.date, let time = p.time, let session = session(target.id) else { continue }
                let newStart = ctx.instant(on: date, at: time)
                let newEnd = newStart.addingTimeInterval(Double(session.durationMinutes) * 60)
                update(\.sessions, id: session.id) {
                    $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: "Brain dump"))
                    $0.start = newStart; $0.end = newEnd; $0.status = .moved
                }
                updated.append(target)
            case .reminder:
                guard let date = p.date, let time = p.time else { continue }
                let fire = ctx.instant(on: date, at: time)
                if let target = p.target, target.kind == .reminder {
                    update(\.reminders, id: target.id) { $0.fireAt = fire; $0.snoozedUntil = nil }
                    updated.append(target)
                } else {
                    var r = ReminderItem(id: env.ids.next(), title: p.title, fireAt: fire, timeZoneID: ctx.timeZoneID,
                                         kind: .task, createdAt: env.now, area: p.projectID.flatMap { project($0)?.area } ?? .personal)
                    r.captureID = captureID
                    r.taskID = p.linkedTaskID
                    r.isDemo = profileKind == .demo
                    reminders.append(r)
                    created.append(RecordRef(.reminder, r.id)); external.append(RecordRef(.reminder, r.id))
                }
            case .expense:
                guard let amount = p.amount else { continue }
                var at = env.now
                if let d = p.date, d != ctx.localDate(of: env.now) { at = ctx.instant(on: d, at: LocalTime(hour: 12)) }
                var e = Expense(id: env.ids.next(), amount: amount, category: p.category ?? "General", at: at,
                                timeZoneID: ctx.timeZoneID, merchant: p.title, status: .posted, source: .manual)
                e.captureID = captureID
                e.fingerprint = "\(amount.minorUnits)|\(amount.currency)|\(ctx.localDate(of: at).iso)|\(TextNormalizer.normalize(p.title))"
                e.isDemo = profileKind == .demo
                expenses.append(e)
                created.append(RecordRef(.expense, e.id))
            case .idea:
                var idea = Idea(id: env.ids.next(), title: p.title, body: p.phrase, createdAt: env.now, captureID: captureID,
                                sourceLabel: capture?.context.label, tags: p.projectID.flatMap { project($0).map { [$0.name] } } ?? [],
                                projectID: p.projectID, area: p.projectID.flatMap { project($0)?.area } ?? .personal)
                idea.history = [ChangeEvent(id: env.ids.next(), at: env.now, kind: .created)]
                ideas.append(idea)
                created.append(RecordRef(.idea, idea.id))
            case .task, .waiting:
                var t = addTask(p.title, env: env, area: p.projectID.flatMap { project($0)?.area } ?? .work, captureID: captureID)
                if let d = p.date, let time = p.time { t.plannedStart = ctx.instant(on: d, at: time) }
                else if let d = p.date { t.dueDate = d }
                if p.kind == .waiting { t.commitment = .waitingFor; t.status = .waiting }
                t.projectID = p.projectID
                upsert(\.tasks, t)
                created.append(RecordRef(.task, t.id))
            case .decision:
                let d = Decision(id: env.ids.next(), text: p.title, at: env.now, projectID: p.projectID, captureID: captureID)
                decisions.append(d)
                created.append(RecordRef(.decision, d.id))
            case .note, .workout:
                let n = Note(id: env.ids.next(), body: p.phrase, createdAt: env.now, captureID: captureID, projectID: p.projectID,
                             area: p.projectID.flatMap { project($0)?.area } ?? .personal)
                notes.append(n)
                created.append(RecordRef(.note, n.id))
            }
            appliedNow.append(p.fingerprint)
        }
        update(\.captures, id: captureID) {
            $0.appliedProposalFingerprints.append(contentsOf: appliedNow)
            $0.linkedRecords.append(contentsOf: created + updated)
            $0.state = appliedNow.isEmpty ? $0.state : .applied
        }
        return ApplyResult(created: created, updated: updated, skippedAsAlreadyApplied: skipped, externalWriteCandidates: external)
    }

    /// "Keep note": the capture stays as an inbox note with no proposals applied.
    mutating func keepCaptureAsNote(_ captureID: UUID, env: ActionEnv) {
        update(\.captures, id: captureID) { $0.state = .keptAsNote }
    }
}
