import Foundation

/// Decision recorded when closing a day (A03).
public enum CloseChoice: String, Codable, Hashable, Sendable { case keep, move, wait, drop }

public struct DayClose: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var date: LocalDate
    public var closedAt: Date
    public var firstStepTomorrow: String?
    public var choices: [UUID: CloseChoice]
    public var skipped: Bool
    public init(id: UUID, date: LocalDate, closedAt: Date, firstStepTomorrow: String? = nil,
                choices: [UUID: CloseChoice] = [:], skipped: Bool = false) {
        self.id = id; self.date = date; self.closedAt = closedAt; self.firstStepTomorrow = firstStepTomorrow
        self.choices = choices; self.skipped = skipped
    }
}

/// "Resume" row: the last action, its source link and the next step.
public struct ResumePoint: Codable, Hashable, Sendable {
    public var taskID: UUID?
    public var lastAction: String
    public var nextStep: String?
    public var sourceLink: String?
    public var route: String?
    public var at: Date
    public init(taskID: UUID?, lastAction: String, nextStep: String?, sourceLink: String?, route: String?, at: Date) {
        self.taskID = taskID; self.lastAction = lastAction; self.nextStep = nextStep
        self.sourceLink = sourceLink; self.route = route; self.at = at
    }
}

/// "Switch to this": what I left to follow an idea, so one tap brings me back.
public struct SwitchContext: Codable, Hashable, Sendable {
    public var fromTaskID: UUID?
    public var fromTimerID: UUID?
    public var nextStep: String?
    public var returnRoute: String?
    public var toIdeaID: UUID?
    public var at: Date
    public init(fromTaskID: UUID?, fromTimerID: UUID?, nextStep: String?, returnRoute: String?, toIdeaID: UUID?, at: Date) {
        self.fromTaskID = fromTaskID; self.fromTimerID = fromTimerID; self.nextStep = nextStep
        self.returnRoute = returnRoute; self.toIdeaID = toIdeaID; self.at = at
    }
}

/// The complete local state of one profile. One source of truth for every record and relation.
public struct Snapshot: Codable, Hashable, Sendable {
    public static let currentSchemaVersion = 2

    public var schemaVersion: Int
    public var profileID: UUID
    public var profileKind: ProfileKind
    public var createdAt: Date
    public var preferences: Preferences

    public var captures: [Capture]
    public var ideas: [Idea]
    public var notes: [Note]
    public var decisions: [Decision]
    public var tasks: [TaskItem]
    public var reminders: [ReminderItem]
    public var blocks: [TimeBlock]
    public var meetings: [Meeting]
    public var experiments: [Experiment]
    public var templates: [WorkoutTemplate]
    public var weeklyPlan: [WeeklyPlanEntry]
    public var sessions: [PlannedSession]
    public var workoutLogs: [WorkoutLog]
    public var measurements: [Measurement]
    public var expenses: [Expense]
    public var budgets: [Budget]
    public var bills: [Bill]
    public var savingsGoals: [SavingsGoal]
    public var projects: [Project]
    public var accounts: [Account]
    public var workEvents: [WorkEvent]
    public var opportunities: [Opportunity]
    public var achievements: [Achievement]
    public var lifeItems: [LifeItem]
    public var timers: [TimerRecord]
    public var dayCloses: [DayClose]

    public var automation: [AutomationRuleState]
    public var runHistory: [RunRecord]
    public var connections: [SourceConnection]
    /// Processed event/action/occurrence keys. Prevents repeated writes on retries and replays.
    public var idempotency: [String: Date]
    /// "Shown once" markers for quiet prompts, e.g. F02 per reserved block.
    public var promptsShown: [String: Date]
    public var resume: ResumePoint?
    public var switchContext: SwitchContext?

    public init(profileID: UUID, kind: ProfileKind, createdAt: Date) {
        schemaVersion = Snapshot.currentSchemaVersion
        self.profileID = profileID; profileKind = kind; self.createdAt = createdAt; preferences = Preferences()
        captures = []; ideas = []; notes = []; decisions = []; tasks = []; reminders = []; blocks = []; meetings = []
        experiments = []; templates = []; weeklyPlan = []; sessions = []; workoutLogs = []; measurements = []
        expenses = []; budgets = []; bills = []; savingsGoals = []; projects = []; accounts = []; workEvents = []
        opportunities = []; achievements = []; lifeItems = []; timers = []; dayCloses = []
        automation = AutomationCatalog.rules.map { AutomationRuleState(id: $0.id) }
        runHistory = []
        connections = ConnectionKind.allCases.map { SourceConnection(id: $0) }
        idempotency = [:]; promptsShown = [:]; resume = nil; switchContext = nil
    }

    enum CodingKeys: String, CodingKey {
        case schemaVersion, profileID, profileKind, createdAt, preferences, captures, ideas, notes, decisions, tasks
        case reminders, blocks, meetings, experiments, templates, weeklyPlan, sessions, workoutLogs, measurements
        case expenses, budgets, bills, savingsGoals, projects, accounts, workEvents, opportunities, achievements
        case lifeItems, timers, dayCloses, automation, runHistory, connections, idempotency, promptsShown, resume, switchContext
    }

    /// Tolerant decoding: a collection missing from an older file decodes as empty instead of failing.
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func list<T: Decodable>(_ key: CodingKeys) throws -> [T] { try c.decodeIfPresent([T].self, forKey: key) ?? [] }
        schemaVersion = try c.decodeIfPresent(Int.self, forKey: .schemaVersion) ?? 1
        profileID = try c.decode(UUID.self, forKey: .profileID)
        profileKind = try c.decodeIfPresent(ProfileKind.self, forKey: .profileKind) ?? .real
        createdAt = try c.decode(Date.self, forKey: .createdAt)
        preferences = try c.decodeIfPresent(Preferences.self, forKey: .preferences) ?? Preferences()
        captures = try list(.captures); ideas = try list(.ideas); notes = try list(.notes); decisions = try list(.decisions)
        tasks = try list(.tasks); reminders = try list(.reminders); blocks = try list(.blocks); meetings = try list(.meetings)
        experiments = try list(.experiments); templates = try list(.templates); weeklyPlan = try list(.weeklyPlan)
        sessions = try list(.sessions); workoutLogs = try list(.workoutLogs); measurements = try list(.measurements)
        expenses = try list(.expenses); budgets = try list(.budgets); bills = try list(.bills)
        savingsGoals = try list(.savingsGoals); projects = try list(.projects); accounts = try list(.accounts)
        workEvents = try list(.workEvents); opportunities = try list(.opportunities); achievements = try list(.achievements)
        lifeItems = try list(.lifeItems); timers = try list(.timers); dayCloses = try list(.dayCloses)
        automation = try list(.automation); runHistory = try list(.runHistory); connections = try list(.connections)
        idempotency = try c.decodeIfPresent([String: Date].self, forKey: .idempotency) ?? [:]
        promptsShown = try c.decodeIfPresent([String: Date].self, forKey: .promptsShown) ?? [:]
        resume = try c.decodeIfPresent(ResumePoint.self, forKey: .resume)
        switchContext = try c.decodeIfPresent(SwitchContext.self, forKey: .switchContext)
        normalizeAfterLoad()
    }

    /// Adds rule and connection states introduced after this file was written.
    public mutating func normalizeAfterLoad() {
        let known = Set(automation.map(\.id))
        for rule in AutomationCatalog.rules where !known.contains(rule.id) {
            automation.append(AutomationRuleState(id: rule.id))
        }
        let knownConnections = Set(connections.map(\.id))
        for kind in ConnectionKind.allCases where !knownConnections.contains(kind) {
            connections.append(SourceConnection(id: kind))
        }
    }

    public var home: TimeContext { preferences.homeContext }

    // MARK: Lookups

    public func task(_ id: UUID?) -> TaskItem? { id.flatMap { id in tasks.first { $0.id == id } } }
    public func idea(_ id: UUID?) -> Idea? { id.flatMap { id in ideas.first { $0.id == id } } }
    public func capture(_ id: UUID?) -> Capture? { id.flatMap { id in captures.first { $0.id == id } } }
    public func block(_ id: UUID?) -> TimeBlock? { id.flatMap { id in blocks.first { $0.id == id } } }
    public func session(_ id: UUID?) -> PlannedSession? { id.flatMap { id in sessions.first { $0.id == id } } }
    public func meeting(_ id: UUID?) -> Meeting? { id.flatMap { id in meetings.first { $0.id == id } } }
    public func project(_ id: UUID?) -> Project? { id.flatMap { id in projects.first { $0.id == id } } }
    public func account(_ id: UUID?) -> Account? { id.flatMap { id in accounts.first { $0.id == id } } }
    public func template(_ id: UUID?) -> WorkoutTemplate? { id.flatMap { id in templates.first { $0.id == id } } }
    public func timer(_ id: UUID?) -> TimerRecord? { id.flatMap { id in timers.first { $0.id == id } } }
    public func log(_ id: UUID?) -> WorkoutLog? { id.flatMap { id in workoutLogs.first { $0.id == id } } }
    public func rule(_ id: String) -> AutomationRuleState {
        automation.first { $0.id == id } ?? AutomationRuleState(id: id)
    }
    public func connection(_ kind: ConnectionKind) -> SourceConnection {
        connections.first { $0.id == kind } ?? SourceConnection(id: kind)
    }

    public var pinnedTask: TaskItem? { tasks.first { $0.pinned && $0.status.isOpen } }
    public var activeFocusTimer: TimerRecord? { timers.first { $0.kind == .focus && $0.isActive } }

    // MARK: Mutation helpers

    public mutating func update<T: Identifiable>(_ keyPath: WritableKeyPath<Snapshot, [T]>, id: T.ID, _ body: (inout T) -> Void) {
        guard let index = self[keyPath: keyPath].firstIndex(where: { $0.id == id }) else { return }
        body(&self[keyPath: keyPath][index])
    }

    public mutating func upsert<T: Identifiable>(_ keyPath: WritableKeyPath<Snapshot, [T]>, _ value: T) {
        if let index = self[keyPath: keyPath].firstIndex(where: { $0.id == value.id }) {
            self[keyPath: keyPath][index] = value
        } else {
            self[keyPath: keyPath].append(value)
        }
    }

    public mutating func updateRule(_ id: String, _ body: (inout AutomationRuleState) -> Void) {
        if let i = automation.firstIndex(where: { $0.id == id }) {
            body(&automation[i])
        } else {
            var state = AutomationRuleState(id: id); body(&state); automation.append(state)
        }
    }

    public mutating func updateConnection(_ kind: ConnectionKind, _ body: (inout SourceConnection) -> Void) {
        if let i = connections.firstIndex(where: { $0.id == kind }) {
            body(&connections[i])
        } else {
            var c = SourceConnection(id: kind); body(&c); connections.append(c)
        }
    }

    /// Records a key; returns false when the key was already processed.
    @discardableResult
    public mutating func claim(_ key: String, at date: Date) -> Bool {
        if idempotency[key] != nil { return false }
        idempotency[key] = date
        return true
    }

    public mutating func appendRun(_ record: RunRecord, limit: Int = 300) {
        runHistory.append(record)
        if runHistory.count > limit { runHistory.removeFirst(runHistory.count - limit) }
    }

    /// Drops idempotency keys older than `days` to keep the store bounded.
    public mutating func pruneIdempotency(before date: Date) {
        idempotency = idempotency.filter { $0.value >= date }
        promptsShown = promptsShown.filter { $0.value >= date }
    }
}
