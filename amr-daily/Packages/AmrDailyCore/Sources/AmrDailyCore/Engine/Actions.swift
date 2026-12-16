import Foundation

/// Everything a mutation needs besides the snapshot: time, zone and identity.
public struct ActionEnv: Sendable {
    public var now: Date
    public var ctx: TimeContext
    public var ids: IDGenerator
    public init(now: Date, ctx: TimeContext, ids: IDGenerator) { self.now = now; self.ctx = ctx; self.ids = ids }
}

public enum CheckpointOption: String, Codable, Hashable, Sendable, CaseIterable {
    case continueSession, finishStep, park
    public var title: String {
        switch self { case .continueSession: return "Continue"; case .finishStep: return "Finish step"; case .park: return "Park" }
    }
}

public enum DeferralOffer: String, Codable, Hashable, Sendable, CaseIterable {
    case shrink, reserveGap, markDependency, delegate, drop
    public var title: String {
        switch self {
        case .shrink: return "Make it smaller"
        case .reserveGap: return "Reserve a real gap"
        case .markDependency: return "Waiting on something"
        case .delegate: return "Delegate and track"
        case .drop: return "Drop it"
        }
    }
}

// MARK: - Tasks

public extension Snapshot {
    @discardableResult
    mutating func addTask(_ title: String, env: ActionEnv, area: Area = .work, activity: ActivityType = .general,
                          estimate: Int? = nil, nextStep: String? = nil, deadline: Date? = nil, captureID: UUID? = nil) -> TaskItem {
        var t = TaskItem(id: env.ids.next(), title: title, createdAt: env.now, area: area, activityType: activity)
        t.estimateMinutes = estimate
        t.originalEstimateMinutes = estimate
        t.nextStep = nextStep
        t.hardDeadline = deadline
        t.captureID = captureID
        t.isDemo = profileKind == .demo
        tasks.append(t)
        return t
    }

    mutating func logTask(_ id: UUID, _ kind: ChangeEvent.Kind, note: String? = nil, env: ActionEnv) {
        update(\.tasks, id: id) { $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: kind, note: note)) }
    }

    /// Completing is always explicit. Timers and steps never call this.
    mutating func completeTask(_ id: UUID, env: ActionEnv) {
        guard let task = task(id), task.status != .done else { return }
        update(\.tasks, id: id) {
            $0.status = .done
            $0.completedAt = env.now
            $0.pinned = false
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .completed))
        }
        for t in timers where t.taskID == id && t.isActive { finishTimer(t.id, stepDone: false, env: env) }
        // Recurring tasks spawn their next occurrence; history stays on the completed one.
        if let rec = task.recurrence, let base = task.dueDate ?? task.plannedStart.map(env.ctx.localDate(of:)),
           let next = rec.next(after: base, in: env.ctx) {
            var copy = TaskItem(id: env.ids.next(), title: task.title, createdAt: env.now, area: task.area, activityType: task.activityType)
            copy.recurrence = rec; copy.dueDate = next; copy.estimateMinutes = task.estimateMinutes
            copy.projectID = task.projectID; copy.accountID = task.accountID; copy.context = task.context
            copy.finishCriteria = task.finishCriteria; copy.isDemo = task.isDemo
            if let start = task.plannedStart {
                copy.plannedStart = env.ctx.instant(on: next, at: env.ctx.localTime(of: start))
            }
            tasks.append(copy)
        }
    }

    mutating func reopenTask(_ id: UUID, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.status = .ready; $0.completedAt = nil
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .reopened))
        }
    }

    mutating func blockTask(_ id: UUID, reason: String?, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.status = .blocked; $0.dependencyNote = reason ?? $0.dependencyNote
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .blocked, note: reason))
        }
    }

    mutating func unblockTask(_ id: UUID, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.status = .ready
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .unblocked))
        }
    }

    /// Moves a task to Waiting with a review date; it leaves the ready list.
    mutating func moveToWaiting(_ id: UUID, on: String?, review: LocalDate?, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.status = .waiting; $0.commitment = .waitingFor; $0.dependencyNote = on ?? $0.dependencyNote
            $0.waitingReviewDate = review; $0.followUpDate = review ?? $0.followUpDate
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .waiting, note: on))
        }
    }

    mutating func dropTask(_ id: UUID, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.status = .dropped; $0.pinned = false
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .dropped))
        }
    }

    mutating func pinTask(_ id: UUID, finishCriteria: String?, env: ActionEnv) {
        for i in tasks.indices where tasks[i].pinned && tasks[i].id != id {
            tasks[i].pinned = false
            tasks[i].activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .unpinned))
        }
        update(\.tasks, id: id) {
            $0.pinned = true
            if let fc = finishCriteria { $0.finishCriteria = fc }
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .pinned))
        }
    }

    mutating func changePriority(_ id: UUID, to priority: Int, env: ActionEnv) {
        update(\.tasks, id: id) {
            $0.priority = priority
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .priorityChanged, note: "\(priority)"))
        }
    }

    mutating func recordProgress(_ id: UUID, note: String?, env: ActionEnv) {
        update(\.tasks, id: id) {
            if $0.status == .ready { $0.status = .inProgress }
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .progress, note: note))
        }
    }

    /// Defers a task. Returns the A11 offers when this is the second deliberate deferral.
    @discardableResult
    mutating func deferTask(_ id: UUID, to newStart: Date?, reason: DeferralReason, selfReported: String? = nil, env: ActionEnv) -> [DeferralOffer] {
        guard let task = task(id) else { return [] }
        update(\.tasks, id: id) {
            $0.deferrals.append(Deferral(at: env.now, from: $0.plannedStart, to: newStart, reason: reason, selfReportedReason: selfReported))
            $0.plannedStart = newStart
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .deferred, note: reason.rawValue))
        }
        // The hard deadline is never touched by a deferral.
        _ = task.hardDeadline
        let count = self.task(id)?.deliberateDeferralCount ?? 0
        return reason == .deliberate && count >= 2 ? DeferralOffer.allCases : []
    }

    /// Splits a task: the new child keeps a link to its parent; the parent keeps its history.
    @discardableResult
    mutating func splitTask(_ id: UUID, into titles: [String], env: ActionEnv) -> [TaskItem] {
        guard let parent = task(id) else { return [] }
        var created: [TaskItem] = []
        for title in titles where !title.isEmpty {
            var child = TaskItem(id: env.ids.next(), title: title, createdAt: env.now, area: parent.area, activityType: parent.activityType)
            child.parentTaskID = parent.id; child.projectID = parent.projectID; child.accountID = parent.accountID
            child.isDemo = parent.isDemo
            tasks.append(child); created.append(child)
        }
        logTask(id, .split, note: "\(created.count)", env: env)
        return created
    }

    // MARK: Focus sessions

    /// "Start 5 min": launches a real persisted session immediately and reuses the next action.
    @discardableResult
    mutating func startFocus(taskID: UUID?, minutes: Int, step: String? = nil, env: ActionEnv) -> TimerRecord {
        for t in timers where t.kind == .focus && t.isActive {
            parkTimer(t.id, note: "Switched to another task", env: env)
        }
        let task = self.task(taskID)
        var timer = TimerRecord(id: env.ids.next(), kind: .focus, title: task?.title ?? "Focus", startedAt: env.now,
                                targetSeconds: minutes * 60, taskID: taskID)
        timer.stepText = step ?? task.flatMap(FirstStepTemplates.suggestion(for:))
        timer.isDemo = profileKind == .demo
        timers.append(timer)
        if let taskID {
            update(\.tasks, id: taskID) {
                if $0.status == .ready || $0.status == .blocked { $0.status = .inProgress }
                if $0.nextStep == nil, let s = timer.stepText { $0.nextStep = s }
                $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .started, note: "\(minutes) min"))
            }
        }
        resume = ResumePoint(taskID: taskID, lastAction: "Started \(minutes) min", nextStep: timer.stepText,
                             sourceLink: task?.sourceLink, route: taskID.map { "task/\($0.uuidString)" }, at: env.now)
        return timer
    }

    mutating func pauseTimer(_ id: UUID, env: ActionEnv) {
        update(\.timers, id: id) { t in
            guard t.state == .running else { return }
            t.state = .paused; t.pausedAt = env.now; t.lastTransitionAt = env.now
        }
    }

    mutating func resumeTimer(_ id: UUID, env: ActionEnv) {
        update(\.timers, id: id) { t in
            guard t.state == .paused || t.state == .parked else { return }
            if let p = t.pausedAt { t.pauses.append(TimeSpan(start: p, end: env.now)) }
            t.pausedAt = nil; t.state = .running; t.lastTransitionAt = env.now; t.endedAt = nil
        }
    }

    /// Adds time to a running session (Continue, or 15/25/45/custom).
    mutating func extendTimer(_ id: UUID, minutes: Int, env: ActionEnv) {
        update(\.timers, id: id) { t in
            let elapsed = Int(t.elapsedSeconds(at: env.now))
            t.targetSeconds = elapsed + minutes * 60
            t.lastTransitionAt = env.now
            if t.state == .paused, let p = t.pausedAt { t.pauses.append(TimeSpan(start: p, end: env.now)); t.pausedAt = nil }
            t.state = .running
        }
    }

    /// Ends the session. Finishing a step records progress but never completes the parent task.
    mutating func finishTimer(_ id: UUID, stepDone: Bool, nextStep: String? = nil, env: ActionEnv) {
        guard let timer = timer(id) else { return }
        update(\.timers, id: id) { t in
            if t.state == .paused, let p = t.pausedAt { t.pauses.append(TimeSpan(start: p, end: env.now)); t.pausedAt = nil }
            t.state = .finished; t.endedAt = env.now; t.lastTransitionAt = env.now
        }
        if let taskID = timer.taskID {
            update(\.tasks, id: taskID) {
                $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .progress,
                                               note: stepDone ? "Step finished" : "Session ended"))
                if stepDone { $0.nextStep = nextStep }
            }
            resume = ResumePoint(taskID: taskID, lastAction: stepDone ? "Finished a step" : "Ended a session",
                                 nextStep: nextStep ?? self.task(taskID)?.nextStep, sourceLink: self.task(taskID)?.sourceLink,
                                 route: "task/\(taskID.uuidString)", at: env.now)
        }
    }

    /// Park with a resume note: the session stops and the note becomes the next starting point.
    mutating func parkTimer(_ id: UUID, note: String?, env: ActionEnv) {
        guard let timer = timer(id) else { return }
        update(\.timers, id: id) { t in
            if t.state == .paused, let p = t.pausedAt { t.pauses.append(TimeSpan(start: p, end: env.now)) }
            t.pausedAt = nil; t.state = .parked; t.parkedNote = note; t.endedAt = env.now; t.lastTransitionAt = env.now
        }
        if let taskID = timer.taskID {
            update(\.tasks, id: taskID) {
                if let note { $0.resumeNote = note }
                $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .resumeNote, note: note))
            }
            resume = ResumePoint(taskID: taskID, lastAction: "Parked", nextStep: note ?? self.task(taskID)?.nextStep,
                                 sourceLink: self.task(taskID)?.sourceLink, route: "task/\(taskID.uuidString)", at: env.now)
        }
    }

    /// The checkpoint at the end of an interval (A13). Offers once per target; never completes work.
    mutating func checkpoint(_ id: UUID, env: ActionEnv) -> [CheckpointOption] {
        guard let t = timer(id), t.state == .running, let target = t.targetSeconds else { return [] }
        guard t.elapsedSeconds(at: env.now) >= Double(target), !t.checkpointsOffered.contains(target) else { return [] }
        update(\.timers, id: id) { $0.checkpointsOffered.append(target) }
        return CheckpointOption.allCases
    }

    /// Marks running timers that ran an hour past their target without input as unattended. They
    /// are excluded from duration history.
    mutating func markUnattendedTimers(env: ActionEnv, graceMinutes: Int = 60) {
        for i in timers.indices where timers[i].state == .running {
            if let target = timers[i].targetSeconds,
               timers[i].elapsedSeconds(at: env.now) > Double(target + graceMinutes * 60),
               env.now.timeIntervalSince(timers[i].lastTransitionAt) > Double(graceMinutes * 60) {
                timers[i].unattended = true
            }
        }
    }

    // MARK: Switch to this

    /// Saves what I was doing, then follows an idea now. Returns the time trade-off shown first.
    mutating func switchToIdea(_ ideaID: UUID, env: ActionEnv, returnRoute: String?) {
        let active = activeFocusTimer
        let taskID = active?.taskID ?? resume?.taskID
        if let active { parkTimer(active.id, note: task(taskID)?.nextStep, env: env) }
        switchContext = SwitchContext(fromTaskID: taskID, fromTimerID: active?.id, nextStep: task(taskID)?.nextStep,
                                      returnRoute: returnRoute, toIdeaID: ideaID, at: env.now)
        update(\.ideas, id: ideaID) {
            if $0.stage == .inbox { $0.stage = .explore }
            $0.history.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .started, note: "Switched to this"))
        }
    }

    /// One tap back to the saved task.
    @discardableResult
    mutating func returnFromSwitch(env: ActionEnv) -> SwitchContext? {
        guard let ctx = switchContext else { return nil }
        if let taskID = ctx.fromTaskID {
            startFocus(taskID: taskID, minutes: preferences.focusMinutes, step: ctx.nextStep, env: env)
        }
        switchContext = nil
        return ctx
    }
}

// MARK: - Capture

public enum CaptureCommitResult: Sendable, Equatable {
    case saved(Capture)
    case empty
}

public extension Snapshot {
    /// Saves the original first, with timestamp, source, optional project and the active context.
    /// No title, category, folder or date is required. Classification happens afterwards.
    @discardableResult
    mutating func commitCapture(text: String, source: CaptureSource, env: ActionEnv, projectID: UUID? = nil,
                                context: CaptureContext? = nil, attachments: [AttachmentRef] = [], id: UUID? = nil) -> CaptureCommitResult {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty || !attachments.isEmpty else { return .empty }
        let captureID = id ?? env.ids.next()
        if let existing = captures.first(where: { $0.id == captureID }) { return .saved(existing) }
        var ctxRecord = context ?? CaptureContext()
        if ctxRecord.activeTaskID == nil, let active = activeFocusTimer {
            ctxRecord.activeTaskID = active.taskID
            ctxRecord.timerID = active.id
            if ctxRecord.label == nil, let title = task(active.taskID)?.title { ctxRecord.label = "During \(title)" }
        }
        if ctxRecord.workoutLogID == nil, let liveLog = workoutLogs.first(where: { $0.endedAt == nil && $0.source == .manual }) {
            ctxRecord.workoutLogID = liveLog.id
            if ctxRecord.label == nil { ctxRecord.label = "During \(liveLog.title)" }
        }
        let area: Area = projectID.flatMap { project($0)?.area } ?? .personal
        var capture = Capture(id: captureID, createdAt: env.now, timeZoneID: env.ctx.timeZoneID, source: source, rawText: trimmed,
                              projectID: projectID, tags: [], context: ctxRecord, attachments: attachments, area: area,
                              isDemo: profileKind == .demo)
        capture.tags = projectID.flatMap { project($0).map { [$0.name] } } ?? []
        captures.append(capture)
        return .saved(capture)
    }

    /// Project whose name or alias appears in the text (confirmed tags only, never a guess beyond names).
    func matchProject(in text: String) -> Project? {
        let n = TextNormalizer.normalize(text)
        return projects.filter { !$0.archived }.first { p in p.matchTerms.contains { !$0.isEmpty && n.contains($0) } }
    }
}
