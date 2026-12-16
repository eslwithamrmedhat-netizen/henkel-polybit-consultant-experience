import Foundation
import ActivityKit
import AmrDailyCore

/// Mirrors the active focus timer or live workout into a Live Activity. The countdown uses the expected
/// end date, so the Lock Screen keeps counting without the app running.
@MainActor
final class LiveActivityController {
    private var lastStates: [UUID: FocusActivityAttributes.ContentState] = [:]

    var enabled: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

    func start(timer: TimerRecord, snapshot: Snapshot, privateDisplay: Bool) {
        sync(snapshot: snapshot, privateDisplay: privateDisplay, now: Date())
    }

    private func states(snapshot: Snapshot, privateDisplay: Bool, now: Date) -> [UUID: FocusActivityAttributes.ContentState] {
        var out: [UUID: FocusActivityAttributes.ContentState] = [:]
        for t in snapshot.timers where t.isActive && (t.kind == .focus || t.kind == .rest) {
            let title = privateDisplay ? (t.kind == .rest ? "Rest" : "Focus session") : t.title
            let remaining = t.remainingSeconds(at: now)
            let progress = t.targetSeconds.map { $0 > 0 ? min(1, t.elapsedSeconds(at: now) / Double($0)) : 0 } ?? 0
            out[t.id] = .init(title: title, detail: privateDisplay ? "" : (t.stepText ?? ""), endDate: t.expectedEnd(at: now),
                              startedAt: t.startedAt, pausedRemainingSeconds: t.state == .paused ? remaining.map { Int($0) } : nil,
                              progress: progress, kind: t.kind.rawValue)
        }
        for log in snapshot.workoutLogs where log.endedAt == nil && log.source == .manual {
            let done = log.rounds.filter(\.done).count + log.sets.filter(\.done).count
            let total = max(1, log.rounds.count + log.sets.count)
            let detail = log.rounds.isEmpty ? "\(log.sets.filter(\.done).count) of \(log.sets.count) sets" : "Round \(min(log.rounds.count, log.rounds.filter(\.done).count + 1)) of \(log.rounds.count)"
            out[log.id] = .init(title: privateDisplay ? "Workout" : log.title, detail: detail, endDate: nil, startedAt: log.startedAt,
                                pausedRemainingSeconds: nil, progress: Double(done) / Double(total), kind: "workout")
        }
        return out
    }

    func sync(snapshot: Snapshot, privateDisplay: Bool, now: Date) {
        guard enabled else { return }
        let wanted = states(snapshot: snapshot, privateDisplay: privateDisplay, now: now)
        var running = Set<UUID>()
        for activity in Activity<FocusActivityAttributes>.activities {
            let id = activity.attributes.timerID
            running.insert(id)
            if let state = wanted[id] {
                if lastStates[id] != state {
                    lastStates[id] = state
                    Task { await activity.update(ActivityContent(state: state, staleDate: nil)) }
                }
            } else {
                lastStates[id] = nil
                Task { await activity.end(nil, dismissalPolicy: .immediate) }
            }
        }
        for (id, state) in wanted where !running.contains(id) {
            lastStates[id] = state
            _ = try? Activity.request(attributes: FocusActivityAttributes(timerID: id), content: ActivityContent(state: state, staleDate: nil), pushType: nil)
        }
    }
}
