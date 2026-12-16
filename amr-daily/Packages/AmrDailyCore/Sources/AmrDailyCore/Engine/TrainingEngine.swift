import Foundation

// MARK: - Weekly plan materialisation

public extension Snapshot {
    /// Creates planned sessions from the weekly plan for a date range, once per entry and date.
    mutating func materializeWeeklyPlan(from start: LocalDate, days: Int, env: ActionEnv) {
        for offset in 0..<days {
            let date = env.ctx.adding(days: offset, to: start)
            let weekday = env.ctx.weekday(of: date)
            for entry in weeklyPlan where entry.weekday == weekday {
                let key = "plan:\(entry.id.uuidString):\(date.iso)"
                guard claim(key, at: env.now) else { continue }
                let begin = env.ctx.instant(on: date, at: entry.time)
                var s = PlannedSession(id: env.ids.next(), date: date, type: entry.type, title: entry.title,
                                       start: begin, end: begin.addingTimeInterval(Double(entry.durationMinutes) * 60),
                                       timeZoneID: env.ctx.timeZoneID, buffers: entry.buffers, isFixedClass: entry.isFixedClass)
                s.templateID = entry.templateID
                s.versionID = template(entry.templateID)?.fullVersion?.id
                s.baselineVersionID = s.versionID
                s.location = entry.location
                s.isDemo = profileKind == .demo
                sessions.append(s)
            }
        }
    }
}

// MARK: - F06 Adapt the workout to the gap

public struct WorkoutFitOption: Hashable, Sendable, Identifiable {
    public enum Kind: String, Hashable, Sendable { case version, otherSlot, rest, keepFixedClass }
    public var id: String { "\(kind.rawValue)-\(versionID?.uuidString ?? "")-\(span?.start.timeIntervalSince1970 ?? 0)" }
    public var kind: Kind
    public var title: String
    public var detail: String
    public var versionID: UUID?
    public var minutes: Int?
    public var span: TimeSpan?
    public var recommended: Bool
}

public struct WorkoutFitResult: Hashable, Sendable {
    public var sessionID: UUID
    public var availableMinutes: Int
    public var overheadMinutes: Int
    public var trainingMinutes: Int
    public var selectedVersionID: UUID?
    public var options: [WorkoutFitOption]
    public var plannedVersionID: UUID?
    public var explanation: String
}

public struct WorkoutFitter: Sendable {
    public let snapshot: Snapshot
    public let ctx: TimeContext
    public let now: Date
    public init(snapshot: Snapshot, ctx: TimeContext, now: Date) { self.snapshot = snapshot; self.ctx = ctx; self.now = now }

    /// Pure selection: the longest saved version that fits the minutes left after all buffers.
    public static func select(versions: [RoutineVersion], available: Int, overhead: Int) -> RoutineVersion? {
        let training = available - overhead
        return versions.filter { $0.durationMinutes <= training }.max { $0.durationMinutes < $1.durationMinutes }
    }

    /// Fits a session into the window available to it (for example after a moved work commitment).
    /// Fixed classes keep their published start and are never shortened.
    public func fit(sessionID: UUID, window: TimeSpan? = nil) -> WorkoutFitResult? {
        guard let s = snapshot.session(sessionID) else { return nil }
        let planner = DayPlanner(snapshot: snapshot, ctx: ctx, now: now)
        let overhead = s.buffers.totalMinutes
        let versions = snapshot.template(s.templateID)?.versions ?? []
        if s.isFixedClass {
            let busy = planner.busySpans(on: s.date, excluding: [s.id])
            let clash = busy.first { $0.overlaps(s.busySpan) }
            var options = [WorkoutFitOption(kind: .keepFixedClass, title: "Keep \(s.title) at \(ctx.hhmm(s.start))",
                                            detail: clash == nil ? "Published start preserved" : "Conflicts with another commitment; resolve the other item",
                                            versionID: nil, minutes: s.durationMinutes, span: s.span, recommended: clash == nil)]
            options.append(WorkoutFitOption(kind: .rest, title: "Rest today", detail: "Mark as skipped with a reason", versionID: nil, minutes: nil, span: nil, recommended: false))
            return WorkoutFitResult(sessionID: s.id, availableMinutes: s.busySpan.minutes, overheadMinutes: overhead,
                                    trainingMinutes: s.durationMinutes, selectedVersionID: nil, options: options,
                                    plannedVersionID: s.baselineVersionID, explanation: "Fixed classes keep their published start")
        }
        let available: Int
        if let window {
            available = window.minutes
        } else {
            // Free window around the planned session after other commitments.
            let busy = planner.busySpans(on: s.date, excluding: [s.id])
            let day = planner.dayWindow(s.date)
            let free = Intervals.subtract(busy, from: day)
            available = free.first { $0.overlaps(s.busySpan) || $0.contains(s.busySpan.start) }?.minutes ?? 0
        }
        let selected = Self.select(versions: versions, available: available, overhead: overhead)
        var options: [WorkoutFitOption] = []
        for v in versions.sorted(by: { $0.durationMinutes > $1.durationMinutes }) {
            let fits = v.durationMinutes + overhead <= available
            options.append(WorkoutFitOption(kind: .version, title: "\(v.label) · \(v.durationMinutes) min",
                                            detail: fits ? "Fits with \(overhead) min of travel, changing and shower" : "Needs \(v.durationMinutes + overhead) min",
                                            versionID: v.id, minutes: v.durationMinutes, span: nil, recommended: v.id == selected?.id))
        }
        if selected == nil, let slot = otherSlot(for: s, versions: versions, planner: planner) {
            options.append(slot)
        }
        options.append(WorkoutFitOption(kind: .rest, title: "Rest today", detail: "Keep the plan for comparison", versionID: nil, minutes: nil, span: nil, recommended: false))
        let explanation = "\(available) min free − \(overhead) min overhead = \(max(0, available - overhead)) min for training"
        return WorkoutFitResult(sessionID: s.id, availableMinutes: available, overheadMinutes: overhead,
                                trainingMinutes: max(0, available - overhead), selectedVersionID: selected?.id, options: options,
                                plannedVersionID: s.baselineVersionID, explanation: explanation)
    }

    func otherSlot(for s: PlannedSession, versions: [RoutineVersion], planner: DayPlanner) -> WorkoutFitOption? {
        let minimum = versions.map(\.durationMinutes).min() ?? s.durationMinutes
        let needed = minimum + s.buffers.totalMinutes
        let gaps = planner.gaps(on: s.date, from: max(now, planner.dayWindow(s.date).start), minMinutes: needed, excluding: [s.id])
        guard let gap = gaps.first else { return nil }
        let start = gap.start.addingTimeInterval(Double(s.buffers.beforeMinutes) * 60)
        let span = TimeSpan(start: start, minutes: minimum)
        return WorkoutFitOption(kind: .otherSlot, title: "Move to \(ctx.hhmm(span.start))–\(ctx.hhmm(span.end))",
                                detail: "Another opening today", versionID: versions.min { $0.durationMinutes < $1.durationMinutes }?.id,
                                minutes: minimum, span: span, recommended: true)
    }
}

public extension Snapshot {
    /// Applies a chosen version. The baseline is preserved for comparison; exercises are never substituted.
    mutating func chooseWorkoutVersion(sessionID: UUID, versionID: UUID, env: ActionEnv) {
        guard let s = session(sessionID), !s.isFixedClass,
              let v = template(s.templateID)?.versions.first(where: { $0.id == versionID }) else { return }
        update(\.sessions, id: sessionID) {
            $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: "Version \(v.label)"))
            $0.versionID = versionID
            $0.end = $0.start.addingTimeInterval(Double(v.durationMinutes) * 60)
        }
    }

    mutating func restSession(_ id: UUID, reason: String?, env: ActionEnv) {
        update(\.sessions, id: id) {
            $0.status = .skipped
            $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: reason ?? "Rest"))
        }
    }
}

// MARK: - Logging (A23) and previous performance (A20)

public extension Snapshot {
    /// Starts a live log from a session or template. Only my action starts it.
    @discardableResult
    mutating func startWorkout(sessionID: UUID?, templateID: UUID? = nil, type: TrainingType? = nil, title: String? = nil, env: ActionEnv) -> WorkoutLog {
        if let sid = sessionID, let existing = workoutLogs.first(where: { $0.sessionID == sid && $0.endedAt == nil }) { return existing }
        let s = session(sessionID)
        let tmpl = template(templateID ?? s?.templateID)
        let t = type ?? s?.type ?? tmpl?.type ?? .gym
        var log = WorkoutLog(id: env.ids.next(), type: t, title: title ?? s?.title ?? tmpl?.name ?? t.title, startedAt: env.now)
        log.sessionID = sessionID
        log.templateID = tmpl?.id
        log.isDemo = profileKind == .demo
        let version = tmpl?.versions.first { $0.id == s?.versionID } ?? tmpl?.fullVersion
        if let tmpl {
            if t.usesSets {
                let chosen = tmpl.exercises.filter { version == nil || version!.exerciseIDs.isEmpty || version!.exerciseIDs.contains($0.id) }
                for ex in chosen {
                    let last = lastSets(for: ex.name)
                    var index = 0
                    for w in 0..<ex.warmupSets {
                        log.sets.append(SetLog(id: env.ids.next(), exerciseName: ex.name, index: index, kg: nil, reps: nil, isWarmup: true))
                        index += 1; _ = w
                    }
                    for w in 0..<ex.workingSets {
                        let prev = last.indices.contains(w) ? last[w] : nil
                        log.sets.append(SetLog(id: env.ids.next(), exerciseName: ex.name, index: index, kg: prev?.kg ?? ex.targetKg,
                                               reps: prev?.reps ?? ex.targetReps, isWarmup: false))
                        index += 1
                    }
                }
            } else if t.usesRounds {
                let chosen = tmpl.rounds.filter { version == nil || version!.roundIDs.isEmpty || version!.roundIDs.contains($0.id) }
                var index = 0
                for r in chosen {
                    for _ in 0..<r.rounds {
                        log.rounds.append(RoundLog(id: env.ids.next(), kind: r.kind, index: index, roundSeconds: r.roundSeconds, restSeconds: r.restSeconds))
                        index += 1
                    }
                }
            }
        }
        workoutLogs.append(log)
        if let sid = sessionID { update(\.sessions, id: sid) { $0.status = .started; $0.logID = log.id } }
        return log
    }

    /// Records a set only from my input.
    mutating func completeSet(logID: UUID, setID: UUID, kg: Double?, reps: Int?, effort: Int? = nil, env: ActionEnv) {
        update(\.workoutLogs, id: logID) { log in
            guard let i = log.sets.firstIndex(where: { $0.id == setID }) else { return }
            log.sets[i].kg = kg; log.sets[i].reps = reps; log.sets[i].effort = effort
            log.sets[i].done = true; log.sets[i].at = env.now
        }
    }

    mutating func completeRound(logID: UUID, roundID: UUID, notes: String? = nil) {
        update(\.workoutLogs, id: logID) { log in
            guard let i = log.rounds.firstIndex(where: { $0.id == roundID }) else { return }
            log.rounds[i].done = true
            if let notes { log.rounds[i].notes = notes }
        }
    }

    mutating func addWorkoutNote(logID: UUID, _ text: String) { update(\.workoutLogs, id: logID) { $0.notes.append(text) } }

    mutating func pauseWorkout(logID: UUID, env: ActionEnv) {
        update(\.workoutLogs, id: logID) { $0.pauses.append(TimeSpan(start: env.now, end: env.now)) }
    }

    mutating func resumeWorkout(logID: UUID, env: ActionEnv) {
        update(\.workoutLogs, id: logID) { log in
            if let last = log.pauses.indices.last, log.pauses[last].start == log.pauses[last].end {
                log.pauses[last] = TimeSpan(start: log.pauses[last].start, end: env.now)
            }
        }
    }

    /// Finishing records partial or completed from logged work only.
    mutating func finishWorkout(logID: UUID, effort: Int?, env: ActionEnv) {
        resumeWorkout(logID: logID, env: env)
        update(\.workoutLogs, id: logID) { $0.endedAt = env.now; $0.effort = effort }
        guard let log = log(logID), let sid = log.sessionID else { return }
        let plannedUnits = log.type.usesSets ? log.sets.filter { !$0.isWarmup }.count : log.rounds.count
        let doneUnits = log.type.usesSets ? log.sets.filter { !$0.isWarmup && $0.done }.count : log.rounds.filter(\.done).count
        update(\.sessions, id: sid) { $0.status = plannedUnits == 0 || doneUnits >= plannedUnits ? .completed : .partial }
    }

    /// The most recent completed working sets for an exercise.
    func lastSets(for exercise: String) -> [SetLog] {
        let logs = workoutLogs.filter { $0.endedAt != nil }.sorted { $0.startedAt > $1.startedAt }
        for log in logs {
            let sets = log.sets.filter { $0.exerciseName == exercise && !$0.isWarmup && $0.done }
            if !sets.isEmpty { return sets }
        }
        return []
    }

    /// Previous performance summary for a template or type (gym arrival, NFC, session detail).
    func previousPerformance(templateID: UUID?, type: TrainingType) -> String? {
        let logs = workoutLogs.filter { $0.endedAt != nil && ($0.templateID == templateID || (templateID == nil && $0.type == type)) && $0.linkedLogID == nil }
        guard let last = logs.max(by: { $0.startedAt < $1.startedAt }) else { return nil }
        if type.usesSets, let top = last.sets.filter({ $0.done && !$0.isWarmup }).max(by: { ($0.kg ?? 0) < ($1.kg ?? 0) }) {
            let kg = top.kg.map { String(format: $0.truncatingRemainder(dividingBy: 1) == 0 ? "%.0f" : "%.1f", $0) } ?? "—"
            return "Last time: \(top.exerciseName) \(kg) kg × \(top.reps ?? 0)"
        }
        if type.usesRounds { return "Last time: \(last.rounds.filter(\.done).count) rounds" }
        return last.activeMinutes.map { "Last time: \($0) min" }
    }
}

// MARK: - A23 Interval timer progression

public struct IntervalStep: Hashable, Sendable {
    public enum Phase: String, Hashable, Sendable { case work, rest, done }
    public var phase: Phase
    public var index: Int
    public var remainingSeconds: Int
    public var label: String
}

public enum IntervalProgram {
    /// Where a round/rest program stands at `elapsed` active seconds (pauses already excluded).
    /// Advancing the display never records a completed round; only my input does.
    public static func step(rounds: [RoundLog], elapsed: Int) -> IntervalStep {
        var t = elapsed
        for (i, r) in rounds.enumerated() {
            if t < r.roundSeconds { return IntervalStep(phase: .work, index: i, remainingSeconds: r.roundSeconds - t, label: "\(r.kind.title) · Round \(i + 1)") }
            t -= r.roundSeconds
            let isLast = i == rounds.count - 1
            if !isLast {
                if t < r.restSeconds { return IntervalStep(phase: .rest, index: i, remainingSeconds: r.restSeconds - t, label: "Rest") }
                t -= r.restSeconds
            }
        }
        return IntervalStep(phase: .done, index: rounds.count, remainingSeconds: 0, label: "All rounds shown")
    }

    /// Rest timer for a gym set: remaining seconds after the set was marked done.
    public static func restRemaining(setDoneAt: Date, restSeconds: Int, now: Date, pausedSeconds: TimeInterval = 0) -> Int {
        max(0, restSeconds - Int(now.timeIntervalSince(setDoneAt) - pausedSeconds))
    }
}

// MARK: - A24 Reconcile imported workouts and measurements

public struct WorkoutMatch: Hashable, Sendable {
    public enum Confidence: String, Hashable, Sendable { case confident, uncertain, none }
    public var importedID: UUID
    public var manualID: UUID?
    public var confidence: Confidence
    public var overlapMinutes: Int
}

public enum WorkoutMatcher {
    /// Matches an imported workout to manual logs by overlap and type. Confident matches link
    /// without double counting; uncertain ones stay reviewable.
    public static func match(_ imported: WorkoutLog, in logs: [WorkoutLog]) -> WorkoutMatch {
        guard let ispan = imported.span else { return WorkoutMatch(importedID: imported.id, manualID: nil, confidence: .none, overlapMinutes: 0) }
        let candidates: [(WorkoutLog, Int)] = logs.compactMap { m in
            guard m.source == .manual, m.id != imported.id else { return nil }
            let mspan = m.span ?? TimeSpan(start: m.startedAt, minutes: 60)
            let overlap = ispan.overlapMinutes(mspan)
            let startDelta = abs(ispan.start.timeIntervalSince(mspan.start)) / 60
            guard overlap > 0 || startDelta <= 30 else { return nil }
            return (m, overlap)
        }
        guard let best = candidates.max(by: { $0.1 < $1.1 }) else {
            return WorkoutMatch(importedID: imported.id, manualID: nil, confidence: .none, overlapMinutes: 0)
        }
        let mspan = best.0.span ?? TimeSpan(start: best.0.startedAt, minutes: 60)
        let ratio = Double(best.1) / Double(max(1, min(ispan.minutes, mspan.minutes)))
        let sameType = best.0.type == imported.type
        let confident = sameType && ratio >= 0.6 && candidates.count == 1
        return WorkoutMatch(importedID: imported.id, manualID: best.0.id, confidence: confident ? .confident : .uncertain, overlapMinutes: best.1)
    }
}

public struct ImportOutcome: Hashable, Sendable {
    public var added: Int
    public var linked: Int
    public var needsReview: Int
    public var skippedDuplicates: Int
}

public extension Snapshot {
    /// Imports workouts (HealthKit or WHOOP) idempotently by external occurrence key.
    @discardableResult
    mutating func importWorkouts(_ incoming: [WorkoutLog], env: ActionEnv) -> ImportOutcome {
        var outcome = ImportOutcome(added: 0, linked: 0, needsReview: 0, skippedDuplicates: 0)
        for var w in incoming {
            let key = w.external.map { "workout:\($0.occurrenceKey)" } ?? "workout:\(w.source.rawValue):\(w.startedAt.timeIntervalSince1970)"
            if workoutLogs.contains(where: { ($0.external.map { "workout:\($0.occurrenceKey)" }) == key }) || !claim(key, at: env.now) {
                outcome.skippedDuplicates += 1; continue
            }
            w.isDemo = profileKind == .demo
            let m = WorkoutMatcher.match(w, in: workoutLogs)
            switch m.confidence {
            case .confident:
                w.linkedLogID = m.manualID; w.matchState = .linked
                outcome.linked += 1
                update(\.workoutLogs, id: m.manualID!) { $0.matchState = .linked; $0.linkedLogID = w.id }
            case .uncertain:
                w.linkedLogID = nil; w.matchState = .needsReview
                outcome.needsReview += 1
            case .none:
                w.matchState = .unmatched
                outcome.added += 1
            }
            workoutLogs.append(w)
        }
        return outcome
    }

    /// Confirms or dismisses an uncertain match. Manual detail (sets, rounds, notes) is preserved.
    mutating func resolveWorkoutMatch(importedID: UUID, manualID: UUID?, accept: Bool) {
        if accept, let manualID {
            update(\.workoutLogs, id: importedID) { $0.linkedLogID = manualID; $0.matchState = .linked }
            update(\.workoutLogs, id: manualID) { $0.linkedLogID = importedID; $0.matchState = .linked }
        } else {
            update(\.workoutLogs, id: importedID) { $0.matchState = .dismissed; $0.linkedLogID = nil }
        }
    }

    /// Sessions for display: an imported log linked to a manual one is shown once (the manual one, with source data).
    var displayedWorkouts: [WorkoutLog] {
        workoutLogs.filter { !($0.source != .manual && $0.matchState == .linked) }
    }

    @discardableResult
    mutating func importMeasurements(_ incoming: [Measurement], env: ActionEnv) -> Int {
        var added = 0
        for var m in incoming {
            let key = m.external.map { "measure:\($0.occurrenceKey)" } ?? "measure:\(m.kind.rawValue):\(m.source.rawValue):\(m.at.timeIntervalSince1970)"
            guard claim(key, at: env.now) else { continue }
            m.isDemo = profileKind == .demo
            measurements.append(m); added += 1
        }
        return added
    }
}

// MARK: - A22 Training approaches

public struct TrainingHeadsUp: Hashable, Sendable {
    public var sessionID: UUID
    public var title: String
    public var leaveAt: Date?
    public var gear: String?
    public var lines: [String]
    public var fit: WorkoutFitResult?
}

public enum TrainingAdvisor {
    public static func headsUp(_ snapshot: Snapshot, sessionID: UUID, ctx: TimeContext, now: Date) -> TrainingHeadsUp? {
        guard let s = snapshot.session(sessionID), s.status == .planned || s.status == .moved else { return nil }
        var lines: [String] = []
        if s.buffers.travelBeforeMinutes > 0 { lines.append("Travel \(s.buffers.travelBeforeMinutes) min") }
        if s.buffers.changeMinutes > 0 { lines.append("Change \(s.buffers.changeMinutes) min") }
        if s.buffers.showerMinutes > 0 { lines.append("Shower \(s.buffers.showerMinutes) min") }
        if s.buffers.travelAfterMinutes > 0 { lines.append("Travel after \(s.buffers.travelAfterMinutes) min") }
        if let leave = s.leaveAt { lines.insert("Leave by \(ctx.hhmm(leave))", at: 0) }
        let fit = WorkoutFitter(snapshot: snapshot, ctx: ctx, now: now).fit(sessionID: sessionID)
        return TrainingHeadsUp(sessionID: s.id, title: s.title, leaveAt: s.leaveAt, gear: s.packReminder, lines: lines, fit: fit)
    }

    /// Weekly adherence: completed or partial sessions over planned, ignoring rest days chosen deliberately.
    public static func adherence(_ snapshot: Snapshot, week: TimeSpan) -> (done: Int, planned: Int) {
        let inWeek = snapshot.sessions.filter { week.contains($0.start) }
        let done = inWeek.filter { $0.status == .completed || $0.status == .partial }.count
        return (done, inWeek.count)
    }
}
