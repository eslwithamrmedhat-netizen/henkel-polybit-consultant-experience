import Foundation

// MARK: - Work

public struct Account: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    /// A classification is only stored when I set one. `nil` is shown as "Unknown", never guessed.
    public var classification: String?
    public var isConsultant: Bool
    public var isDemo: Bool
    public init(id: UUID, name: String, classification: String? = nil, isConsultant: Bool = true) {
        self.id = id; self.name = name; self.classification = classification; self.isConsultant = isConsultant
        self.isDemo = false
    }
}

public struct Project: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var area: Area
    public var accountID: UUID?
    public var tags: [String]
    /// Alternative spellings used for matching captures, e.g. "سيريسيت" for Ceresit.
    public var aliases: [String]
    public var milestone: String?
    public var milestoneDate: LocalDate?
    public var templateKey: String?
    public var archived: Bool
    public var isDemo: Bool
    public init(id: UUID, name: String, area: Area = .work, accountID: UUID? = nil, tags: [String] = [],
                aliases: [String] = [], templateKey: String? = nil) {
        self.id = id; self.name = name; self.area = area; self.accountID = accountID; self.tags = tags
        self.aliases = aliases; self.milestone = nil; self.milestoneDate = nil; self.templateKey = templateKey
        self.archived = false; self.isDemo = false
    }

    public var matchTerms: [String] { ([name] + aliases + tags).map(TextNormalizer.normalize) }
}

/// Stages a piece of work can reach. A request, a submission, an approval and a confirmed win are
/// separate; a meeting is never a sale.
public enum WorkEventKind: String, Codable, Hashable, Sendable, CaseIterable {
    case request, submission, approval, vendorListStatus, confirmedWin, meetingHeld, siteVisit
    case actionCompleted, documentSent, presentation, followUpSet, risk, opportunity, lost

    public var title: String {
        switch self {
        case .request: return "Request"
        case .submission: return "Submission"
        case .approval: return "Approval"
        case .vendorListStatus: return "Vendor list"
        case .confirmedWin: return "Confirmed win"
        case .meetingHeld: return "Meeting"
        case .siteVisit: return "Site visit"
        case .actionCompleted: return "Action completed"
        case .documentSent: return "Document sent"
        case .presentation: return "Presentation"
        case .followUpSet: return "Follow-up set"
        case .risk: return "Risk"
        case .opportunity: return "Opportunity"
        case .lost: return "Lost"
        }
    }

    /// Kinds that count as an action completed in the Thursday report.
    public var isCompletedAction: Bool {
        switch self {
        case .submission, .approval, .confirmedWin, .meetingHeld, .siteVisit, .actionCompleted, .documentSent, .presentation, .vendorListStatus:
            return true
        default: return false
        }
    }
}

/// Event history for work: when something substantive happened. Reports read only these.
public struct WorkEvent: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var at: Date
    public var recordedAt: Date
    public var accountID: UUID?
    public var projectID: UUID?
    public var kind: WorkEventKind
    public var summary: String
    public var nextAction: String?
    public var nextActionDate: LocalDate?
    public var evidence: [EvidenceRef]
    public var source: RecordRef?
    public var resolved: Bool
    public var isDemo: Bool
    public init(id: UUID, at: Date, recordedAt: Date? = nil, accountID: UUID?, projectID: UUID?, kind: WorkEventKind,
                summary: String, nextAction: String? = nil, nextActionDate: LocalDate? = nil, evidence: [EvidenceRef] = []) {
        self.id = id; self.at = at; self.recordedAt = recordedAt ?? at; self.accountID = accountID
        self.projectID = projectID; self.kind = kind; self.summary = summary; self.nextAction = nextAction
        self.nextActionDate = nextActionDate; self.evidence = evidence; self.source = nil; self.resolved = false
        self.isDemo = false
    }
}

public enum OpportunityStage: String, Codable, Hashable, Sendable, CaseIterable {
    case idea, request, submission, approval, confirmedWin, lost
}

public struct Opportunity: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var accountID: UUID?
    public var projectID: UUID?
    public var stage: OpportunityStage
    public var nextAction: String?
    public var nextActionDate: LocalDate?
    public var owner: String?
    public var evidence: [EvidenceRef]
    public var createdAt: Date
    public var updatedAt: Date
    public var isDemo: Bool
    public init(id: UUID, title: String, createdAt: Date, accountID: UUID? = nil, projectID: UUID? = nil,
                stage: OpportunityStage = .idea) {
        self.id = id; self.title = title; self.accountID = accountID; self.projectID = projectID; self.stage = stage
        self.nextAction = nil; self.nextActionDate = nil; self.owner = nil; self.evidence = []
        self.createdAt = createdAt; self.updatedAt = createdAt; self.isDemo = false
    }

    /// A win needs the stage and supporting evidence; a meeting alone never qualifies.
    public var isConfirmedWin: Bool { stage == .confirmedWin && !evidence.isEmpty }
}

public struct Achievement: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var at: Date
    public var title: String
    public var contribution: String
    public var evidence: [EvidenceRef]
    public var outcome: String
    public var unresolvedQuestions: [String]
    public var category: CareerCategory
    public var workEventIDs: [UUID]
    public var isDemo: Bool
    public init(id: UUID, at: Date, title: String, contribution: String, evidence: [EvidenceRef], outcome: String,
                unresolvedQuestions: [String] = [], category: CareerCategory, workEventIDs: [UUID] = []) {
        self.id = id; self.at = at; self.title = title; self.contribution = contribution; self.evidence = evidence
        self.outcome = outcome; self.unresolvedQuestions = unresolvedQuestions; self.category = category
        self.workEventIDs = workEventIDs; self.isDemo = false
    }
}

public struct MeetingDebrief: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var at: Date
    public var whatHappened: String
    public var promised: [String]
    public var owedToMe: [String]
    public var followUpDate: LocalDate?
    public var captureID: UUID?
    public init(id: UUID, at: Date, whatHappened: String, promised: [String] = [], owedToMe: [String] = [],
                followUpDate: LocalDate? = nil, captureID: UUID? = nil) {
        self.id = id; self.at = at; self.whatHappened = whatHappened; self.promised = promised
        self.owedToMe = owedToMe; self.followUpDate = followUpDate; self.captureID = captureID
    }
}

public struct Meeting: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var blockID: UUID?
    public var start: Date
    public var end: Date
    public var accountID: UUID?
    public var projectID: UUID?
    public var location: String?
    public var agenda: [String]
    public var contact: String?
    public var promisedDocuments: [String]
    public var evidence: [EvidenceRef]
    public var attachedIdeaIDs: [UUID]
    public var notes: String
    public var decisionIDs: [UUID]
    public var actionOwner: String?
    public var nextDate: LocalDate?
    public var technicalNextStep: String?
    public var commercialNextStep: String?
    public var debriefs: [MeetingDebrief]
    public var outcome: String?
    public var area: Area
    public var isDemo: Bool
    public init(id: UUID, title: String, start: Date, end: Date, blockID: UUID? = nil, accountID: UUID? = nil,
                projectID: UUID? = nil, area: Area = .work) {
        self.id = id; self.title = title; self.blockID = blockID; self.start = start; self.end = end
        self.accountID = accountID; self.projectID = projectID; self.location = nil; self.agenda = []
        self.contact = nil; self.promisedDocuments = []; self.evidence = []; self.attachedIdeaIDs = []; self.notes = ""
        self.decisionIDs = []; self.actionOwner = nil; self.nextDate = nil; self.technicalNextStep = nil
        self.commercialNextStep = nil; self.debriefs = []; self.outcome = nil; self.area = area; self.isDemo = false
    }
    public var span: TimeSpan { TimeSpan(start: start, end: end) }
}

public enum ExperimentStatus: String, Codable, Hashable, Sendable { case draft, scheduled, running, done, abandoned }

/// A one-page experiment assembled from related ideas. The ideas stay separate records.
public struct Experiment: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var ideaIDs: [UUID]
    public var projectID: UUID?
    public var audience: String
    public var problem: String
    public var proposedOutput: String
    public var firstTest: String
    public var successSignal: String
    public var status: ExperimentStatus
    public var result: String?
    public var scheduledBlockID: UUID?
    public var linkedGoal: String?
    public var createdAt: Date
    public var isDemo: Bool
    public init(id: UUID, title: String, ideaIDs: [UUID], createdAt: Date, projectID: UUID? = nil, audience: String = "",
                problem: String = "", proposedOutput: String = "", firstTest: String = "", successSignal: String = "") {
        self.id = id; self.title = title; self.ideaIDs = ideaIDs; self.projectID = projectID; self.audience = audience
        self.problem = problem; self.proposedOutput = proposedOutput; self.firstTest = firstTest
        self.successSignal = successSignal; self.status = .draft; self.result = nil; self.scheduledBlockID = nil
        self.linkedGoal = nil; self.createdAt = createdAt; self.isDemo = false
    }
}

// MARK: - Money

public enum ExpenseStatus: String, Codable, Hashable, Sendable { case draft, posted, voided }

public struct Expense: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var amount: Money?
    public var category: String
    public var merchant: String?
    public var note: String?
    public var at: Date
    public var timeZoneID: String
    public var status: ExpenseStatus
    public var source: LogSource
    public var fingerprint: String?
    public var refundOfID: UUID?
    public var captureID: UUID?
    /// Recorded exchange rate to AED when I enter one; never assumed.
    public var rateToHome: Decimal?
    public var area: Area
    public var isDemo: Bool
    public init(id: UUID, amount: Money?, category: String, at: Date, timeZoneID: String, merchant: String? = nil,
                note: String? = nil, status: ExpenseStatus = .posted, source: LogSource = .manual) {
        self.id = id; self.amount = amount; self.category = category; self.merchant = merchant; self.note = note
        self.at = at; self.timeZoneID = timeZoneID; self.status = status; self.source = source; self.fingerprint = nil
        self.refundOfID = nil; self.captureID = nil; self.rateToHome = nil; self.area = .personal; self.isDemo = false
    }
    public var isRefund: Bool { refundOfID != nil }
}

public struct Budget: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var category: String
    public var limit: Money
    /// Percent of the limit that triggers the single per-period alert.
    public var alertThresholdPercent: Int
    public var isDemo: Bool
    public init(id: UUID, category: String, limit: Money, alertThresholdPercent: Int = 80) {
        self.id = id; self.category = category; self.limit = limit; self.alertThresholdPercent = alertThresholdPercent
        self.isDemo = false
    }
}

public struct Bill: Codable, Hashable, Sendable, Identifiable {
    public enum Kind: String, Codable, Sendable { case bill, subscription, renewal }
    public var id: UUID
    public var name: String
    public var kind: Kind
    public var amount: Money?
    public var nextDue: LocalDate
    public var recurrence: Recurrence?
    public var leadDays: Int
    /// Only set when I mark it paid. A due date never marks a bill paid.
    public var lastMarkedPaid: LocalDate?
    public var area: Area
    public var isDemo: Bool
    public init(id: UUID, name: String, kind: Kind = .bill, amount: Money? = nil, nextDue: LocalDate,
                recurrence: Recurrence? = nil, leadDays: Int = 3) {
        self.id = id; self.name = name; self.kind = kind; self.amount = amount; self.nextDue = nextDue
        self.recurrence = recurrence; self.leadDays = leadDays; self.lastMarkedPaid = nil; self.area = .personal
        self.isDemo = false
    }
}

public struct SavingsContribution: Codable, Hashable, Sendable {
    public var date: LocalDate
    public var amount: Money
    public init(date: LocalDate, amount: Money) { self.date = date; self.amount = amount }
}

public struct SavingsGoal: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var target: Money
    public var contributions: [SavingsContribution]
    public var isDemo: Bool
    public init(id: UUID, name: String, target: Money) {
        self.id = id; self.name = name; self.target = target; self.contributions = []; self.isDemo = false
    }
    public var saved: Money { contributions.map(\.amount).reduce(.zero(target.currency), +) }
}

// MARK: - Life modules

public enum LifeItemKind: String, Codable, Hashable, Sendable, CaseIterable {
    case counter, duration, amount, checklist, habit, goal, packingList, tripBudget, renewal, vehicle
    case course, studyLog, person, errand, note, groceries
}

public struct LifeEntry: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var at: Date
    public var value: Double
    public var note: String?
    public init(id: UUID, at: Date, value: Double, note: String? = nil) {
        self.id = id; self.at = at; self.value = value; self.note = note
    }
}

public struct ChecklistItem: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var title: String
    public var done: Bool
    public init(id: UUID, title: String, done: Bool = false) { self.id = id; self.title = title; self.done = done }
}

/// Generic personal tracker: custom counters, durations, amounts, checklists, habits, courses,
/// renewals, packing lists and people to call share this one record type.
public struct LifeItem: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: LifeItemKind
    public var title: String
    public var unit: String?
    public var entries: [LifeEntry]
    public var checklist: [ChecklistItem]
    public var templateKey: String?
    public var dueDate: LocalDate?
    public var milestone: String?
    public var targetValue: Double?
    public var area: Area
    public var archived: Bool
    public var isDemo: Bool
    public init(id: UUID, kind: LifeItemKind, title: String, unit: String? = nil, templateKey: String? = nil,
                area: Area = .personal) {
        self.id = id; self.kind = kind; self.title = title; self.unit = unit; self.entries = []; self.checklist = []
        self.templateKey = templateKey; self.dueDate = nil; self.milestone = nil; self.targetValue = nil
        self.area = area; self.archived = false; self.isDemo = false
    }
}
