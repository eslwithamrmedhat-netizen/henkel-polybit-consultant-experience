import Foundation

/// A single record's before/after state inside an undoable batch.
public struct RecordChange: Codable, Hashable, Sendable {
    public var collection: String
    public var recordID: String
    public var before: Data?
    public var after: Data?
}

public struct UndoBatch: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var label: String
    public var at: Date
    public var changes: [RecordChange]
    public var summary: String { "\(label) · \(changes.count) change\(changes.count == 1 ? "" : "s")" }
}

public struct UndoResult: Sendable, Equatable {
    public var reverted: Int
    /// Records changed again after the batch; left as they are and reported.
    public var conflicts: [String]
}

private let undoEncoder: JSONEncoder = {
    let e = JSONEncoder()
    e.outputFormatting = [.sortedKeys]
    return e
}()

/// Type-erased access to one collection of the snapshot for diff and revert.
struct SnapshotCollection {
    let name: String
    let diff: (Snapshot, Snapshot) -> [RecordChange]
    let revert: (inout Snapshot, RecordChange) -> Bool

    init<T: Codable & Identifiable & Equatable>(_ name: String, _ keyPath: WritableKeyPath<Snapshot, [T]>) {
        self.name = name
        self.diff = { old, new in
            let oldList = old[keyPath: keyPath], newList = new[keyPath: keyPath]
            if oldList == newList { return [] }
            var oldByID: [String: T] = [:]
            for item in oldList { oldByID["\(item.id)"] = item }
            var changes: [RecordChange] = []
            var seen = Set<String>()
            for item in newList {
                let key = "\(item.id)"
                seen.insert(key)
                if let previous = oldByID[key] {
                    if previous != item {
                        changes.append(RecordChange(collection: name, recordID: key,
                                                    before: try? undoEncoder.encode(previous), after: try? undoEncoder.encode(item)))
                    }
                } else {
                    changes.append(RecordChange(collection: name, recordID: key, before: nil, after: try? undoEncoder.encode(item)))
                }
            }
            for (key, item) in oldByID where !seen.contains(key) {
                changes.append(RecordChange(collection: name, recordID: key, before: try? undoEncoder.encode(item), after: nil))
            }
            return changes
        }
        self.revert = { snapshot, change in
            var list = snapshot[keyPath: keyPath]
            let index = list.firstIndex { "\($0.id)" == change.recordID }
            // Only revert when the record still matches what this batch wrote.
            let current = index.flatMap { try? undoEncoder.encode(list[$0]) }
            guard current == change.after else { return false }
            if let before = change.before, let value = try? JSONDecoder().decode(T.self, from: before) {
                if let index { list[index] = value } else { list.append(value) }
            } else if let index {
                list.remove(at: index)
            }
            snapshot[keyPath: keyPath] = list
            return true
        }
    }
}

extension Snapshot {
    static var collections: [SnapshotCollection] {
        [
            SnapshotCollection("captures", \.captures), SnapshotCollection("ideas", \.ideas),
            SnapshotCollection("notes", \.notes), SnapshotCollection("decisions", \.decisions),
            SnapshotCollection("tasks", \.tasks), SnapshotCollection("reminders", \.reminders),
            SnapshotCollection("blocks", \.blocks), SnapshotCollection("meetings", \.meetings),
            SnapshotCollection("experiments", \.experiments), SnapshotCollection("templates", \.templates),
            SnapshotCollection("weeklyPlan", \.weeklyPlan), SnapshotCollection("sessions", \.sessions),
            SnapshotCollection("workoutLogs", \.workoutLogs), SnapshotCollection("measurements", \.measurements),
            SnapshotCollection("expenses", \.expenses), SnapshotCollection("budgets", \.budgets),
            SnapshotCollection("bills", \.bills), SnapshotCollection("savingsGoals", \.savingsGoals),
            SnapshotCollection("projects", \.projects), SnapshotCollection("accounts", \.accounts),
            SnapshotCollection("workEvents", \.workEvents), SnapshotCollection("opportunities", \.opportunities),
            SnapshotCollection("achievements", \.achievements), SnapshotCollection("lifeItems", \.lifeItems),
            SnapshotCollection("timers", \.timers), SnapshotCollection("dayCloses", \.dayCloses),
            SnapshotCollection("automation", \.automation)
        ]
    }

    /// Record-level changes from `old` to `self`.
    public func changes(since old: Snapshot) -> [RecordChange] {
        Snapshot.collections.flatMap { $0.diff(old, self) }
    }

    /// Reverts the changes of one batch where the records still match the batch's result.
    public mutating func revert(_ batch: UndoBatch) -> UndoResult {
        let table = Dictionary(uniqueKeysWithValues: Snapshot.collections.map { ($0.name, $0) })
        var reverted = 0
        var conflicts: [String] = []
        for change in batch.changes.reversed() {
            guard let collection = table[change.collection] else { continue }
            if collection.revert(&self, change) { reverted += 1 } else { conflicts.append("\(change.collection):\(change.recordID)") }
        }
        return UndoResult(reverted: reverted, conflicts: conflicts)
    }
}
