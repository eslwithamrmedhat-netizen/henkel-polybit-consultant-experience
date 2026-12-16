import Foundation

// MARK: - Capture

public enum CaptureSource: String, Codable, Hashable, Sendable, CaseIterable {
    case typed, dictation, voiceDebrief, paste, share, url, screenshot, image, document
    case widget, lockScreen, controlCenter, actionButton, siri, shortcut, notification, wallet, carPlay, fileImport
}

/// What I was doing when the capture happened, so "Save + return" can restore it.
public struct CaptureContext: Codable, Hashable, Sendable {
    public var activeTaskID: UUID?
    public var timerID: UUID?
    public var workoutLogID: UUID?
    public var setIndex: Int?
    public var meetingID: UUID?
    public var route: String?
    public var scrollAnchor: String?
    public var label: String?

    public init(activeTaskID: UUID? = nil, timerID: UUID? = nil, workoutLogID: UUID? = nil, setIndex: Int? = nil,
                meetingID: UUID? = nil, route: String? = nil, scrollAnchor: String? = nil, label: String? = nil) {
        self.activeTaskID = activeTaskID; self.timerID = timerID; self.workoutLogID = workoutLogID
        self.setIndex = setIndex; self.meetingID = meetingID; self.route = route
        self.scrollAnchor = scrollAnchor; self.label = label
    }

    public var isEmpty: Bool {
        activeTaskID == nil && timerID == nil && workoutLogID == nil && meetingID == nil && route == nil
    }
}

public enum CaptureState: String, Codable, Sendable { case unprocessed, reviewed, applied, keptAsNote }

/// The original words, saved before any classification. Never rewritten by proposals.
public struct Capture: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var createdAt: Date
    public var timeZoneID: String
    public var source: CaptureSource
    public var rawText: String
    public var editedTranscript: String?
    public var projectID: UUID?
    public var tags: [String]
    public var context: CaptureContext
    public var attachments: [AttachmentRef]
    public var audioFileName: String?
    public var fingerprint: String
    public var state: CaptureState
    public var linkedRecords: [RecordRef]
    public var appliedProposalFingerprints: [String]
    public var area: Area
    public var isDemo: Bool

    public init(id: UUID, createdAt: Date, timeZoneID: String, source: CaptureSource, rawText: String,
                projectID: UUID? = nil, tags: [String] = [], context: CaptureContext = CaptureContext(),
                attachments: [AttachmentRef] = [], area: Area = .personal, isDemo: Bool = false) {
        self.id = id; self.createdAt = createdAt; self.timeZoneID = timeZoneID; self.source = source
        self.rawText = rawText; self.editedTranscript = nil; self.projectID = projectID; self.tags = tags
        self.context = context; self.attachments = attachments; self.audioFileName = nil
        self.fingerprint = TextNormalizer.fingerprint(rawText); self.state = .unprocessed
        self.linkedRecords = []; self.appliedProposalFingerprints = []; self.area = area; self.isDemo = isDemo
    }

    /// The text used for analysis: the user's edited transcript if any, else the original.
    public var workingText: String { editedTranscript ?? rawText }
}

// MARK: - Ideas and notes

public enum IdeaStage: String, Codable, Hashable, Sendable, CaseIterable {
    case inbox, explore, test, use, archived
}

public struct IdeaFollowUp: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var at: Date
    public var text: String
    public var captureID: UUID?
    public init(id: UUID, at: Date, text: String, captureID: UUID? = nil) {
        self.id = id; self.at = at; self.text = text; self.captureID = captureID
    }
}

public struct Idea: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var body: String
    public var createdAt: Date
    public var captureID: UUID?
    public var sourceLabel: String?
    public var stage: IdeaStage
    public var starred: Bool
    public var tags: [String]
    public var projectID: UUID?
    public var linkedIdeaIDs: [UUID]
    public var meetingIDs: [UUID]
    public var followUps: [IdeaFollowUp]
    public var promotedTaskIDs: [UUID]
    public var experimentIDs: [UUID]
    public var lastReviewedAt: Date?
    public var history: [ChangeEvent]
    public var area: Area

    public init(id: UUID, title: String, body: String = "", createdAt: Date, captureID: UUID? = nil,
                sourceLabel: String? = nil, tags: [String] = [], projectID: UUID? = nil, area: Area = .personal) {
        self.id = id; self.title = title; self.body = body; self.createdAt = createdAt; self.captureID = captureID
        self.sourceLabel = sourceLabel; self.stage = .inbox; self.starred = false; self.tags = tags
        self.projectID = projectID; self.linkedIdeaIDs = []; self.meetingIDs = []; self.followUps = []
        self.promotedTaskIDs = []; self.experimentIDs = []; self.lastReviewedAt = nil; self.history = []
        self.area = area
    }
}

public struct Note: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String?
    public var body: String
    public var createdAt: Date
    public var captureID: UUID?
    public var projectID: UUID?
    public var meetingID: UUID?
    public var tags: [String]
    public var area: Area
    public init(id: UUID, title: String? = nil, body: String, createdAt: Date, captureID: UUID? = nil,
                projectID: UUID? = nil, meetingID: UUID? = nil, tags: [String] = [], area: Area = .personal) {
        self.id = id; self.title = title; self.body = body; self.createdAt = createdAt; self.captureID = captureID
        self.projectID = projectID; self.meetingID = meetingID; self.tags = tags; self.area = area
    }
}

public struct Decision: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var text: String
    public var at: Date
    public var meetingID: UUID?
    public var projectID: UUID?
    public var captureID: UUID?
    public var area: Area
    public init(id: UUID, text: String, at: Date, meetingID: UUID? = nil, projectID: UUID? = nil,
                captureID: UUID? = nil, area: Area = .work) {
        self.id = id; self.text = text; self.at = at; self.meetingID = meetingID; self.projectID = projectID
        self.captureID = captureID; self.area = area
    }
}

// MARK: - Tasks

public enum TaskStatus: String, Codable, Hashable, Sendable, CaseIterable {
    case ready, inProgress, blocked, waiting, done, dropped
    public var isOpen: Bool { self != .done && self != .dropped }
}

public enum CommitmentKind: String, Codable, Hashable, Sendable { case none, iOwe, waitingFor }

/// Activity groups for duration history (F04) and time allocation (F07).
public enum ActivityType: String, Codable, Hashable, Sendable, CaseIterable {
    case technicalSubmission, meetingPrep, study, gym, muayThai, travel, admin
    case businessDevelopment, strategy, creative, siteVisit, personal, general

    public var careerCategory: CareerCategory {
        switch self {
        case .technicalSubmission, .siteVisit: return .technicalDelivery
        case .businessDevelopment, .meetingPrep: return .businessDevelopment
        case .strategy, .creative: return .strategy
        case .study: return .learning
        case .admin, .general: return .administration
        case .gym, .muayThai, .travel, .personal: return .personal
        }
    }
}

public enum CareerCategory: String, Codable, Hashable, Sendable, CaseIterable {
    case technicalDelivery, businessDevelopment, strategy, learning, administration, personal
    public var title: String {
        switch self {
        case .technicalDelivery: return "Technical delivery"
        case .businessDevelopment: return "Business development"
        case .strategy: return "Strategy"
        case .learning: return "Learning"
        case .administration: return "Administration"
        case .personal: return "Personal"
        }
    }
}

/// Why a task moved. Only `.deliberate` counts toward the deferral coach (A11).
public enum DeferralReason: String, Codable, Hashable, Sendable {
    case deliberate, calendarConflict, travel, intentionalReschedule, dataUnavailable
}

public struct Deferral: Codable, Hashable, Sendable {
    public var at: Date
    public var from: Date?
    public var to: Date?
    public var reason: DeferralReason
    public var selfReportedReason: String?
    public init(at: Date, from: Date?, to: Date?, reason: DeferralReason, selfReportedReason: String? = nil) {
        self.at = at; self.from = from; self.to = to; self.reason = reason; self.selfReportedReason = selfReportedReason
    }
}

public struct Subtask: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var done: Bool
    public init(id: UUID, title: String, done: Bool = false) { self.id = id; self.title = title; self.done = done }
}

public struct TaskItem: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var area: Area
    public var finishCriteria: String?
    public var nextStep: String?
    public var sourceLink: String?
    public var subtasks: [Subtask]
    public var estimateMinutes: Int?
    public var originalEstimateMinutes: Int?
    public var plannedStart: Date?
    /// A hard deadline. Never invented and never changed by a reminder or a moved block.
    public var hardDeadline: Date?
    public var dueDate: LocalDate?
    public var dependencyNote: String?
    public var dependencyTaskID: UUID?
    public var waitingReviewDate: LocalDate?
    public var resumeNote: String?
    public var status: TaskStatus
    public var priority: Int
    public var pinned: Bool
    public var context: String?
    public var energy: Int?
    public var person: String?
    public var projectID: UUID?
    public var accountID: UUID?
    public var commitment: CommitmentKind
    public var followUpDate: LocalDate?
    public var activityType: ActivityType
    public var subtype: String?
    public var recurrence: Recurrence?
    public var deferrals: [Deferral]
    public var activity: [ChangeEvent]
    public var createdAt: Date
    public var completedAt: Date?
    public var parentTaskID: UUID?
    public var attachments: [AttachmentRef]
    public var captureID: UUID?
    public var isDemo: Bool

    public init(id: UUID, title: String, createdAt: Date, area: Area = .work, activityType: ActivityType = .general) {
        self.id = id; self.title = title; self.area = area; self.finishCriteria = nil; self.nextStep = nil
        self.sourceLink = nil; self.subtasks = []; self.estimateMinutes = nil; self.originalEstimateMinutes = nil
        self.plannedStart = nil; self.hardDeadline = nil; self.dueDate = nil; self.dependencyNote = nil
        self.dependencyTaskID = nil; self.waitingReviewDate = nil; self.resumeNote = nil; self.status = .ready
        self.priority = 1; self.pinned = false; self.context = nil; self.energy = nil; self.person = nil
        self.projectID = nil; self.accountID = nil; self.commitment = .none; self.followUpDate = nil
        self.activityType = activityType; self.subtype = nil; self.recurrence = nil; self.deferrals = []
        self.activity = [ChangeEvent(id: id, at: createdAt, kind: .created)]; self.createdAt = createdAt
        self.completedAt = nil; self.parentTaskID = nil; self.attachments = []; self.captureID = nil; self.isDemo = false
    }

    public var deliberateDeferralCount: Int { deferrals.filter { $0.reason == .deliberate }.count }

    public var hasRecordedStart: Bool { activity.contains { $0.kind == .started || $0.kind == .progress } }
}

// MARK: - Reminders

public enum ReminderKind: String, Codable, Hashable, Sendable { case task, promise, bill, renewal, followUp, personal, leave, start }
public enum ReminderStatus: String, Codable, Hashable, Sendable { case scheduled, done, snoozed, cancelled }

public struct ReminderItem: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var fireAt: Date
    public var timeZoneID: String
    public var kind: ReminderKind
    public var taskID: UUID?
    public var leadMinutes: Int
    public var status: ReminderStatus
    public var snoozedUntil: Date?
    /// When Apple Reminders already alerts for this item, the app schedules no duplicate alert.
    public var alertOwnedByAppleReminders: Bool
    public var source: ExternalSource?
    public var captureID: UUID?
    public var createdAt: Date
    public var area: Area
    public var isDemo: Bool

    public init(id: UUID, title: String, fireAt: Date, timeZoneID: String, kind: ReminderKind = .personal,
                taskID: UUID? = nil, leadMinutes: Int = 0, createdAt: Date, area: Area = .personal) {
        self.id = id; self.title = title; self.fireAt = fireAt; self.timeZoneID = timeZoneID; self.kind = kind
        self.taskID = taskID; self.leadMinutes = leadMinutes; self.status = .scheduled; self.snoozedUntil = nil
        self.alertOwnedByAppleReminders = false; self.source = nil; self.captureID = nil; self.createdAt = createdAt
        self.area = area; self.isDemo = false
    }

    public var effectiveFireAt: Date { snoozedUntil ?? fireAt }
}

// MARK: - Time blocks (calendar)

public enum BlockKind: String, Codable, Hashable, Sendable { case fixed, flexible, deadline, logged }

public enum BlockCategory: String, Codable, Hashable, Sendable, CaseIterable {
    case meeting, call, task, travel, training, meal, study, personal, focus, siteVisit, errand, other
}

public struct BufferSpec: Codable, Hashable, Sendable {
    public var prepMinutes: Int
    public var travelBeforeMinutes: Int
    public var changeMinutes: Int
    public var showerMinutes: Int
    public var travelAfterMinutes: Int

    public init(prep: Int = 0, travelBefore: Int = 0, change: Int = 0, shower: Int = 0, travelAfter: Int = 0) {
        prepMinutes = prep; travelBeforeMinutes = travelBefore; changeMinutes = change
        showerMinutes = shower; travelAfterMinutes = travelAfter
    }

    public static let none = BufferSpec()

    /// Minutes needed before the start: travel plus changing (when I must leave).
    public var departureLeadMinutes: Int { travelBeforeMinutes + changeMinutes }
    /// Minutes before start that are unavailable for other work.
    public var beforeMinutes: Int { prepMinutes + travelBeforeMinutes + changeMinutes }
    /// Minutes after the end that are unavailable.
    public var afterMinutes: Int { showerMinutes + travelAfterMinutes }
    public var totalMinutes: Int { beforeMinutes + afterMinutes }
}

public struct BlockRevision: Codable, Hashable, Sendable {
    public var at: Date
    public var start: Date
    public var end: Date
    public var reason: String
    public init(at: Date, start: Date, end: Date, reason: String) {
        self.at = at; self.start = start; self.end = end; self.reason = reason
    }
}

public struct TimeBlock: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var kind: BlockKind
    public var category: BlockCategory
    public var start: Date
    public var end: Date
    public var timeZoneID: String
    public var isAllDay: Bool
    /// All-day reminders do not consume free time unless I say so.
    public var allDayConsumesTime: Bool
    public var taskID: UUID?
    public var sessionID: UUID?
    public var meetingID: UUID?
    public var location: String?
    public var buffers: BufferSpec
    public var source: ExternalSource?
    public var baselineStart: Date
    public var baselineEnd: Date
    public var revisions: [BlockRevision]
    public var area: Area
    public var tentative: Bool
    public var isDemo: Bool

    public init(id: UUID, title: String, kind: BlockKind, category: BlockCategory, start: Date, end: Date,
                timeZoneID: String, buffers: BufferSpec = .none, area: Area = .work) {
        self.id = id; self.title = title; self.kind = kind; self.category = category; self.start = start
        self.end = end; self.timeZoneID = timeZoneID; self.isAllDay = false; self.allDayConsumesTime = false
        self.taskID = nil; self.sessionID = nil; self.meetingID = nil; self.location = nil; self.buffers = buffers
        self.source = nil; self.baselineStart = start; self.baselineEnd = end; self.revisions = []; self.area = area
        self.tentative = false; self.isDemo = false
    }

    public var span: TimeSpan { TimeSpan(start: start, end: end) }

    /// The span including preparation, travel, changing and recovery buffers.
    public var busySpan: TimeSpan {
        TimeSpan(start: start.addingTimeInterval(Double(-buffers.beforeMinutes) * 60),
                 end: end.addingTimeInterval(Double(buffers.afterMinutes) * 60))
    }

    /// When I must leave, if travel or changing is configured.
    public var leaveAt: Date? {
        buffers.departureLeadMinutes > 0 ? start.addingTimeInterval(Double(-buffers.departureLeadMinutes) * 60) : nil
    }

    public var prepStartsAt: Date? {
        buffers.prepMinutes > 0 ? start.addingTimeInterval(Double(-buffers.beforeMinutes) * 60) : nil
    }

    public var countsAsBusy: Bool { !isAllDay || allDayConsumesTime }

    public var isMovable: Bool { kind == .flexible && source == nil }
}
