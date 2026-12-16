import Foundation
import HealthKit
import AmrDailyCore

/// Reads workouts, sleep and steps. Never writes to Apple Health.
final class HealthBridge: SourceProvider, @unchecked Sendable {
    let store = HKHealthStore()
    var kind: ConnectionKind { .health }

    private var readTypes: Set<HKObjectType> {
        [HKObjectType.workoutType(), HKCategoryType(.sleepAnalysis), HKQuantityType(.stepCount)]
    }

    func request() async -> ConnectionStatus {
        guard HKHealthStore.isHealthDataAvailable() else { return .unavailable }
        do { try await store.requestAuthorization(toShare: [], read: readTypes); return .connected } catch { return .error }
    }

    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch {
        guard HKHealthStore.isHealthDataAvailable() else { throw ProviderFailure.unavailable }
        let start = since.map { min($0.addingTimeInterval(-86_400), window.end) } ?? window.start
        let range = HKQuery.predicateForSamples(withStart: start, end: min(window.end, Date()))

        let workoutQuery = HKSampleQueryDescriptor(predicates: [.workout(range)], sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)], limit: 200)
        let workouts = (try? await workoutQuery.result(for: store)) ?? []
        let logs: [WorkoutLog] = workouts.map { w in
            var log = WorkoutLog(id: UUID(), type: Self.type(for: w.workoutActivityType), title: Self.title(for: w.workoutActivityType), startedAt: w.startDate, source: .healthKit)
            log.endedAt = w.endDate
            log.sourceName = w.sourceRevision.source.name
            log.external = ExternalSource(provider: .healthKit, externalID: w.uuid.uuidString, occurrenceStart: w.startDate, lastSyncedAt: Date())
            if let meters = w.totalDistance?.doubleValue(for: .meter()) { log.distanceMeters = meters }
            return log
        }

        var measurements: [AmrDailyCore.Measurement] = []
        let sleepQuery = HKSampleQueryDescriptor(predicates: [.categorySample(type: HKCategoryType(.sleepAnalysis), predicate: range)], sortDescriptors: [SortDescriptor(\.startDate)], limit: 2000)
        let sleepSamples = (try? await sleepQuery.result(for: store)) ?? []
        let asleep: Set<Int> = [HKCategoryValueSleepAnalysis.asleepCore.rawValue, HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                                HKCategoryValueSleepAnalysis.asleepREM.rawValue, HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue]
        var nights: [String: (start: Date, end: Date, seconds: Double)] = [:]
        let dayKey = DateFormatter(); dayKey.dateFormat = "yyyy-MM-dd"
        for s in sleepSamples where asleep.contains(s.value) {
            let key = dayKey.string(from: s.endDate)
            let prev = nights[key] ?? (s.startDate, s.endDate, 0)
            nights[key] = (min(prev.start, s.startDate), max(prev.end, s.endDate), prev.seconds + s.endDate.timeIntervalSince(s.startDate))
        }
        for (key, n) in nights {
            var m = AmrDailyCore.Measurement(id: UUID(), kind: .sleep, value: (n.seconds / 3600 * 10).rounded() / 10, unit: "h", at: n.start, endAt: n.end, source: .healthKit, sourceName: "Apple Health")
            m.external = ExternalSource(provider: .healthKit, externalID: "sleep-\(key)", externalRevision: String(Int(n.seconds)), lastSyncedAt: Date())
            measurements.append(m)
        }

        let today = Calendar.current.startOfDay(for: Date())
        let stepPredicate = HKQuery.predicateForSamples(withStart: today, end: Date())
        let stepsQuery = HKStatisticsQueryDescriptor(predicate: .quantitySample(type: HKQuantityType(.stepCount), predicate: stepPredicate), options: .cumulativeSum)
        if let steps = try? await stepsQuery.result(for: store)?.sumQuantity()?.doubleValue(for: .count()) {
            let key = dayKey.string(from: today)
            var m = AmrDailyCore.Measurement(id: UUID(), kind: .steps, value: steps.rounded(), unit: "steps", at: today, source: .healthKit, sourceName: "Apple Health")
            m.external = ExternalSource(provider: .healthKit, externalID: "steps-\(key)", externalRevision: String(Int(steps)), lastSyncedAt: Date())
            measurements.append(m)
        }
        return ProviderBatch(kind: .health, workouts: logs, measurements: measurements, complete: false, window: window)
    }

    static func type(for a: HKWorkoutActivityType) -> TrainingType {
        switch a {
        case .traditionalStrengthTraining, .functionalStrengthTraining, .coreTraining, .crossTraining: return .gym
        case .kickboxing, .boxing, .martialArts: return .muayThai
        case .soccer: return .football
        case .running, .cycling, .walking, .rowing, .elliptical, .stairClimbing, .highIntensityIntervalTraining, .swimming: return .cardio
        case .flexibility, .yoga, .pilates, .mindAndBody, .cooldown: return .mobility
        default: return .custom
        }
    }

    static func title(for a: HKWorkoutActivityType) -> String {
        let t = type(for: a)
        return t == .custom ? "Workout" : t.title
    }
}

/// WHOOP needs a confidential client (client secret) for token exchange. It stays off until a token
/// service is configured; see backend/whoop-token-proxy/README.md. No secret ever ships in the app.
struct WhoopProvider: SourceProvider {
    var kind: ConnectionKind { .whoop }
    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch { throw ProviderFailure.needsBackend }
}
