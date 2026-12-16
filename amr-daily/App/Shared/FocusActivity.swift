import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// Live Activity for a focus timer, a workout or a rest interval. Titles are generic when private display is on.
struct FocusActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var title: String
        var detail: String
        var endDate: Date?
        var startedAt: Date
        var pausedRemainingSeconds: Int?
        var progress: Double
        var kind: String
    }
    var timerID: UUID
}
#endif
