import Foundation

public enum ProfileKind: String, Codable, Hashable, Sendable { case real, demo }

public enum DayLayoutKind: String, Codable, Hashable, Sendable, CaseIterable {
    case workday, weekend, travel
    public var title: String {
        switch self { case .workday: return "Workday"; case .weekend: return "Weekend"; case .travel: return "Travel" }
    }
}

public enum TodayModule: String, Codable, Hashable, Sendable, CaseIterable {
    case now, myDay, commitments, workout, ideas, life, dayLog
    public var title: String {
        switch self {
        case .now: return "Now"
        case .myDay: return "My day"
        case .commitments: return "Commitments"
        case .workout: return "Today's workout"
        case .ideas: return "Ideas and notes"
        case .life: return "Life at a glance"
        case .dayLog: return "Day log"
        }
    }
}

public struct ModuleSetting: Codable, Hashable, Sendable {
    public var module: TodayModule
    public var visible: Bool
    public var compact: Bool
    public init(module: TodayModule, visible: Bool = true, compact: Bool = false) {
        self.module = module; self.visible = visible; self.compact = compact
    }
}

public struct DashboardLayout: Codable, Hashable, Sendable {
    public var kind: DayLayoutKind
    public var modules: [ModuleSetting]
    public var lifeRows: [String]
    public init(kind: DayLayoutKind, modules: [ModuleSetting], lifeRows: [String]) {
        self.kind = kind; self.modules = modules; self.lifeRows = lifeRows
    }

    public static func `default`(_ kind: DayLayoutKind) -> DashboardLayout {
        let order: [TodayModule]
        switch kind {
        case .workday: order = [.now, .myDay, .commitments, .workout, .ideas, .life, .dayLog]
        case .weekend: order = [.now, .myDay, .workout, .life, .ideas, .commitments, .dayLog]
        case .travel: order = [.now, .myDay, .commitments, .life, .ideas, .workout, .dayLog]
        }
        return DashboardLayout(kind: kind, modules: order.map { ModuleSetting(module: $0) },
                               lifeRows: ["sleep", "steps", "meals", "water", "weight", "spending", "errands",
                                          "bills", "reminders", "people", "study", "goals"])
    }
}

/// Every time here is an editable example. Production never assumes the sample day.
public struct Preferences: Codable, Hashable, Sendable {
    public var homeTimeZoneID: String
    public var followDeviceTimeZone: Bool
    public var firstWeekday: Int
    public var workdays: [Int]
    public var sleepStart: LocalTime
    public var sleepEnd: LocalTime
    public var workCutoff: LocalTime
    public var dayStopTime: LocalTime
    public var defaultBuffers: BufferSpec
    public var meetingPrepMinutes: Int
    public var safetyBufferMinutes: Int
    public var focusMinutes: Int
    public var focusDurations: [Int]
    public var privateDisplay: Bool
    public var quietHoursStart: LocalTime?
    public var quietHoursEnd: LocalTime?
    public var layouts: [DashboardLayout]
    public var activeLayout: DayLayoutKind
    public var energySetting: Int?
    public var reportWeekday: Int
    public var reportTime: LocalTime
    public var reportTimeZoneID: String
    public var weeklyReviewWeekday: Int
    public var weeklyReviewTime: LocalTime
    public var morningBriefTime: LocalTime
    public var middayReplanTime: LocalTime
    public var closeDayTime: LocalTime
    public var meetingLeadMinutes: Int
    public var retainRawAudio: Bool
    public var spokenBriefIncludesNames: Bool
    public var instagramReturnReminderMinutes: Int?
    public var lockPrivateViews: Bool
    public var hapticsEnabled: Bool
    public var currency: String
    public var weightUnit: String
    public var distanceUnit: String
    public var procrastinationCheckThreshold: Int
    public var estimateMinimumSamples: Int
    public var estimateWindow: Int
    public var careerTargetsMinutes: [String: Int]
    public var gymLocationName: String?
    public var nfcTagName: String?
    public var workFocusName: String?

    public init() {
        homeTimeZoneID = TimeContext.dubaiID
        followDeviceTimeZone = true
        firstWeekday = 2
        workdays = [2, 3, 4, 5, 6]
        sleepStart = LocalTime(hour: 23, minute: 30)
        sleepEnd = LocalTime(hour: 7)
        workCutoff = LocalTime(hour: 18)
        dayStopTime = LocalTime(hour: 22, minute: 30)
        defaultBuffers = BufferSpec(prep: 0, travelBefore: 20, change: 10, shower: 15, travelAfter: 0)
        meetingPrepMinutes = 10
        safetyBufferMinutes = 0
        focusMinutes = 5
        focusDurations = [15, 25, 45]
        privateDisplay = true
        quietHoursStart = LocalTime(hour: 23)
        quietHoursEnd = LocalTime(hour: 7)
        layouts = DayLayoutKind.allCases.map(DashboardLayout.default)
        activeLayout = .workday
        energySetting = nil
        reportWeekday = 5
        reportTime = LocalTime(hour: 19)
        reportTimeZoneID = TimeContext.dubaiID
        weeklyReviewWeekday = 6
        weeklyReviewTime = LocalTime(hour: 17)
        morningBriefTime = LocalTime(hour: 7)
        middayReplanTime = LocalTime(hour: 12, minute: 30)
        closeDayTime = LocalTime(hour: 22, minute: 30)
        meetingLeadMinutes = 15
        retainRawAudio = false
        spokenBriefIncludesNames = false
        instagramReturnReminderMinutes = nil
        lockPrivateViews = false
        hapticsEnabled = true
        currency = "AED"
        weightUnit = "kg"
        distanceUnit = "km"
        procrastinationCheckThreshold = 3
        estimateMinimumSamples = 5
        estimateWindow = 10
        careerTargetsMinutes = [:]
        gymLocationName = nil
        nfcTagName = nil
        workFocusName = nil
    }

    public func layout(_ kind: DayLayoutKind) -> DashboardLayout {
        layouts.first { $0.kind == kind } ?? .default(kind)
    }

    public var homeContext: TimeContext { TimeContext(timeZoneID: homeTimeZoneID, firstWeekday: firstWeekday) }
    public var reportContext: TimeContext { TimeContext(timeZoneID: reportTimeZoneID, firstWeekday: firstWeekday) }

    public func isQuiet(_ time: LocalTime) -> Bool {
        guard let s = quietHoursStart, let e = quietHoursEnd else { return false }
        if s <= e { return time >= s && time < e }
        return time >= s || time < e
    }
}

// MARK: - Timers

public enum TimerKind: String, Codable, Hashable, Sendable { case focus, workout, round, rest, set }
public enum TimerState: String, Codable, Hashable, Sendable { case running, paused, finished, parked }

/// Every timer has its own identity and persisted timestamps, so elapsed time survives
/// backgrounding, relaunch and device restarts. The display is always derived from dates.
public struct TimerRecord: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: TimerKind
    public var title: String
    public var taskID: UUID?
    public var workoutLogID: UUID?
    public var sessionID: UUID?
    public var startedAt: Date
    public var targetSeconds: Int?
    public var pauses: [TimeSpan]
    public var pausedAt: Date?
    public var state: TimerState
    public var lastTransitionAt: Date
    public var endedAt: Date?
    public var checkpointsOffered: [Int]
    public var unattended: Bool
    public var stepText: String?
    public var parkedNote: String?
    public var liveActivityEnabled: Bool
    public var isDemo: Bool

    public init(id: UUID, kind: TimerKind, title: String, startedAt: Date, targetSeconds: Int?, taskID: UUID? = nil) {
        self.id = id; self.kind = kind; self.title = title; self.taskID = taskID; self.workoutLogID = nil
        self.sessionID = nil; self.startedAt = startedAt; self.targetSeconds = targetSeconds; self.pauses = []
        self.pausedAt = nil; self.state = .running; self.lastTransitionAt = startedAt; self.endedAt = nil
        self.checkpointsOffered = []; self.unattended = false; self.stepText = nil; self.parkedNote = nil
        self.liveActivityEnabled = false; self.isDemo = false
    }

    public func pausedSeconds(at now: Date) -> TimeInterval {
        var total = pauses.reduce(0.0) { $0 + $1.duration }
        if let pausedAt, state == .paused { total += max(0, now.timeIntervalSince(pausedAt)) }
        return total
    }

    /// Active elapsed seconds, excluding pauses, computed only from stored instants.
    public func elapsedSeconds(at now: Date) -> TimeInterval {
        let end = endedAt ?? now
        return max(0, end.timeIntervalSince(startedAt) - pausedSeconds(at: end))
    }

    public func remainingSeconds(at now: Date) -> TimeInterval? {
        targetSeconds.map { max(0, Double($0) - elapsedSeconds(at: now)) }
    }

    /// The instant the countdown reaches zero if it keeps running, used by notifications and
    /// Live Activities so the display never needs the app to be running.
    public func expectedEnd(at now: Date) -> Date? {
        guard state == .running, let remaining = remainingSeconds(at: now) else { return nil }
        return now.addingTimeInterval(remaining)
    }

    public var isActive: Bool { state == .running || state == .paused }
}

// MARK: - Automations

public enum AutomationStatus: String, Codable, Hashable, Sendable, CaseIterable {
    case off, needsSetup, readyToTest, verifiedOnDevice, paused, unavailable, error
    public var title: String {
        switch self {
        case .off: return "Off"
        case .needsSetup: return "Needs setup"
        case .readyToTest: return "Ready to test"
        case .verifiedOnDevice: return "Verified on this device"
        case .paused: return "Paused"
        case .unavailable: return "Unavailable"
        case .error: return "Error"
        }
    }
}

public struct AutomationRuleState: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var enabled: Bool
    public var paused: Bool
    public var scheduleTime: LocalTime?
    public var scheduleWeekday: Int?
    public var leadMinutes: Int?
    public var cooldownMinutes: Int
    public var respectQuietHours: Bool
    public var alertsEnabled: Bool
    public var exclusions: [String]
    /// I said I set up the Shortcut. Shown as user-reported, never as verified.
    public var userReportedSetup: Bool
    /// Set only after a real invocation from Shortcuts on this device.
    public var lastDeviceInvocationAt: Date?
    public var lastSimulatedTestAt: Date?
    public var lastSuccessfulRunAt: Date?
    public var lastOutcome: String?
    public var lastError: String?

    public init(id: String) {
        self.id = id; enabled = false; paused = false; scheduleTime = nil; scheduleWeekday = nil; leadMinutes = nil
        cooldownMinutes = 0; respectQuietHours = true; alertsEnabled = true; exclusions = []; userReportedSetup = false
        lastDeviceInvocationAt = nil; lastSimulatedTestAt = nil; lastSuccessfulRunAt = nil; lastOutcome = nil; lastError = nil
    }
}

/// A bounded, redacted record of one rule evaluation: no titles, names or amounts.
public struct RunRecord: Codable, Hashable, Sendable, Identifiable {
    public enum Outcome: String, Codable, Sendable { case offered, applied, skipped, suppressed, failed, simulated }
    public var id: UUID
    public var ruleID: String
    public var at: Date
    public var outcome: Outcome
    public var reason: String
    public var simulated: Bool
    public var idempotencyKey: String?
    public init(id: UUID, ruleID: String, at: Date, outcome: Outcome, reason: String, simulated: Bool, idempotencyKey: String? = nil) {
        self.id = id; self.ruleID = ruleID; self.at = at; self.outcome = outcome; self.reason = reason
        self.simulated = simulated; self.idempotencyKey = idempotencyKey
    }
}

// MARK: - Connections

public enum ConnectionKind: String, Codable, Hashable, Sendable, CaseIterable {
    case calendar, reminders, health, whoop, outlookMail, gmail, notifications, speech, location, shareExtension
    public var title: String {
        switch self {
        case .calendar: return "Calendar"
        case .reminders: return "Reminders"
        case .health: return "Apple Health"
        case .whoop: return "WHOOP"
        case .outlookMail: return "Work email"
        case .gmail: return "Gmail"
        case .notifications: return "Notifications"
        case .speech: return "Speech input"
        case .location: return "Travel time"
        case .shareExtension: return "Share to Amr Daily"
        }
    }
}

public enum ConnectionStatus: String, Codable, Hashable, Sendable {
    case notConnected, needsPermission, connected, denied, restricted, unavailable, needsBackend, error, disconnected
    public var title: String {
        switch self {
        case .notConnected: return "Not connected"
        case .needsPermission: return "Permission needed"
        case .connected: return "Connected"
        case .denied: return "Access denied"
        case .restricted: return "Restricted"
        case .unavailable: return "Unavailable on this device"
        case .needsBackend: return "Needs a configured token service"
        case .error: return "Error"
        case .disconnected: return "Disconnected"
        }
    }
}

public struct SourceConnection: Codable, Hashable, Sendable, Identifiable {
    public var id: ConnectionKind
    public var status: ConnectionStatus
    public var enabled: Bool
    /// Selected calendars, lists, data types or labels, by stable identifier.
    public var scope: [String]
    public var scopeTitles: [String]
    public var lastSuccessfulRefresh: Date?
    public var lastAttempt: Date?
    public var lastError: String?
    public var importedCount: Int
    public var writeBackEnabled: Bool
    public init(id: ConnectionKind) {
        self.id = id; status = .notConnected; enabled = false; scope = []; scopeTitles = []
        lastSuccessfulRefresh = nil; lastAttempt = nil; lastError = nil; importedCount = 0; writeBackEnabled = false
    }
}
