import Foundation

public enum TrainingType: String, Codable, Hashable, Sendable, CaseIterable {
    case gym, muayThai, football, cardio, mobility, rest, custom

    public var title: String {
        switch self {
        case .gym: return "Gym"
        case .muayThai: return "Muay Thai"
        case .football: return "Football"
        case .cardio: return "Cardio"
        case .mobility: return "Mobility"
        case .rest: return "Rest"
        case .custom: return "Custom"
        }
    }

    /// Muay Thai logs rounds and rest, the gym logs sets; football and cardio log time and distance.
    public var usesSets: Bool { self == .gym }
    public var usesRounds: Bool { self == .muayThai }
    public var usesDistance: Bool { self == .football || self == .cardio }

    public var activityType: ActivityType { self == .muayThai ? .muayThai : .gym }
}

public struct ExerciseTemplate: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var warmupSets: Int
    public var workingSets: Int
    public var targetReps: Int?
    public var targetKg: Double?
    public var restSeconds: Int
    public init(id: UUID, name: String, warmupSets: Int = 0, workingSets: Int = 3, targetReps: Int? = nil,
                targetKg: Double? = nil, restSeconds: Int = 90) {
        self.id = id; self.name = name; self.warmupSets = warmupSets; self.workingSets = workingSets
        self.targetReps = targetReps; self.targetKg = targetKg; self.restSeconds = restSeconds
    }
}

public enum RoundKind: String, Codable, Hashable, Sendable, CaseIterable {
    case warmup, drill, footwork, pads, bag, sparring, clinch, shadow, conditioning
    public var title: String {
        switch self {
        case .warmup: return "Warm-up"
        case .drill: return "Drills"
        case .footwork: return "Footwork drills"
        case .pads: return "Pad work"
        case .bag: return "Bag work"
        case .sparring: return "Sparring"
        case .clinch: return "Clinch"
        case .shadow: return "Shadow boxing"
        case .conditioning: return "Conditioning"
        }
    }
}

public struct RoundTemplate: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: RoundKind
    public var rounds: Int
    public var roundSeconds: Int
    public var restSeconds: Int
    public init(id: UUID, kind: RoundKind, rounds: Int, roundSeconds: Int, restSeconds: Int) {
        self.id = id; self.kind = kind; self.rounds = rounds; self.roundSeconds = roundSeconds; self.restSeconds = restSeconds
    }
}

/// Full, short and minimum variants of one routine, each naming which items it keeps.
public struct RoutineVersion: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var label: String
    public var durationMinutes: Int
    public var exerciseIDs: [UUID]
    public var roundIDs: [UUID]
    public init(id: UUID, label: String, durationMinutes: Int, exerciseIDs: [UUID] = [], roundIDs: [UUID] = []) {
        self.id = id; self.label = label; self.durationMinutes = durationMinutes
        self.exerciseIDs = exerciseIDs; self.roundIDs = roundIDs
    }
}

public struct WorkoutTemplate: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var type: TrainingType
    public var exercises: [ExerciseTemplate]
    public var rounds: [RoundTemplate]
    public var versions: [RoutineVersion]
    public var notes: String?
    public var isDemo: Bool
    public init(id: UUID, name: String, type: TrainingType, exercises: [ExerciseTemplate] = [],
                rounds: [RoundTemplate] = [], versions: [RoutineVersion] = [], notes: String? = nil) {
        self.id = id; self.name = name; self.type = type; self.exercises = exercises; self.rounds = rounds
        self.versions = versions; self.notes = notes; self.isDemo = false
    }

    public var fullVersion: RoutineVersion? { versions.max { $0.durationMinutes < $1.durationMinutes } }
}

/// One editable entry of the weekly planner.
public struct WeeklyPlanEntry: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var weekday: Int
    public var type: TrainingType
    public var title: String
    public var templateID: UUID?
    public var time: LocalTime
    public var durationMinutes: Int
    public var location: String?
    public var buffers: BufferSpec
    public var isFixedClass: Bool
    public init(id: UUID, weekday: Int, type: TrainingType, title: String, templateID: UUID? = nil, time: LocalTime,
                durationMinutes: Int, location: String? = nil, buffers: BufferSpec = .none, isFixedClass: Bool = false) {
        self.id = id; self.weekday = weekday; self.type = type; self.title = title; self.templateID = templateID
        self.time = time; self.durationMinutes = durationMinutes; self.location = location; self.buffers = buffers
        self.isFixedClass = isFixedClass
    }
}

public enum SessionStatus: String, Codable, Hashable, Sendable { case planned, started, partial, completed, moved, skipped }

public struct PlannedSession: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var date: LocalDate
    public var type: TrainingType
    public var title: String
    public var templateID: UUID?
    public var versionID: UUID?
    public var start: Date
    public var end: Date
    public var timeZoneID: String
    public var location: String?
    public var buffers: BufferSpec
    /// A class with a published start (e.g. Muay Thai) keeps its time and is never shortened.
    public var isFixedClass: Bool
    public var status: SessionStatus
    public var baselineStart: Date
    public var baselineEnd: Date
    public var baselineVersionID: UUID?
    public var revisions: [BlockRevision]
    public var logID: UUID?
    public var packReminder: String?
    public var isDemo: Bool

    public init(id: UUID, date: LocalDate, type: TrainingType, title: String, start: Date, end: Date,
                timeZoneID: String, buffers: BufferSpec = .none, isFixedClass: Bool = false) {
        self.id = id; self.date = date; self.type = type; self.title = title; self.templateID = nil
        self.versionID = nil; self.start = start; self.end = end; self.timeZoneID = timeZoneID; self.location = nil
        self.buffers = buffers; self.isFixedClass = isFixedClass; self.status = .planned; self.baselineStart = start
        self.baselineEnd = end; self.baselineVersionID = nil; self.revisions = []; self.logID = nil
        self.packReminder = nil; self.isDemo = false
    }

    public var span: TimeSpan { TimeSpan(start: start, end: end) }
    public var busySpan: TimeSpan {
        TimeSpan(start: start.addingTimeInterval(Double(-buffers.beforeMinutes) * 60),
                 end: end.addingTimeInterval(Double(buffers.afterMinutes) * 60))
    }
    public var leaveAt: Date? {
        buffers.departureLeadMinutes > 0 ? start.addingTimeInterval(Double(-buffers.departureLeadMinutes) * 60) : nil
    }
    public var durationMinutes: Int { TimeSpan(start: start, end: end).minutes }
    public var wasMoved: Bool { start != baselineStart || end != baselineEnd }
}

public struct SetLog: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var exerciseName: String
    public var index: Int
    public var kg: Double?
    public var reps: Int?
    public var effort: Int?
    public var isWarmup: Bool
    public var done: Bool
    public var at: Date?
    public init(id: UUID, exerciseName: String, index: Int, kg: Double? = nil, reps: Int? = nil,
                effort: Int? = nil, isWarmup: Bool = false, done: Bool = false, at: Date? = nil) {
        self.id = id; self.exerciseName = exerciseName; self.index = index; self.kg = kg; self.reps = reps
        self.effort = effort; self.isWarmup = isWarmup; self.done = done; self.at = at
    }
}

public struct RoundLog: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: RoundKind
    public var index: Int
    public var roundSeconds: Int
    public var restSeconds: Int
    public var done: Bool
    public var notes: String?
    public init(id: UUID, kind: RoundKind, index: Int, roundSeconds: Int, restSeconds: Int, done: Bool = false, notes: String? = nil) {
        self.id = id; self.kind = kind; self.index = index; self.roundSeconds = roundSeconds
        self.restSeconds = restSeconds; self.done = done; self.notes = notes
    }
}

public enum LogSource: String, Codable, Hashable, Sendable { case manual, healthKit, whoop, csv, wallet }
public enum MatchState: String, Codable, Hashable, Sendable { case unmatched, linked, needsReview, dismissed }

public struct WorkoutLog: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var sessionID: UUID?
    public var templateID: UUID?
    public var type: TrainingType
    public var title: String
    public var classOrPT: String?
    public var startedAt: Date
    public var endedAt: Date?
    public var pauses: [TimeSpan]
    public var sets: [SetLog]
    public var rounds: [RoundLog]
    public var distanceMeters: Double?
    public var effort: Int?
    public var notes: [String]
    public var source: LogSource
    public var external: ExternalSource?
    public var sourceName: String?
    public var linkedLogID: UUID?
    public var matchState: MatchState
    public var isDemo: Bool

    public init(id: UUID, type: TrainingType, title: String, startedAt: Date, source: LogSource = .manual) {
        self.id = id; self.sessionID = nil; self.templateID = nil; self.type = type; self.title = title
        self.classOrPT = nil; self.startedAt = startedAt; self.endedAt = nil; self.pauses = []; self.sets = []
        self.rounds = []; self.distanceMeters = nil; self.effort = nil; self.notes = []; self.source = source
        self.external = nil; self.sourceName = nil; self.linkedLogID = nil; self.matchState = .unmatched; self.isDemo = false
    }

    public var span: TimeSpan? { endedAt.map { TimeSpan(start: startedAt, end: $0) } }

    /// Active minutes excluding pauses.
    public var activeMinutes: Int? {
        guard let span else { return nil }
        let paused = Intervals.totalMinutes(pauses.compactMap { $0.intersection(span) })
        return max(0, span.minutes - paused)
    }
}

/// Health, sleep, steps, water, weight, meals and custom measurements.
public enum MeasurementKind: String, Codable, Hashable, Sendable, CaseIterable {
    case sleep, steps, water, weight, meal, nutrition, whoopRecovery, whoopStrain, custom
}

public struct Measurement: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var kind: MeasurementKind
    public var name: String?
    public var value: Double
    public var unit: String
    public var at: Date
    public var endAt: Date?
    public var source: LogSource
    public var sourceName: String?
    public var external: ExternalSource?
    public var note: String?
    public var isDemo: Bool
    public init(id: UUID, kind: MeasurementKind, value: Double, unit: String, at: Date, endAt: Date? = nil,
                source: LogSource = .manual, sourceName: String? = nil, name: String? = nil, note: String? = nil) {
        self.id = id; self.kind = kind; self.name = name; self.value = value; self.unit = unit; self.at = at
        self.endAt = endAt; self.source = source; self.sourceName = sourceName; self.external = nil; self.note = note
        self.isDemo = false
    }
}
