import Foundation

// MARK: - Events, inputs and outcomes

public enum EventOrigin: String, Codable, Sendable {
    /// Pre-scheduled local time or foreground reconciliation.
    case schedule
    /// A personal automation in Shortcuts called an App Intent.
    case shortcut
    /// Provider callback, background opportunity or import.
    case system
    /// I tapped the in-app control (Replan, Close day, …). Not gated by enable/pause.
    case manual
    /// Preview with synthetic input. Validates logic only.
    case simulated
}

public struct AutomationEvent: Sendable {
    public var ruleID: String
    public var origin: EventOrigin
    /// Stable per occurrence (for example a date, a block ID or an external notification ID).
    public var occurrence: String
    public var fields: [String: String]
    public init(ruleID: String, origin: EventOrigin, occurrence: String, fields: [String: String] = [:]) {
        self.ruleID = ruleID; self.origin = origin; self.occurrence = occurrence; self.fields = fields
    }
    public var idempotencyKey: String { "auto:\(ruleID):\(occurrence)" }
}

public struct AutomationInputs: Sendable {
    public var unavailable: Set<Requirement>
    public var osMajorVersion: Int
    public var liveTravelMinutes: [UUID: Int]
    public var importedWorkouts: [WorkoutLog]
    public var importedMeasurements: [Measurement]
    public var signalFilter: SignalFilter?
    public var providerBatches: [ProviderBatch]
    public var providerFailures: [ConnectionKind: ProviderFailure]
    public init(unavailable: Set<Requirement> = [], osMajorVersion: Int = 26, liveTravelMinutes: [UUID: Int] = [:],
                importedWorkouts: [WorkoutLog] = [], importedMeasurements: [Measurement] = [], signalFilter: SignalFilter? = nil,
                providerBatches: [ProviderBatch] = [], providerFailures: [ConnectionKind: ProviderFailure] = [:]) {
        self.unavailable = unavailable; self.osMajorVersion = osMajorVersion; self.liveTravelMinutes = liveTravelMinutes
        self.importedWorkouts = importedWorkouts; self.importedMeasurements = importedMeasurements; self.signalFilter = signalFilter
        self.providerBatches = providerBatches; self.providerFailures = providerFailures
    }
}

public enum AutomationOffer: Sendable {
    case morningBrief(MorningBrief)
    case replan(ReplanPreview)
    case closeDay(Rhythm.DayCloseSummary)
    case weeklyReport(WeeklyReport, offerAfter: Date?)
    case weeklyReview(ReviewAggregator.WeeklyReview)
    case meetingPrep(MeetingPrep)
    case debrief(MeetingAssistant.DebriefMatch)
    case departure(Rhythm.Departure)
    case dueSoon([Rhythm.DueItem])
    case schedulePreview(SchedulePreviewResult)
    case deferral([DeferralOffer], firstStep: String?, nextGap: TimeSpan?)
    case procrastination(ProcrastinationPrompt)
    case checkpoint([CheckpointOption])
    case estimate(EstimateResult)
    case brainDump(BrainDumpPreview)
    case relatedIdeas([Idea])
    case focus(FocusOffer)
    case instagram(InstagramPrompt)
    case driveBrief(SpokenBrief)
    case gym(GymOffer)
    case training(TrainingHeadsUp)
    case interval(IntervalStep)
    case reconcile(ImportOutcome)
    case expenseDraft(ExpenseDraft)
    case budgetAlert(Ledger.BudgetStatus)
    case csvPreview([Ledger.CSVCandidate])
    case signal(SignalDecision)
    case sync(RefreshAllResult)
    case timeZone(Rhythm.TimeZoneChange)
    case career(CareerSummary)

    /// Generic notice text, safe for the Lock Screen.
    public var genericNotice: String {
        switch self {
        case .morningBrief: return "Your morning brief is ready"
        case .replan: return "Replan available"
        case .closeDay: return "Close the day"
        case .weeklyReport: return "Weekly update ready to review"
        case .weeklyReview: return "Weekly review"
        case .meetingPrep: return "Meeting coming up"
        case .debrief: return "Add a quick debrief"
        case .departure: return "Time to leave soon"
        case .dueSoon: return "Something is due soon"
        case .schedulePreview: return "Check the schedule change"
        case .deferral: return "Make it easier?"
        case .procrastination: return "Quick check"
        case .checkpoint: return "Focus interval ended"
        case .estimate: return "New time estimate"
        case .brainDump: return "Review your capture"
        case .relatedIdeas: return "Related ideas"
        case .focus: return "Focus"
        case .instagram: return "Quick intention check"
        case .driveBrief: return "Drive brief"
        case .gym: return "Today's session"
        case .training: return "Training coming up"
        case .interval: return "Next interval"
        case .reconcile: return "New workouts to review"
        case .expenseDraft: return "Expense draft"
        case .budgetAlert: return "Budget threshold reached"
        case .csvPreview: return "Import preview"
        case .signal: return "Review item"
        case .sync: return "Sources refreshed"
        case .timeZone: return "Time zone changed"
        case .career: return "Career evidence"
        }
    }
}

public enum AutomationResult: Sendable {
    /// Something to show. `alert` is false when quiet hours or alert settings hold it for in-app review.
    case offered(AutomationOffer, alert: Bool)
    /// Nothing to do for this occurrence (no eligible input).
    case nothing(String)
    /// Gated: paused, off, duplicate, cooldown, excluded, unavailable or denied.
    case suppressed(String)

    public var offer: AutomationOffer? { if case .offered(let o, _) = self { return o }; return nil }
    public var suppressionReason: String? { if case .suppressed(let r) = self { return r }; return nil }
}

// MARK: - Engine

public enum AutomationEngine {
    /// Rules that only offer something on screen; they are never sent as alerts.
    static let inAppOnly: Set<String> = ["A10", "A11", "A12", "A14", "A15", "A16", "A23"]

    public static func status(of id: String, in snapshot: Snapshot, unavailable: Set<Requirement> = [], osMajorVersion: Int = 26) -> AutomationStatus {
        guard let def = AutomationCatalog.definition(id) else { return .unavailable }
        let state = snapshot.rule(id)
        if !state.enabled { return .off }
        if state.paused { return .paused }
        if def.requirements.contains(.iOS27) && osMajorVersion < 27 { return .unavailable }
        if def.requirements.contains(where: { unavailable.contains($0) }) { return .unavailable }
        if state.lastError != nil { return .error }
        // Runs in the demo profile use sample data; they never count as verified on a device.
        let canVerify = snapshot.profileKind == .real
        if canVerify, state.lastDeviceInvocationAt != nil { return .verifiedOnDevice }
        if def.execution == .shortcut && !state.userReportedSetup { return .needsSetup }
        if canVerify, def.execution != .shortcut, state.lastSuccessfulRunAt != nil { return .verifiedOnDevice }
        return .readyToTest
    }

    /// Runs one rule. Recomputes eligibility from current records every time (safe on retry).
    public static func run(_ event: AutomationEvent, snapshot: inout Snapshot, env: ActionEnv, inputs: AutomationInputs = AutomationInputs()) -> AutomationResult {
        guard let def = AutomationCatalog.definition(event.ruleID) else { return .suppressed("Unknown rule") }
        let state = snapshot.rule(event.ruleID)
        let simulated = event.origin == .simulated
        func record(_ outcome: RunRecord.Outcome, _ reason: String, key: String? = nil) {
            snapshot.appendRun(RunRecord(id: env.ids.next(), ruleID: def.id, at: env.now, outcome: outcome, reason: reason, simulated: simulated, idempotencyKey: key))
            snapshot.updateRule(def.id) { r in
                r.lastOutcome = reason
                if simulated { r.lastSimulatedTestAt = env.now }
                else if outcome == .offered || outcome == .applied {
                    r.lastSuccessfulRunAt = env.now; r.lastError = nil
                    if event.origin == .shortcut { r.lastDeviceInvocationAt = env.now }
                } else if outcome == .failed { r.lastError = reason }
            }
        }
        // Gates (manual taps bypass enable/pause/cooldown; simulations bypass enable but are recorded as simulated).
        if event.origin != .manual && event.origin != .simulated {
            if !state.enabled { record(.suppressed, "Off"); return .suppressed("Off") }
            if state.paused { record(.suppressed, "Paused"); return .suppressed("Paused") }
        }
        if def.requirements.contains(.iOS27) && inputs.osMajorVersion < 27 && event.origin != .manual {
            record(.skipped, "Unavailable on this iOS version"); return .suppressed("Unavailable on this iOS version")
        }
        if let missing = def.requirements.first(where: { inputs.unavailable.contains($0) && $0 != .notifications }) {
            record(.skipped, "Unavailable: \(missing.rawValue)"); return .suppressed("Unavailable: \(missing.rawValue)")
        }
        if let ex = event.fields["exclusion"], state.exclusions.contains(ex) { record(.skipped, "Excluded"); return .suppressed("Excluded") }
        if state.cooldownMinutes > 0, event.origin != .manual, let last = snapshot.runHistory.last(where: { $0.ruleID == def.id && !$0.simulated && ($0.outcome == .offered || $0.outcome == .applied) }),
           env.now.timeIntervalSince(last.at) < Double(state.cooldownMinutes) * 60 {
            record(.suppressed, "Cooldown"); return .suppressed("Cooldown")
        }
        let key = event.idempotencyKey
        if !simulated && event.origin != .manual {
            if snapshot.idempotency[key] != nil { record(.suppressed, "Duplicate", key: key); return .suppressed("Duplicate") }
        }
        // Evaluate.
        let result = evaluate(def.id, event: event, snapshot: &snapshot, env: env, inputs: inputs)
        switch result {
        case .offered(let offer, _):
            if !simulated && event.origin != .manual { snapshot.idempotency[key] = env.now }
            let quiet = state.respectQuietHours && snapshot.preferences.isQuiet(env.ctx.localTime(of: env.now))
            let alert = state.alertsEnabled && !quiet && !inAppOnly.contains(def.id) && !inputs.unavailable.contains(.notifications)
            record(.offered, quiet ? "Offered (held for quiet hours)" : "Offered", key: key)
            return .offered(offer, alert: alert)
        case .nothing(let reason):
            record(.skipped, reason, key: key)
            return result
        case .suppressed(let reason):
            record(.suppressed, reason, key: key)
            return result
        }
    }

    // swiftlint:disable:next cyclomatic_complexity function_body_length
    static func evaluate(_ id: String, event: AutomationEvent, snapshot: inout Snapshot, env: ActionEnv, inputs: AutomationInputs) -> AutomationResult {
        let ctx = env.ctx
        let now = env.now
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let f = event.fields
        func uuid(_ name: String) -> UUID? { f[name].flatMap(UUID.init(uuidString:)) }
        switch id {
        case "A01":
            return .offered(.morningBrief(Rhythm.morningBrief(snapshot, ctx: ctx, now: now)), alert: true)
        case "A02":
            let p = Replanner(planner: planner).preview()
            return p.isEmpty ? .nothing("Day still fits") : .offered(.replan(p), alert: true)
        case "A03":
            return .offered(.closeDay(Rhythm.closeSummary(snapshot, ctx: ctx, date: planner.today)), alert: true)
        case "A04":
            let report = WeeklyReportGenerator.generate(snapshot, now: now, refresh: f["refresh"] == "1")
            let timing = WeeklyReportGenerator.reviewTime(snapshot, now: now)
            return .offered(.weeklyReport(report, offerAfter: timing.offerAfter), alert: true)
        case "A05":
            return .offered(.weeklyReview(ReviewAggregator.weeklyReview(snapshot, ctx: ctx, now: now)), alert: true)
        case "A06":
            let lead = snapshot.rule("A06").leadMinutes ?? snapshot.preferences.meetingLeadMinutes
            let meetingID = uuid("meetingID") ?? MeetingAssistant.eligibleForPrep(snapshot, now: now, leadMinutes: lead).first?.id
            guard let mid = meetingID, let prep = MeetingAssistant.prep(snapshot, meetingID: mid) else { return .nothing("No meeting within the lead time") }
            // Deduplicate against a native reminder that already covers this meeting.
            if snapshot.reminders.contains(where: { $0.alertOwnedByAppleReminders && abs($0.fireAt.timeIntervalSince(prep.startsAt)) < Double(lead + 5) * 60 && TextNormalizer.normalize($0.title).contains(TextNormalizer.normalize(prep.title)) }) {
                return .suppressed("Covered by an existing reminder")
            }
            return .offered(.meetingPrep(prep), alert: true)
        case "A07":
            let match = MeetingAssistant.matchDebrief(snapshot, at: now, location: f["location"])
            switch match {
            case .none: return .nothing("No meeting matched")
            case .matched(let mid):
                // Meeting end and leaving its place are the same occurrence: one prompt.
                guard snapshot.claim("debrief:\(mid.uuidString)", at: now) || event.origin == .simulated else { return .suppressed("Duplicate") }
                if snapshot.meeting(mid)?.debriefs.isEmpty == false { return .suppressed("Already debriefed") }
                return .offered(.debrief(match), alert: true)
            case .ambiguous: return .offered(.debrief(match), alert: true)
            }
        case "A08":
            guard let d = Rhythm.nextDeparture(snapshot, ctx: ctx, now: now, liveTravelMinutes: inputs.liveTravelMinutes) else { return .nothing("No upcoming departure") }
            if !d.impossible, snapshot.idempotency[d.alertKey] != nil { return .suppressed("Alert already scheduled for this leave time") }
            snapshot.idempotency[d.alertKey] = now
            return .offered(.departure(d), alert: true)
        case "A09":
            let items = Rhythm.dueSoon(snapshot, ctx: ctx, now: now).filter { !$0.ownedByAppleReminders }
            return items.isEmpty ? .nothing("Nothing due") : .offered(.dueSoon(items), alert: true)
        case "A10":
            guard let title = f["title"], let s = f["start"].flatMap(Double.init), let e = f["end"].flatMap(Double.init) else { return .nothing("No proposal") }
            var p = ProposedCommitment(title: title, start: Date(timeIntervalSince1970: s), end: Date(timeIntervalSince1970: e))
            p.replacingBlockID = uuid("blockID")
            return .offered(.schedulePreview(SchedulePreviewer(planner: planner).preview(p)), alert: false)
        case "A11":
            guard let tid = uuid("taskID"), let t = snapshot.task(tid) else { return .nothing("No task") }
            guard t.deliberateDeferralCount >= 2 else { return .nothing("Ordinary schedule change") }
            let gap = planner.gaps(on: planner.today, from: now, minMinutes: 15).first
            return .offered(.deferral(DeferralOffer.allCases, firstStep: FirstStepTemplates.suggestion(for: t), nextGap: gap), alert: false)
        case "A12":
            guard let p = ProcrastinationCheck.evaluate(snapshot, now: now) else { return .nothing("No check needed") }
            snapshot.markPromptShown(p.promptKey, at: now)
            return .offered(.procrastination(p), alert: false)
        case "A13":
            guard let tid = uuid("timerID") else { return .nothing("No timer") }
            let options = snapshot.checkpoint(tid, env: env)
            return options.isEmpty ? .nothing("Already offered") : .offered(.checkpoint(options), alert: true)
        case "A14":
            guard let tid = uuid("taskID"), let t = snapshot.task(tid) else { return .nothing("No task") }
            let est = DurationEstimator.estimate(samples: DurationEstimator.samples(from: snapshot), group: DurationGroup(activity: t.activityType, subtype: t.subtype),
                                                 minimum: snapshot.preferences.estimateMinimumSamples, window: snapshot.preferences.estimateWindow, userEstimate: t.estimateMinutes)
            return est.median == nil ? .nothing(est.label) : .offered(.estimate(est), alert: false)
        case "A15":
            let text = f["text"] ?? ""
            var captureID = uuid("captureID")
            if captureID == nil {
                let source = CaptureSource(rawValue: f["source"] ?? "shortcut") ?? .shortcut
                guard case .saved(let c) = snapshot.commitCapture(text: text, source: source, env: env, id: uuid("intakeID")) else { return .nothing("Empty capture") }
                captureID = c.id
            }
            guard let preview = BrainDumpPlanner(snapshot: snapshot, env: env).preview(captureID: captureID!) else { return .nothing("Saved; nothing to propose") }
            return .offered(.brainDump(preview), alert: false)
        case "A16":
            if let mid = uuid("meetingID"), let m = snapshot.meeting(mid) {
                let ideas = RelatedIdeas.forMeeting(m, in: snapshot)
                return ideas.isEmpty ? .nothing("No linked ideas") : .offered(.relatedIdeas(ideas), alert: false)
            }
            if let cid = uuid("captureID"), let c = snapshot.capture(cid) {
                let ideas = RelatedIdeas.forCapture(c, in: snapshot)
                return ideas.isEmpty ? .nothing("No linked ideas") : .offered(.relatedIdeas(ideas), alert: false)
            }
            return .nothing("No input")
        case "A17":
            let phase: FocusOffer.Phase = f["phase"] == "ended" ? .ended : .started
            return .offered(.focus(WorkFocus.offer(snapshot, phase: phase, ctx: ctx, now: now)), alert: true)
        case "A18":
            guard let prompt = InstagramGate.evaluate(snapshot, now: now) else { return .nothing("Not in a work block or already asked") }
            snapshot.markPromptShown("F08:\(prompt.blockID.uuidString)", at: now)
            return .offered(.instagram(prompt), alert: true)
        case "A19":
            return .offered(.driveBrief(DriveBrief.make(snapshot, ctx: ctx, now: now, audioEnabled: f["audio"] != "0")), alert: false)
        case "A20", "A21":
            let trigger: GymTrigger = id == "A20" ? .arrival : .nfc
            guard let offer = snapshot.gymOffer(trigger: trigger, templateID: uuid("templateID"), env: env) else { return .suppressed("Duplicate") }
            return .offered(.gym(offer), alert: true)
        case "A22":
            let sid = uuid("sessionID") ?? planner.sessions(on: planner.today).first { ($0.status == .planned || $0.status == .moved) && $0.start > now }?.id
            guard let sid, let h = TrainingAdvisor.headsUp(snapshot, sessionID: sid, ctx: ctx, now: now) else { return .nothing("No upcoming session") }
            return .offered(.training(h), alert: true)
        case "A23":
            guard let lid = uuid("logID"), let log = snapshot.log(lid) else { return .nothing("No live log") }
            let elapsed = Int(f["elapsed"] ?? "") ?? Int(now.timeIntervalSince(log.startedAt) - log.pauses.reduce(0) { $0 + $1.duration })
            return .offered(.interval(IntervalProgram.step(rounds: log.rounds, elapsed: elapsed)), alert: true)
        case "A24":
            guard !inputs.importedWorkouts.isEmpty || !inputs.importedMeasurements.isEmpty else { return .nothing("No new data") }
            let o = snapshot.importWorkouts(inputs.importedWorkouts, env: env)
            _ = snapshot.importMeasurements(inputs.importedMeasurements, env: env)
            return .offered(.reconcile(o), alert: o.needsReview > 0)
        case "A25":
            let signal = WalletSignal(merchant: f["merchant"], amountText: f["amount"], currency: f["currency"], cardName: f["card"], at: now)
            return .offered(.expenseDraft(WalletDrafts.draft(from: signal, snapshot: snapshot)), alert: true)
        case "A26":
            if let csv = f["csv"] {
                let mapping = Ledger.CSVMapping(dateColumn: Int(f["dateCol"] ?? "0") ?? 0, amountColumn: Int(f["amountCol"] ?? "1") ?? 1,
                                                descriptionColumn: Int(f["descCol"] ?? "2"), defaultCurrency: snapshot.preferences.currency)
                return .offered(.csvPreview(Ledger.previewCSV(csv, mapping: mapping, snapshot: snapshot)), alert: false)
            }
            for status in Ledger.budgetStatus(snapshot, now: now) where status.crossed {
                if snapshot.claim(status.alertKey, at: now) { return .offered(.budgetAlert(status), alert: true) }
            }
            return .nothing("No threshold crossed")
        case "A27", "A28":
            let kind: SignalKind = id == "A27" ? .screenshot : .notification
            let s = IncomingSignal(kind: kind, appName: f["app"], title: f["title"], body: f["body"], imageAttached: f["image"] == "1",
                                   receivedAt: now, osMajorVersion: inputs.osMajorVersion)
            let decision = SignalImporter.evaluate(s, filter: inputs.signalFilter, snapshot: snapshot, ctx: ctx)
            if case .rejected(let why) = decision { return .suppressed(why) }
            return .offered(.signal(decision), alert: false)
        case "A29":
            var results: [(ConnectionKind, Result<ProviderBatch, ProviderFailure>)] = inputs.providerBatches.map { ($0.kind, .success($0)) }
            results += inputs.providerFailures.map { ($0.key, .failure($0.value)) }
            guard !results.isEmpty else { return .nothing("No enabled sources") }
            return .offered(.sync(RefreshAll.apply(results, to: &snapshot, env: env)), alert: false)
        case "A30":
            let s = IncomingSignal(kind: .email, appName: f["account"], title: f["subject"], body: nil, receivedAt: now, sourceLink: f["link"])
            if f["restricted"] == "1" { return .suppressed("Mail access restricted; share the message to Amr Daily instead") }
            let decision = SignalImporter.evaluate(s, filter: nil, snapshot: snapshot, ctx: ctx)
            if case .rejected(let why) = decision { return .suppressed(why) }
            return .offered(.signal(decision), alert: false)
        case "A31":
            let from = f["from"] ?? snapshot.preferences.homeTimeZoneID, to = f["to"] ?? ctx.timeZoneID
            guard from != to else { return .nothing("Same time zone") }
            return .offered(.timeZone(Rhythm.timeZoneChanged(snapshot, from: from, to: to, now: now)), alert: true)
        case "A32":
            return .offered(.career(CareerEngine.summary(snapshot, week: ctx.weekInterval(containing: now))), alert: false)
        default:
            return .suppressed("Unknown rule")
        }
    }
}

// MARK: - Local notification plan

public struct PlannedNotice: Hashable, Sendable, Identifiable {
    public var id: String
    public var ruleID: String
    public var fireAt: Date
    public var title: String
    public var body: String
    public var thread: String
    public var isHardDeadline: Bool
    public var deepLink: String
}

public enum NotificationPlanner {
    /// Builds the next local notifications from known dates for enabled rules only.
    /// Private display uses generic text. Overlapping notices within `collapseMinutes` merge
    /// (for example training and the Thursday review) but a hard deadline is never merged away.
    public static func plan(_ snapshot: Snapshot, ctx: TimeContext, now: Date, horizonDays: Int = 2, collapseMinutes: Int = 15) -> [PlannedNotice] {
        let p = snapshot.preferences
        let generic = p.privateDisplay
        var out: [PlannedNotice] = []
        let today = ctx.localDate(of: now)
        let horizonEnd = ctx.dayInterval(ctx.adding(days: horizonDays, to: today)).end
        func enabled(_ id: String) -> Bool { let r = snapshot.rule(id); return r.enabled && !r.paused && r.alertsEnabled }
        func add(_ rule: String, _ at: Date, _ title: String, _ privateTitle: String, body: String = "", link: String, deadline: Bool = false) {
            guard at > now, at < horizonEnd else { return }
            var fire = at
            let quiet = snapshot.rule(rule).respectQuietHours && p.isQuiet(ctx.localTime(of: at))
            if quiet && !deadline, let end = p.quietHoursEnd {
                var d = ctx.localDate(of: at)
                if ctx.localTime(of: at) >= end { d = ctx.adding(days: 1, to: d) }
                fire = ctx.instant(on: d, at: end)
            }
            out.append(PlannedNotice(id: "\(rule)-\(Int(at.timeIntervalSince1970))", ruleID: rule, fireAt: fire,
                                     title: generic ? privateTitle : title, body: generic ? "" : body, thread: rule, isHardDeadline: deadline, deepLink: link))
        }
        for offset in 0...horizonDays {
            let d = ctx.adding(days: offset, to: today)
            if enabled("A01") { add("A01", ctx.instant(on: d, at: snapshot.rule("A01").scheduleTime ?? p.morningBriefTime), "Morning brief", "Morning brief", link: "amrdaily://brief") }
            if enabled("A02") { add("A02", ctx.instant(on: d, at: snapshot.rule("A02").scheduleTime ?? p.middayReplanTime), "Midday replan", "Replan", link: "amrdaily://replan") }
            if enabled("A03") { add("A03", ctx.instant(on: d, at: snapshot.rule("A03").scheduleTime ?? p.closeDayTime), "Close the day", "Close the day", link: "amrdaily://close") }
            if enabled("A04"), p.reportContext.weekday(of: d) == p.reportWeekday {
                add("A04", p.reportContext.instant(on: d, at: p.reportTime), "Weekly specs update", "Weekly update", link: "amrdaily://report")
            }
            if enabled("A05"), ctx.weekday(of: d) == p.weeklyReviewWeekday { add("A05", ctx.instant(on: d, at: p.weeklyReviewTime), "Weekly review", "Weekly review", link: "amrdaily://review/week") }
        }
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        for offset in 0...horizonDays {
            let d = ctx.adding(days: offset, to: today)
            for c in planner.commitments(on: d) {
                if enabled("A08"), let leave = c.leaveAt { add("A08", leave, "Leave by \(ctx.hhmm(leave)) for \(c.title)", "Time to leave", link: "amrdaily://today") }
                if enabled("A06"), c.ref.kind == .timeBlock, let b = snapshot.block(c.ref.id), b.category == .meeting {
                    let lead = snapshot.rule("A06").leadMinutes ?? p.meetingLeadMinutes
                    add("A06", c.start.addingTimeInterval(Double(-lead) * 60), "Prep: \(c.title)", "Meeting soon", link: "amrdaily://meeting/\(b.meetingID?.uuidString ?? b.id.uuidString)")
                }
            }
            if enabled("A22") {
                for s in planner.sessions(on: d) where s.status == .planned || s.status == .moved {
                    add("A22", s.busySpan.start.addingTimeInterval(-30 * 60), "\(s.title) at \(ctx.hhmm(s.start))", "Training soon", link: "amrdaily://training/\(s.id.uuidString)")
                }
            }
        }
        if enabled("A09") {
            for r in snapshot.reminders where (r.status == .scheduled || r.status == .snoozed) && !r.alertOwnedByAppleReminders {
                add("A09", r.effectiveFireAt.addingTimeInterval(Double(-r.leadMinutes) * 60), r.title, "Reminder", link: "amrdaily://reminder/\(r.id.uuidString)", deadline: r.kind == .promise || r.kind == .bill)
            }
        }
        // User-created hard deadlines always get their own notice.
        for t in snapshot.tasks where t.status.isOpen {
            if let dl = t.hardDeadline { add("deadline", dl.addingTimeInterval(-60 * 60), "Due in 1 hour: \(t.title)", "Deadline in 1 hour", link: "amrdaily://task/\(t.id.uuidString)", deadline: true) }
        }
        return collapse(out.sorted { $0.fireAt < $1.fireAt }, minutes: collapseMinutes, generic: generic)
    }

    static func collapse(_ notices: [PlannedNotice], minutes: Int, generic: Bool) -> [PlannedNotice] {
        var result: [PlannedNotice] = []
        for n in notices {
            if !n.isHardDeadline, let last = result.last, !last.isHardDeadline, n.fireAt.timeIntervalSince(last.fireAt) < Double(minutes) * 60 {
                let merged = PlannedNotice(id: last.id + "+" + n.id, ruleID: last.ruleID, fireAt: last.fireAt,
                                           title: generic ? "2 updates" : "\(last.title) · \(n.title)", body: "", thread: "combined",
                                           isHardDeadline: false, deepLink: "amrdaily://today")
                result[result.count - 1] = merged
            } else {
                result.append(n)
            }
        }
        return result
    }
}
