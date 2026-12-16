import Foundation

// MARK: - F03 Before you say yes

public struct ProposedCommitment: Hashable, Sendable {
    public var title: String
    public var start: Date
    public var end: Date
    public var buffers: BufferSpec
    public var area: Area
    /// When previewing a delay of an existing block, the block being moved.
    public var replacingBlockID: UUID?
    public init(title: String, start: Date, end: Date, buffers: BufferSpec = .none, area: Area = .work, replacingBlockID: UUID? = nil) {
        self.title = title; self.start = start; self.end = end; self.buffers = buffers; self.area = area
        self.replacingBlockID = replacingBlockID
    }
    public var span: TimeSpan { TimeSpan(start: start, end: end) }
    public var busySpan: TimeSpan {
        TimeSpan(start: start.addingTimeInterval(Double(-buffers.beforeMinutes) * 60), end: end.addingTimeInterval(Double(buffers.afterMinutes) * 60))
    }
}

public struct ImpactItem: Hashable, Sendable, Identifiable {
    public enum Kind: String, Hashable, Sendable { case overlap, departure, flexibleDisplaced, pastStopTime, importedConflict }
    public var id: String { "\(kind.rawValue)-\(ref?.id.uuidString ?? title)" }
    public var kind: Kind
    public var ref: RecordRef?
    public var title: String
    public var minutes: Int
    public var description: String
}

public struct LaneItem: Hashable, Sendable {
    public enum Kind: String, Hashable, Sendable { case event, proposed, buffer, conflict, training }
    public var title: String
    public var span: TimeSpan
    public var kind: Kind
}

public struct Alternative: Hashable, Sendable, Identifiable {
    public var id: String { title }
    public var title: String
    public var detail: String
    public var span: TimeSpan
}

public struct SchedulePreviewResult: Hashable, Sendable {
    public var proposed: ProposedCommitment
    public var impacts: [ImpactItem]
    public var headline: String?
    public var constraintSentence: String?
    public var totalOverlapMinutes: Int
    public var alternatives: [Alternative]
    public var existingLane: [LaneItem]
    public var proposedLane: [LaneItem]
    public var importedConflicts: [ImpactItem]
    public var isClear: Bool { impacts.isEmpty }
}

public struct SchedulePreviewer: Sendable {
    public let planner: DayPlanner
    public init(planner: DayPlanner) { self.planner = planner }

    private var ctx: TimeContext { planner.ctx }

    /// Compares the day with and without the proposal. Reads only; cancelling changes nothing.
    public func preview(_ proposal: ProposedCommitment) -> SchedulePreviewResult {
        let date = ctx.localDate(of: proposal.start)
        let snapshot = planner.snapshot
        var impacts: [ImpactItem] = []
        var existingLane: [LaneItem] = []
        var proposedLane: [LaneItem] = [LaneItem(title: proposal.title, span: proposal.span, kind: .proposed)]
        var constraintSentence: String?
        var headline: String?
        var overlapUnion: [TimeSpan] = []

        for b in planner.blocks(on: date) where b.countsAsBusy && b.kind != .logged && b.kind != .deadline && b.id != proposal.replacingBlockID {
            existingLane.append(LaneItem(title: b.title, span: b.span, kind: .event))
            if b.buffers.beforeMinutes > 0 {
                existingLane.append(LaneItem(title: b.buffers.departureLeadMinutes > 0 ? "Travel + change" : "Prep",
                                             span: TimeSpan(start: b.busySpan.start, end: b.start), kind: .buffer))
            }
            guard let overlap = proposal.busySpan.intersection(b.busySpan) else { continue }
            if b.kind == .flexible && b.source == nil {
                impacts.append(ImpactItem(kind: .flexibleDisplaced, ref: RecordRef(.timeBlock, b.id), title: b.title, minutes: overlap.minutes,
                                          description: "\(b.title) would need to move (\(overlap.minutes) min overlap)"))
            } else {
                let inBuffer = overlap.end <= b.start
                impacts.append(ImpactItem(kind: inBuffer ? .departure : .overlap, ref: RecordRef(.timeBlock, b.id), title: b.title,
                                          minutes: overlap.minutes,
                                          description: inBuffer ? "Cuts into the time before \(b.title)" : "Overlaps \(b.title) by \(overlap.minutes) min"))
                overlapUnion.append(overlap)
            }
        }
        for s in planner.sessions(on: date) {
            existingLane.append(LaneItem(title: s.title, span: s.span, kind: .training))
            if s.buffers.beforeMinutes > 0 {
                existingLane.append(LaneItem(title: "Travel + change", span: TimeSpan(start: s.busySpan.start, end: s.start), kind: .buffer))
            }
            guard let overlap = proposal.busySpan.intersection(s.busySpan) else { continue }
            if let leave = s.leaveAt, overlap.end <= s.start || proposal.end <= s.start {
                impacts.append(ImpactItem(kind: .departure, ref: RecordRef(.plannedSession, s.id), title: s.title, minutes: overlap.minutes,
                                          description: "You need to leave at \(ctx.hhmm(leave)) for \(s.title)"))
                headline = "You need to leave at \(ctx.hhmm(leave))"
                constraintSentence = "The proposed \(proposal.title.lowercased()) ends at \(ctx.hhmm(proposal.end))."
            } else {
                impacts.append(ImpactItem(kind: .overlap, ref: RecordRef(.plannedSession, s.id), title: s.title, minutes: overlap.minutes,
                                          description: "Overlaps \(s.title) by \(overlap.minutes) min"))
            }
            overlapUnion.append(overlap)
        }
        let stop = ctx.instant(on: date, at: snapshot.preferences.dayStopTime)
        if proposal.end > stop {
            let past = ctx.minutes(from: max(stop, proposal.start), to: proposal.end)
            impacts.append(ImpactItem(kind: .pastStopTime, ref: nil, title: "Stop time", minutes: past,
                                      description: "Runs \(past) min past your stop time \(snapshot.preferences.dayStopTime.hhmm)"))
        }
        let total = Intervals.totalMinutes(overlapUnion)
        if total > 0 {
            proposedLane.append(LaneItem(title: "\(total) min conflict", span: Intervals.union(overlapUnion).first!, kind: .conflict))
            if headline == nil { headline = "\(total) min overlap" }
        }
        // Existing overlaps among imported events are flagged, not attributed to this proposal.
        let imported = planner.conflicts(on: date).filter(\.imported).map {
            ImpactItem(kind: .importedConflict, ref: $0.a, title: "Imported overlap", minutes: $0.overlapMinutes,
                       description: "Two calendar events already overlap by \($0.overlapMinutes) min")
        }
        return SchedulePreviewResult(proposed: proposal, impacts: impacts, headline: headline, constraintSentence: constraintSentence,
                                     totalOverlapMinutes: total, alternatives: alternatives(for: proposal, impacts: impacts, date: date),
                                     existingLane: existingLane.sorted { $0.span < $1.span }, proposedLane: proposedLane,
                                     importedConflicts: imported)
    }

    /// Up to two feasible alternatives: finish before the constraint, or another free slot the same day.
    func alternatives(for proposal: ProposedCommitment, impacts: [ImpactItem], date: LocalDate) -> [Alternative] {
        guard !impacts.isEmpty else { return [] }
        var result: [Alternative] = []
        let blocking = impacts.filter { $0.kind == .overlap || $0.kind == .departure }
        var excluded: Set<UUID> = []
        if let r = proposal.replacingBlockID { excluded.insert(r) }
        let busy = planner.busySpans(on: date, excluding: excluded)
        if !blocking.isEmpty, let firstBusyAfterStart = busy.first(where: { $0.end > proposal.busySpan.start && $0.start > proposal.start }) {
            let cut = firstBusyAfterStart.start.addingTimeInterval(Double(-proposal.buffers.afterMinutes) * 60)
            let shortened = TimeSpan(start: proposal.start, end: cut)
            if shortened.minutes >= 15 && !busy.contains(where: { $0.overlaps(TimeSpan(start: proposal.busySpan.start, end: cut)) }) {
                result.append(Alternative(title: "Finish by \(ctx.hhmm(cut))", detail: "Keep the original departure", span: shortened))
            }
        }
        let needed = proposal.span.minutes
        let lead = proposal.buffers.beforeMinutes, tail = proposal.buffers.afterMinutes
        let freeFrom = max(planner.now, planner.dayWindow(date).start)
        let gaps = Intervals.subtract(busy, from: TimeSpan(start: freeFrom, end: planner.dayWindow(date).end))
        let candidates = gaps.compactMap { gap -> TimeSpan? in
            guard gap.minutes >= needed + lead + tail else { return nil }
            // Prefer the slot closest to the requested start.
            let earliest = gap.start.addingTimeInterval(Double(lead) * 60)
            let latest = gap.end.addingTimeInterval(Double(-(tail + needed)) * 60)
            let preferred = min(max(proposal.start, earliest), latest)
            let rounded = roundToQuarter(preferred, within: earliest...latest)
            return TimeSpan(start: rounded, minutes: needed)
        }.filter { !$0.overlaps(proposal.span) || $0 == proposal.span }
        .sorted { abs($0.start.timeIntervalSince(proposal.start)) < abs($1.start.timeIntervalSince(proposal.start)) }
        for span in candidates where result.count < 2 && span.start != proposal.start {
            let label = span.start < proposal.start ? "Earlier opening · Same day" : "Later opening · Same day"
            result.append(Alternative(title: "Move to \(ctx.hhmm(span.start))–\(ctx.hhmm(span.end))", detail: label, span: span))
        }
        return result
    }

    private func roundToQuarter(_ date: Date, within range: ClosedRange<Date>) -> Date {
        let t = ctx.localTime(of: date)
        let down = t.minute - t.minute % 15
        let candidate = ctx.calendar.date(bySettingHour: t.hour, minute: down, second: 0, of: date) ?? date
        if range.contains(candidate) { return candidate }
        let up = candidate.addingTimeInterval(15 * 60)
        return range.contains(up) ? up : date
    }
}

public extension Snapshot {
    /// Accepts a previewed commitment as a local block. Never responds to an invitation.
    @discardableResult
    mutating func acceptCommitment(_ proposal: ProposedCommitment, kind: BlockKind = .fixed, category: BlockCategory = .meeting, env: ActionEnv) -> TimeBlock {
        if let id = proposal.replacingBlockID, block(id) != nil {
            update(\.blocks, id: id) {
                $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: "Accepted change"))
                $0.start = proposal.start; $0.end = proposal.end
            }
            return block(id)!
        }
        var b = TimeBlock(id: env.ids.next(), title: proposal.title, kind: kind, category: category, start: proposal.start,
                          end: proposal.end, timeZoneID: env.ctx.timeZoneID, buffers: proposal.buffers, area: proposal.area)
        b.isDemo = profileKind == .demo
        blocks.append(b)
        return b
    }

    /// Moves a flexible block (drag or picker). Fixed and imported blocks are refused.
    @discardableResult
    mutating func moveFlexibleBlock(_ id: UUID, to start: Date, env: ActionEnv, reason: String = "Moved") -> Bool {
        guard let b = block(id), b.isMovable else { return false }
        let duration = b.end.timeIntervalSince(b.start)
        update(\.blocks, id: id) {
            $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: reason))
            $0.start = start; $0.end = start.addingTimeInterval(duration)
        }
        if let taskID = b.taskID {
            update(\.tasks, id: taskID) {
                $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .moved))
            }
        }
        return true
    }

    /// Moves a planned session. A fixed class keeps its published start.
    @discardableResult
    mutating func moveSession(_ id: UUID, to start: Date, env: ActionEnv, reason: String = "Moved") -> Bool {
        guard let s = session(id), !s.isFixedClass else { return false }
        let duration = s.end.timeIntervalSince(s.start)
        update(\.sessions, id: id) {
            $0.revisions.append(BlockRevision(at: env.now, start: $0.start, end: $0.end, reason: reason))
            $0.start = start; $0.end = start.addingTimeInterval(duration)
            $0.date = env.ctx.localDate(of: start)
            $0.status = .moved
        }
        return true
    }
}

// MARK: - A02 Replan

public struct ReplanMove: Hashable, Sendable, Identifiable {
    public var id: UUID { blockID }
    public var blockID: UUID
    public var title: String
    public var from: TimeSpan
    public var to: TimeSpan
}

public struct ReplanPreview: Hashable, Sendable {
    public var moves: [ReplanMove]
    public var unplaceable: [String]
    public var unusedMinutes: Int
    public var interruptedTasks: [UUID]
    public var isEmpty: Bool { moves.isEmpty && unplaceable.isEmpty }
}

public struct Replanner: Sendable {
    public let planner: DayPlanner
    public init(planner: DayPlanner) { self.planner = planner }

    /// Finds flexible blocks that were missed or now conflict, and proposes the next feasible gap
    /// today for each, never past a hard deadline and never over a fixed commitment.
    public func preview() -> ReplanPreview {
        let now = planner.now
        let date = planner.today
        let snapshot = planner.snapshot
        let flexible = planner.blocks(on: date).filter { $0.isMovable }
        let fixedBusy = planner.busySpans(on: date, excluding: Set(flexible.map(\.id)))
        var needsMove = flexible.filter { b in
            let missed = b.start < now && !(b.taskID.flatMap { snapshot.task($0)?.status == .done } ?? false)
                && !snapshot.timers.contains { $0.taskID == b.taskID && b.taskID != nil && $0.startedAt >= b.start }
            let conflicting = fixedBusy.contains { $0.overlaps(b.busySpan) }
            return (missed && b.end > now.addingTimeInterval(-3 * 3600)) || conflicting
        }
        needsMove.sort { a, b in
            let da = a.taskID.flatMap { snapshot.task($0)?.hardDeadline } ?? .distantFuture
            let db = b.taskID.flatMap { snapshot.task($0)?.hardDeadline } ?? .distantFuture
            return da < db
        }
        var occupied = Intervals.union(fixedBusy + flexible.filter { b in !needsMove.contains(b) }.map(\.busySpan))
        let window = TimeSpan(start: max(now, planner.dayWindow(date).start), end: planner.dayWindow(date).end)
        var moves: [ReplanMove] = []
        var unplaceable: [String] = []
        for b in needsMove {
            let minutes = b.span.minutes
            let deadline = b.taskID.flatMap { snapshot.task($0)?.hardDeadline }
            let free = Intervals.subtract(occupied, from: window)
            if let gap = free.first(where: { $0.minutes >= minutes + b.buffers.totalMinutes }) {
                let start = gap.start.addingTimeInterval(Double(b.buffers.beforeMinutes) * 60)
                let target = TimeSpan(start: start, minutes: minutes)
                if let deadline, target.end > deadline { unplaceable.append(b.title); continue }
                moves.append(ReplanMove(blockID: b.id, title: b.title, from: b.span, to: target))
                occupied = Intervals.union(occupied + [TimeSpan(start: gap.start, end: target.end.addingTimeInterval(Double(b.buffers.afterMinutes) * 60))])
            } else {
                unplaceable.append(b.title)
            }
        }
        let unused = Intervals.totalMinutes(Intervals.subtract(occupied, from: window))
        let interrupted = snapshot.timers.filter { $0.state == .parked && planner.ctx.localDate(of: $0.startedAt) == date }.compactMap(\.taskID)
        return ReplanPreview(moves: moves, unplaceable: unplaceable, unusedMinutes: unused, interruptedTasks: interrupted)
    }
}

public extension Snapshot {
    /// Applies only the moves I approved.
    mutating func applyReplan(_ moves: [ReplanMove], env: ActionEnv) {
        for m in moves { moveFlexibleBlock(m.blockID, to: m.to.start, env: env, reason: "Replan") }
    }
}

// MARK: - F04 Time estimates from real sessions

public struct DurationGroup: Hashable, Sendable, Codable {
    public var activity: ActivityType
    public var subtype: String?
    public init(activity: ActivityType, subtype: String? = nil) { self.activity = activity; self.subtype = subtype }
}

public struct DurationSample: Hashable, Sendable {
    public var group: DurationGroup
    public var minutes: Int
    public var completedAt: Date
    public var ref: RecordRef?
    public var eligible: Bool
    public var exclusionReason: String?
    public init(group: DurationGroup, minutes: Int, completedAt: Date, ref: RecordRef? = nil, eligible: Bool = true, exclusionReason: String? = nil) {
        self.group = group; self.minutes = minutes; self.completedAt = completedAt; self.ref = ref
        self.eligible = eligible; self.exclusionReason = exclusionReason
    }
}

public struct EstimateResult: Hashable, Sendable {
    public enum Status: Hashable, Sendable { case building(have: Int, need: Int), ready(median: Int) }
    public var group: DurationGroup
    public var status: Status
    public var used: [DurationSample]
    public var excluded: [DurationSample]
    public var range: TimeSpan?
    public var userEstimate: Int?

    public var median: Int? { if case .ready(let m) = status { return m }; return nil }
    public var label: String {
        switch status {
        case .building(let have, let need): return "Building history · \(have) of \(need)"
        case .ready(let m): return "Median of \(used.count) completed sessions · \(m) min"
        }
    }
}

public enum DurationEstimator {
    /// Median of the last `window` eligible comparable samples, once at least `minimum` exist.
    public static func estimate(samples: [DurationSample], group: DurationGroup, minimum: Int = 5, window: Int = 10, userEstimate: Int? = nil) -> EstimateResult {
        let comparable = samples.filter { $0.group.activity == group.activity && (group.subtype == nil || $0.group.subtype == group.subtype) }
        let eligible = comparable.filter { $0.eligible && $0.minutes > 0 }.sorted { $0.completedAt > $1.completedAt }
        let excluded = comparable.filter { !$0.eligible || $0.minutes <= 0 }
        let used = Array(eligible.prefix(window))
        let range = used.isEmpty ? nil : TimeSpan(start: used.map(\.completedAt).min()!, end: used.map(\.completedAt).max()!)
        guard used.count >= minimum else {
            return EstimateResult(group: group, status: .building(have: used.count, need: minimum), used: used, excluded: excluded, range: range, userEstimate: userEstimate)
        }
        return EstimateResult(group: group, status: .ready(median: median(used.map(\.minutes))), used: used, excluded: excluded, range: range, userEstimate: userEstimate)
    }

    public static func median(_ values: [Int]) -> Int {
        let s = values.sorted()
        guard !s.isEmpty else { return 0 }
        if s.count % 2 == 1 { return s[s.count / 2] }
        return Int((Double(s[s.count / 2 - 1] + s[s.count / 2]) / 2).rounded(.toNearestOrAwayFromZero))
    }

    /// Builds samples from completed tasks (active focus time without pauses), finished workouts
    /// and logged travel. Unattended timers and tasks without a timed session are excluded.
    public static func samples(from snapshot: Snapshot) -> [DurationSample] {
        var result: [DurationSample] = []
        for task in snapshot.tasks where task.status == .done {
            guard let completedAt = task.completedAt else { continue }
            let timers = snapshot.timers.filter { $0.taskID == task.id && ($0.state == .finished || $0.state == .parked) }
            let group = DurationGroup(activity: task.activityType, subtype: task.subtype)
            if timers.isEmpty {
                result.append(DurationSample(group: group, minutes: 0, completedAt: completedAt, ref: RecordRef(.task, task.id), eligible: false, exclusionReason: "No timed session"))
                continue
            }
            if timers.contains(where: \.unattended) {
                result.append(DurationSample(group: group, minutes: 0, completedAt: completedAt, ref: RecordRef(.task, task.id), eligible: false, exclusionReason: "Unattended timer"))
                continue
            }
            let seconds = timers.reduce(0.0) { $0 + $1.elapsedSeconds(at: $1.endedAt ?? completedAt) }
            result.append(DurationSample(group: group, minutes: Int((seconds / 60).rounded()), completedAt: completedAt, ref: RecordRef(.task, task.id)))
        }
        for log in snapshot.workoutLogs where log.linkedLogID == nil || log.source == .manual {
            guard let end = log.endedAt, let active = log.activeMinutes else { continue }
            result.append(DurationSample(group: DurationGroup(activity: log.type.activityType, subtype: log.type.rawValue), minutes: active,
                                         completedAt: end, ref: RecordRef(.workoutLog, log.id)))
        }
        for b in snapshot.blocks where b.kind == .logged && b.category == .travel {
            result.append(DurationSample(group: DurationGroup(activity: .travel), minutes: b.span.minutes, completedAt: b.end, ref: RecordRef(.timeBlock, b.id)))
        }
        return result
    }
}

public extension Snapshot {
    /// Accepting the suggestion updates only the plan estimate; the original estimate is kept.
    mutating func acceptEstimate(_ taskID: UUID, minutes: Int, env: ActionEnv) {
        update(\.tasks, id: taskID) {
            if $0.originalEstimateMinutes == nil { $0.originalEstimateMinutes = $0.estimateMinutes }
            $0.estimateMinutes = minutes
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .edited, note: "Estimate \(minutes) min"))
        }
    }
}

// MARK: - F02 Productive procrastination check

public struct ProcrastinationPrompt: Hashable, Sendable {
    public var taskID: UUID
    public var blockID: UUID
    public var completedCount: Int
    public var question: String
    public var options: [String]
    public var promptKey: String
}

public struct GoodEnoughPrompt: Hashable, Sendable {
    public var taskID: UUID
    public var finishCriteria: String
    public var reason: String
}

public enum ProcrastinationCheck {
    static let numberWords = [0: "No", 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten"]

    /// Counts unrelated completions inside the pinned task's active reserved block. Silent when the
    /// pinned task started, is blocked or waiting, has an open dependency, was reprioritised, or the
    /// prompt was already shown or overridden for this block.
    public static func evaluate(_ snapshot: Snapshot, now: Date, threshold: Int? = nil) -> ProcrastinationPrompt? {
        guard let pinned = snapshot.pinnedTask else { return nil }
        guard let block = snapshot.blocks.first(where: { $0.taskID == pinned.id && $0.span.contains(now) }) else { return nil }
        let key = "F02:\(block.id.uuidString)"
        if snapshot.promptsShown[key] != nil { return nil }
        if pinned.status == .blocked || pinned.status == .waiting { return nil }
        if let dep = pinned.dependencyTaskID, snapshot.task(dep)?.status.isOpen == true { return nil }
        let interval = TimeSpan(start: block.start, end: min(block.end, now.addingTimeInterval(1)))
        let started = pinned.activity.contains { ($0.kind == .started || $0.kind == .progress) && interval.contains($0.at) }
            || snapshot.timers.contains { $0.taskID == pinned.id && interval.contains($0.startedAt) }
        if started { return nil }
        if pinned.activity.contains(where: { ($0.kind == .priorityChanged || $0.kind == .unpinned || $0.kind == .blocked) && interval.contains($0.at) }) { return nil }
        let unrelated = snapshot.tasks.filter { t in
            guard t.id != pinned.id, t.status == .done, let done = t.completedAt, interval.contains(done) else { return false }
            if t.parentTaskID == pinned.id || pinned.dependencyTaskID == t.id { return false }
            return true
        }
        let limit = threshold ?? snapshot.preferences.procrastinationCheckThreshold
        guard unrelated.count >= limit else { return nil }
        let count = numberWords[unrelated.count] ?? "\(unrelated.count)"
        return ProcrastinationPrompt(taskID: pinned.id, blockID: block.id, completedCount: unrelated.count,
                                     question: "\(count) other tasks are done. Has \(pinned.title) moved forward?",
                                     options: ["Start five minutes", "Record progress", "Mark blocked", "Change priority"], promptKey: key)
    }

    /// "Good enough to share?" when a deliverable keeps being extended past its estimate or schedule.
    public static func goodEnough(_ snapshot: Snapshot, taskID: UUID, now: Date) -> GoodEnoughPrompt? {
        guard let task = snapshot.task(taskID), task.status.isOpen, let criteria = task.finishCriteria, !criteria.isEmpty else { return nil }
        let active = snapshot.timers.filter { $0.taskID == taskID }.reduce(0.0) { $0 + $1.elapsedSeconds(at: now) } / 60
        if let estimate = task.estimateMinutes, estimate > 0, active >= Double(estimate) * 1.5 {
            return GoodEnoughPrompt(taskID: taskID, finishCriteria: criteria, reason: "\(Int(active)) min recorded against a \(estimate)-min estimate")
        }
        let extensions = task.deferrals.filter { $0.reason == .intentionalReschedule || $0.reason == .deliberate }.count
        if extensions >= 2 {
            return GoodEnoughPrompt(taskID: taskID, finishCriteria: criteria, reason: "Extended \(extensions) times")
        }
        return nil
    }
}

public extension Snapshot {
    /// Records that the prompt was shown, answered or overridden for this block.
    mutating func markPromptShown(_ key: String, at: Date) { promptsShown[key] = at }

    /// Records progress done away from the app at the time it happened, correcting the history.
    mutating func recordOfflineProgress(_ taskID: UUID, at: Date, note: String?, env: ActionEnv) {
        update(\.tasks, id: taskID) {
            if $0.status == .ready { $0.status = .inProgress }
            $0.activity.append(ChangeEvent(id: env.ids.next(), at: at, kind: .progress, note: note ?? "Recorded offline progress"))
            $0.activity.sort { $0.at < $1.at }
        }
    }
}
