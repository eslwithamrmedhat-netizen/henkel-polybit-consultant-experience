import Foundation
import XCTest
@testable import AmrDailyCore

/// Independent fixture per test: frozen clock (Wed 16 Dec 2026, Asia/Dubai), sequential IDs, empty real profile.
final class Fx {
    let ctx = TimeContext.dubai
    let clock: FixedClock
    let ids = SequentialIDGenerator(start: 1)
    var s: Snapshot

    init(_ h: Int = 9, _ m: Int = 10, kind: ProfileKind = .real) {
        clock = FixedClock(TimeContext.dubai.date(2026, 12, 16, h, m))
        s = Snapshot(profileID: ids.next(), kind: kind, createdAt: clock.now)
    }

    var now: Date { clock.now }
    var env: ActionEnv { ActionEnv(now: clock.now, ctx: ctx, ids: ids) }
    var planner: DayPlanner { DayPlanner(snapshot: s, ctx: ctx, now: clock.now) }
    var today: LocalDate { ctx.localDate(of: clock.now) }

    func at(_ h: Int, _ m: Int = 0, day: Int = 0) -> Date {
        ctx.instant(on: ctx.adding(days: day, to: LocalDate(year: 2026, month: 12, day: 16)), at: LocalTime(hour: h, minute: m))
    }

    func set(_ h: Int, _ m: Int = 0, day: Int = 0) { clock.set(at(h, m, day: day)) }

    @discardableResult
    func block(_ title: String, _ start: Date, _ end: Date, kind: BlockKind = .fixed, category: BlockCategory = .meeting,
               buffers: BufferSpec = .none, area: Area = .work) -> TimeBlock {
        let b = TimeBlock(id: ids.next(), title: title, kind: kind, category: category, start: start, end: end,
                          timeZoneID: ctx.timeZoneID, buffers: buffers, area: area)
        s.blocks.append(b)
        return b
    }

    @discardableResult
    func session(_ title: String = "Gym", type: TrainingType = .gym, _ start: Date, minutes: Int = 60,
                 buffers: BufferSpec = BufferSpec(travelBefore: 25, change: 10, shower: 15), fixed: Bool = false, templateID: UUID? = nil) -> PlannedSession {
        var p = PlannedSession(id: ids.next(), date: ctx.localDate(of: start), type: type, title: title, start: start,
                               end: start.addingTimeInterval(Double(minutes) * 60), timeZoneID: ctx.timeZoneID, buffers: buffers, isFixedClass: fixed)
        p.templateID = templateID
        s.sessions.append(p)
        return p
    }

    @discardableResult
    func task(_ title: String, estimate: Int? = nil, activity: ActivityType = .general, area: Area = .work) -> TaskItem {
        s.addTask(title, env: env, area: area, activity: activity, estimate: estimate)
    }

    func enable(_ rules: String...) { for r in rules { s.updateRule(r) { $0.enabled = true } } }

    func run(_ rule: String, origin: EventOrigin = .schedule, occurrence: String? = nil, fields: [String: String] = [:],
             inputs: AutomationInputs = AutomationInputs()) -> AutomationResult {
        AutomationEngine.run(AutomationEvent(ruleID: rule, origin: origin, occurrence: occurrence ?? "\(rule)-\(today.iso)", fields: fields),
                             snapshot: &s, env: env, inputs: inputs)
    }

    func tempDir() -> URL {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("amrdaily-tests-\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    /// A gym template with full, short and minimum versions.
    @discardableResult
    func gymTemplate() -> WorkoutTemplate {
        let ex = [ExerciseTemplate(id: ids.next(), name: "Squat", warmupSets: 1, workingSets: 3, targetReps: 5, targetKg: 80, restSeconds: 120),
                  ExerciseTemplate(id: ids.next(), name: "Bench press", workingSets: 3, targetReps: 6, targetKg: 60, restSeconds: 120),
                  ExerciseTemplate(id: ids.next(), name: "Row", workingSets: 3, targetReps: 8, targetKg: 50, restSeconds: 90)]
        let t = WorkoutTemplate(id: ids.next(), name: "Strength A", type: .gym, exercises: ex, versions: [
            RoutineVersion(id: ids.next(), label: "Full", durationMinutes: 60, exerciseIDs: ex.map(\.id)),
            RoutineVersion(id: ids.next(), label: "Short", durationMinutes: 45, exerciseIDs: ex.prefix(2).map(\.id)),
            RoutineVersion(id: ids.next(), label: "Minimum", durationMinutes: 30, exerciseIDs: ex.prefix(1).map(\.id))])
        s.templates.append(t)
        return t
    }
}

extension AutomationResult {
    var isOffered: Bool { if case .offered = self { return true }; return false }
    var alerts: Bool { if case .offered(_, let a) = self { return a }; return false }
}
