import Foundation
import Capacitor
import HealthKit

/// Read-only Apple Health bridge for LOCK IN.
/// Garmin Connect (Instinct) and WHOOP both write into Apple Health; this reads it back as daily summaries.
@objc(LockInHealthPlugin)
public class LockInHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LockInHealthPlugin"
    public let jsName = "LockInHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getDailySummary", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()

    private var readTypes: Set<HKObjectType> {
        var types = Set<HKObjectType>()
        let ids: [HKQuantityTypeIdentifier] = [.restingHeartRate, .heartRateVariabilitySDNN, .bodyMass, .respiratoryRate]
        for id in ids {
            if let t = HKObjectType.quantityType(forIdentifier: id) { types.insert(t) }
        }
        if let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) { types.insert(sleep) }
        types.insert(HKObjectType.workoutType())
        return types
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable()])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject("Apple Health is not available on this device.")
            return
        }
        store.requestAuthorization(toShare: nil, read: readTypes) { success, error in
            if let error = error {
                call.reject(error.localizedDescription)
                return
            }
            // HealthKit never reveals whether read access was granted; data simply comes back empty if not.
            call.resolve(["requested": success])
        }
    }

    @objc func getDailySummary(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject("Apple Health is not available on this device.")
            return
        }
        let days = max(1, min(call.getInt("days") ?? 7, 60))
        let cal = Calendar.current
        let todayStart = cal.startOfDay(for: Date())
        guard let first = cal.date(byAdding: .day, value: -(days - 1), to: todayStart),
              let sleepFrom = cal.date(byAdding: .hour, value: -12, to: first) else {
            call.reject("Could not compute the date range.")
            return
        }

        let group = DispatchGroup()
        let lock = NSLock()
        var rhr: [HKQuantitySample] = []
        var hrv: [HKQuantitySample] = []
        var mass: [HKQuantitySample] = []
        var resp: [HKQuantitySample] = []
        var sleep: [HKCategorySample] = []
        var workouts: [HKWorkout] = []

        func fetch(_ type: HKSampleType, from: Date, _ assign: @escaping ([HKSample]) -> Void) {
            group.enter()
            let predicate = HKQuery.predicateForSamples(withStart: from, end: Date(), options: [])
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, _ in
                lock.lock()
                assign(samples ?? [])
                lock.unlock()
                group.leave()
            }
            store.execute(query)
        }

        if let t = HKObjectType.quantityType(forIdentifier: .restingHeartRate) {
            fetch(t, from: first) { samples in rhr = samples.compactMap { sample in sample as? HKQuantitySample } }
        }
        if let t = HKObjectType.quantityType(forIdentifier: .heartRateVariabilitySDNN) {
            fetch(t, from: first) { samples in hrv = samples.compactMap { sample in sample as? HKQuantitySample } }
        }
        if let t = HKObjectType.quantityType(forIdentifier: .bodyMass) {
            fetch(t, from: first) { samples in mass = samples.compactMap { sample in sample as? HKQuantitySample } }
        }
        if let t = HKObjectType.quantityType(forIdentifier: .respiratoryRate) {
            fetch(t, from: sleepFrom) { samples in resp = samples.compactMap { sample in sample as? HKQuantitySample } }
        }
        if let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            fetch(t, from: sleepFrom) { samples in sleep = samples.compactMap { sample in sample as? HKCategorySample } }
        }
        fetch(HKObjectType.workoutType(), from: first) { samples in workouts = samples.compactMap { sample in sample as? HKWorkout } }

        group.notify(queue: .global(qos: .userInitiated)) {
            let fmt = DateFormatter()
            fmt.calendar = cal
            fmt.locale = Locale(identifier: "en_US_POSIX")
            fmt.timeZone = cal.timeZone
            fmt.dateFormat = "yyyy-MM-dd"
            let iso = ISO8601DateFormatter()

            let bpm = HKUnit.count().unitDivided(by: HKUnit.minute())
            let ms = HKUnit.secondUnit(with: .milli)
            let kg = HKUnit.gramUnit(with: .kilo)

            func avg(_ xs: [Double]) -> Double? { xs.isEmpty ? nil : xs.reduce(0, +) / Double(xs.count) }
            func sources(_ xs: [HKSample]) -> [String] { Array(Set(xs.map { $0.sourceRevision.source.name })).sorted() }

            // Asleep values: asleepUnspecified=1, asleepCore=3, asleepDeep=4, asleepREM=5 (raw values; iOS 14-safe).
            let asleepValues: Set<Int> = [1, 3, 4, 5]

            var out: [[String: Any]] = []
            for i in 0..<days {
                guard let dayStart = cal.date(byAdding: .day, value: i, to: first),
                      let dayEnd = cal.date(byAdding: .day, value: 1, to: dayStart),
                      let nightFrom = cal.date(byAdding: .hour, value: -12, to: dayStart),
                      let nightTo = cal.date(byAdding: .hour, value: 12, to: dayStart) else { continue }
                var day: [String: Any] = ["date": fmt.string(from: dayStart)]

                let dRhr = rhr.filter { $0.startDate >= dayStart && $0.startDate < dayEnd }
                if let v = avg(dRhr.map { $0.quantity.doubleValue(for: bpm) }) {
                    day["restingHR"] = v
                    day["restingHRSources"] = sources(dRhr)
                }
                let dHrv = hrv.filter { $0.startDate >= dayStart && $0.startDate < dayEnd }
                if let v = avg(dHrv.map { $0.quantity.doubleValue(for: ms) }) {
                    day["hrvSDNN"] = v
                    day["hrvSources"] = sources(dHrv)
                }
                if let last = mass.last(where: { $0.startDate >= dayStart && $0.startDate < dayEnd }) {
                    day["bodyMassKg"] = last.quantity.doubleValue(for: kg)
                }
                let dResp = resp.filter { $0.startDate >= nightFrom && $0.startDate < nightTo }
                if let v = avg(dResp.map { $0.quantity.doubleValue(for: bpm) }) { day["respiratoryRate"] = v }

                // Sleep ending this morning (noon→noon window). Pick the single source with the most
                // sleep so Garmin + WHOOP + iPhone are never double-counted.
                let night = sleep.filter { $0.endDate > nightFrom && $0.endDate <= nightTo && asleepValues.contains($0.value) }
                var bySource: [String: [HKCategorySample]] = [:]
                for s in night { bySource[s.sourceRevision.source.name, default: []].append(s) }
                var best: (String, Double, [HKCategorySample])? = nil
                for (name, samples) in bySource {
                    let merged = Self.mergedSeconds(samples)
                    if best == nil || merged > best!.1 { best = (name, merged, samples) }
                }
                if let chosen = best, chosen.1 > 0 {
                    let name = chosen.0
                    let seconds = chosen.1
                    let samples = chosen.2
                    day["sleepHours"] = seconds / 3600
                    day["sleepSource"] = name
                    var stages: [String: Double] = [:]
                    for s in samples {
                        let key = s.value == 3 ? "core" : s.value == 4 ? "deep" : s.value == 5 ? "rem" : "asleep"
                        stages[key, default: 0] += s.endDate.timeIntervalSince(s.startDate) / 60
                    }
                    day["sleepStagesMin"] = stages
                }

                let dWorkouts = workouts.filter { $0.startDate >= dayStart && $0.startDate < dayEnd }
                if !dWorkouts.isEmpty {
                    day["workouts"] = dWorkouts.map { w -> [String: Any] in
                        var o: [String: Any] = [
                            "start": iso.string(from: w.startDate),
                            "minutes": w.duration / 60,
                            "activityType": Int(w.workoutActivityType.rawValue),
                            "source": w.sourceRevision.source.name
                        ]
                        if let kcal = w.totalEnergyBurned?.doubleValue(for: .kilocalorie()) { o["kcal"] = kcal }
                        return o
                    }
                }
                out.append(day)
            }
            call.resolve(["days": out])
        }
    }

    /// Total covered seconds of possibly overlapping intervals.
    static func mergedSeconds(_ samples: [HKCategorySample]) -> Double {
        let sorted = samples.map { ($0.startDate, $0.endDate) }.sorted { $0.0 < $1.0 }
        var total: Double = 0
        var cur: (Date, Date)? = nil
        for iv in sorted {
            if let c = cur, iv.0 <= c.1 {
                cur = (c.0, max(c.1, iv.1))
            } else {
                if let c = cur { total += c.1.timeIntervalSince(c.0) }
                cur = iv
            }
        }
        if let c = cur { total += c.1.timeIntervalSince(c.0) }
        return total
    }
}
