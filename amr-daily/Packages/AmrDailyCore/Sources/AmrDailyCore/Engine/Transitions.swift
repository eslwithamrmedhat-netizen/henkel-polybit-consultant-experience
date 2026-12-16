import Foundation

// MARK: - F08 Intentional Instagram use (A18)

public enum InstagramPurpose: String, Codable, CaseIterable, Sendable {
    case posting, replying, researching, browsing
    public var title: String { rawValue.capitalized }
}

public struct InstagramPrompt: Hashable, Sendable {
    public var blockID: UUID
    public var lastTaskID: UUID?
    public var lastTaskTitle: String?
    public var purposes: [InstagramPurpose]
    public var reminderOptions: [Int]
}

public enum InstagramGate {
    /// Asks once per eligible work block. Silent outside work blocks, when the rule is paused or off,
    /// and on repeat opens in the same block (which also prevents app-switching loops).
    public static func evaluate(_ snapshot: Snapshot, now: Date, ruleID: String = "A18") -> InstagramPrompt? {
        let rule = snapshot.rule(ruleID)
        guard rule.enabled, !rule.paused else { return nil }
        guard let block = snapshot.blocks.first(where: { b in
            b.area == .work && b.span.contains(now) && b.kind != .logged && [.task, .focus, .meeting, .call, .siteVisit].contains(b.category)
        }) else { return nil }
        if snapshot.promptsShown["F08:\(block.id.uuidString)"] != nil { return nil }
        let lastTaskID = snapshot.activeFocusTimer?.taskID ?? block.taskID ?? snapshot.resume?.taskID
        let options = snapshot.preferences.instagramReturnReminderMinutes.map { [$0] } ?? [5, 10, 15]
        return InstagramPrompt(blockID: block.id, lastTaskID: lastTaskID, lastTaskTitle: snapshot.task(lastTaskID)?.title,
                               purposes: InstagramPurpose.allCases, reminderOptions: options)
    }
}

public extension Snapshot {
    /// Records the answer (or dismissal) for this block and, only if I chose one, a local return reminder.
    @discardableResult
    mutating func answerInstagramPrompt(_ prompt: InstagramPrompt, purpose: InstagramPurpose?, returnAfterMinutes: Int?, env: ActionEnv) -> ReminderItem? {
        markPromptShown("F08:\(prompt.blockID.uuidString)", at: env.now)
        guard let minutes = returnAfterMinutes, minutes > 0 else { return nil }
        let title = preferences.privateDisplay ? "Back to your task" : "Back to \(prompt.lastTaskTitle ?? "your task")"
        var r = ReminderItem(id: env.ids.next(), title: title, fireAt: env.now.addingTimeInterval(Double(minutes) * 60),
                             timeZoneID: env.ctx.timeZoneID, kind: .start, taskID: prompt.lastTaskID, createdAt: env.now, area: .work)
        r.isDemo = profileKind == .demo
        reminders.append(r)
        return r
    }
}

// MARK: - F09 CarPlay brief (A19)

public struct SpokenBrief: Hashable, Sendable {
    public var text: String
    public var skipAudio: Bool
}

public enum DriveBrief {
    /// Short brief: next appointment, departure constraint and one outstanding commitment.
    /// Private by default: no names, clients, amounts or note content unless I opt in.
    public static func make(_ snapshot: Snapshot, ctx: TimeContext, now: Date, audioEnabled: Bool = true) -> SpokenBrief {
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let includeNames = snapshot.preferences.spokenBriefIncludesNames && !snapshot.preferences.privateDisplay
        var parts: [String] = []
        if let next = planner.nextCommitment(after: now) {
            let label = includeNames ? next.title : genericLabel(for: next.ref, in: snapshot)
            parts.append("Next: \(label) at \(ctx.hhmm(next.start)).")
            if let leave = next.leaveAt {
                let mins = ctx.minutes(from: now, to: leave)
                parts.append(mins <= 0 ? "You should already be on the way." : "Leave by \(ctx.hhmm(leave)), in \(mins) minutes.")
            }
        } else {
            parts.append("Nothing else is scheduled today.")
        }
        let owed = snapshot.tasks.filter { $0.commitment == .iOwe && $0.status.isOpen }.sorted { ($0.dueDate ?? LocalDate(year: 9999, month: 1, day: 1)) < ($1.dueDate ?? LocalDate(year: 9999, month: 1, day: 1)) }
        if let first = owed.first {
            parts.append(includeNames ? "One promise open: \(first.title)." : "You have \(owed.count) open promise\(owed.count == 1 ? "" : "s").")
        }
        return SpokenBrief(text: parts.joined(separator: " "), skipAudio: !audioEnabled)
    }

    static func genericLabel(for ref: RecordRef, in snapshot: Snapshot) -> String {
        switch ref.kind {
        case .plannedSession: return snapshot.session(ref.id).map { $0.type.title.lowercased() == "rest" ? "rest" : "training" } ?? "training"
        case .timeBlock:
            guard let b = snapshot.block(ref.id) else { return "an appointment" }
            switch b.category {
            case .meeting, .call: return b.area == .work ? "a work meeting" : "a meeting"
            case .siteVisit: return "a site visit"
            case .training: return "training"
            default: return "an appointment"
            }
        default: return "an appointment"
        }
    }
}

// MARK: - F09 Gym arrival / NFC (A20, A21)

public enum GymTrigger: String, Codable, Sendable { case arrival, nfc, manual }

public struct GymOffer: Hashable, Sendable {
    public var sessionID: UUID?
    public var templateID: UUID?
    public var title: String
    public var previousPerformance: String?
    public var trigger: GymTrigger
}

public extension Snapshot {
    /// Offers today's session with previous performance. Arrival and an NFC scan for the same session
    /// produce one offer, and neither records attendance: only Start does.
    mutating func gymOffer(trigger: GymTrigger, templateID: UUID? = nil, env: ActionEnv) -> GymOffer? {
        let today = env.ctx.localDate(of: env.now)
        let session = sessions.filter { $0.date == today && ($0.status == .planned || $0.status == .moved) && $0.type != .rest }
            .min { abs($0.start.timeIntervalSince(env.now)) < abs($1.start.timeIntervalSince(env.now)) }
        let key = "gymOffer:\(session?.id.uuidString ?? templateID?.uuidString ?? "none"):\(today.iso)"
        if trigger != .manual {
            guard claim(key, at: env.now) else { return nil }
        }
        let tmplID = templateID ?? session?.templateID
        let type = session?.type ?? template(tmplID)?.type ?? .gym
        return GymOffer(sessionID: session?.id, templateID: tmplID, title: session?.title ?? template(tmplID)?.name ?? "Workout",
                        previousPerformance: previousPerformance(templateID: tmplID, type: type), trigger: trigger)
    }
}

// MARK: - F09 Wallet tap (A25)

public struct WalletSignal: Hashable, Sendable {
    public var merchant: String?
    public var amountText: String?
    public var currency: String?
    public var cardName: String?
    public var at: Date
    public init(merchant: String?, amountText: String?, currency: String?, cardName: String?, at: Date) {
        self.merchant = merchant; self.amountText = amountText; self.currency = currency; self.cardName = cardName; self.at = at
    }
}

public struct ExpenseDraft: Hashable, Sendable {
    public var amount: Money?
    public var merchant: String?
    public var category: String
    public var at: Date
    public var possibleDuplicateID: UUID?
    public var needsAmount: Bool { amount == nil }
    public var fingerprint: String
}

public enum WalletDrafts {
    /// Uses only fields actually provided. A tap is a cue, not proof of settlement.
    public static func draft(from s: WalletSignal, snapshot: Snapshot) -> ExpenseDraft {
        let currency = s.currency?.uppercased() ?? snapshot.preferences.currency
        let amount = s.amountText.flatMap { Money(parsing: TextNormalizer.westernDigits($0), currency: currency) }
        let category = s.merchant.map { BilingualParser.category(for: $0) } ?? "General"
        let fp = Ledger.fingerprint(amount: amount, merchant: s.merchant, at: s.at, ctx: snapshot.home)
        let dup = Ledger.findDuplicate(amount: amount, merchant: s.merchant, at: s.at, in: snapshot)
        return ExpenseDraft(amount: amount, merchant: s.merchant, category: category, at: s.at, possibleDuplicateID: dup?.id, fingerprint: fp)
    }
}

// MARK: - A17 Work Focus

public struct FocusOffer: Hashable, Sendable {
    public enum Phase: String, Sendable { case started, ended }
    public var phase: Phase
    public var pinnedTaskID: UUID?
    public var usable: UsableTime?
    public var resumePrompt: String?
}

public enum WorkFocus {
    /// On start: pinned task and available time. On end: a resume-note prompt. System Focus is never modified.
    public static func offer(_ snapshot: Snapshot, phase: FocusOffer.Phase, ctx: TimeContext, now: Date) -> FocusOffer {
        switch phase {
        case .started:
            let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
            return FocusOffer(phase: .started, pinnedTaskID: snapshot.pinnedTask?.id, usable: planner.usableTime(), resumePrompt: nil)
        case .ended:
            let task = snapshot.activeFocusTimer?.taskID ?? snapshot.pinnedTask?.id
            return FocusOffer(phase: .ended, pinnedTaskID: task, usable: nil, resumePrompt: "Where did you stop, and what's the next step?")
        }
    }
}

public extension Snapshot {
    mutating func saveResumeNote(taskID: UUID?, lastAction: String, nextStep: String?, route: String?, env: ActionEnv) {
        resume = ResumePoint(taskID: taskID, lastAction: lastAction, nextStep: nextStep, sourceLink: task(taskID)?.sourceLink, route: route, at: env.now)
        if let taskID {
            update(\.tasks, id: taskID) {
                $0.resumeNote = lastAction
                if let nextStep { $0.nextStep = nextStep }
                $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .resumeNote, note: lastAction))
            }
        }
    }
}
