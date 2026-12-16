import Foundation

public enum StoreError: Error, Equatable, Sendable {
    case unreadable(String)
    case newerSchema(Int)
    case demoIntoReal
    case profileMismatch
    case restoreRejected(String)
}

/// What happened when the store was opened. Shown in Settings → Diagnostics.
public struct LoadReport: Sendable, Equatable {
    public enum Origin: String, Sendable { case fresh, primary, previousGeneration, quarantinedAndFresh }
    public var origin: Origin
    public var migratedFrom: Int?
    public var quarantinedFile: String?
    public init(origin: Origin, migratedFrom: Int? = nil, quarantinedFile: String? = nil) {
        self.origin = origin; self.migratedFrom = migratedFrom; self.quarantinedFile = quarantinedFile
    }
}

public protocol SnapshotPersistence: Sendable {
    func load() throws -> (Snapshot, LoadReport)?
    func save(_ snapshot: Snapshot) throws
}

/// JSON file persistence with atomic replacement and one previous generation kept for recovery.
/// An unreadable file is moved aside, never deleted.
public struct FileSnapshotPersistence: SnapshotPersistence {
    public let directory: URL
    public var primaryURL: URL { directory.appendingPathComponent("store.json") }
    public var previousURL: URL { directory.appendingPathComponent("store.previous.json") }

    public init(directory: URL) { self.directory = directory }

    public func load() throws -> (Snapshot, LoadReport)? {
        let fm = FileManager.default
        guard fm.fileExists(atPath: primaryURL.path) || fm.fileExists(atPath: previousURL.path) else { return nil }
        if let data = try? Data(contentsOf: primaryURL) {
            do {
                let (snapshot, migrated) = try SnapshotCodec.decode(data)
                return (snapshot, LoadReport(origin: .primary, migratedFrom: migrated, quarantinedFile: nil))
            } catch StoreError.newerSchema(let v) {
                throw StoreError.newerSchema(v)
            } catch {
                // Fall through to the previous generation.
            }
        }
        var quarantined: String?
        if fm.fileExists(atPath: primaryURL.path) {
            let name = "store.unreadable-\(Int(Date().timeIntervalSince1970)).json"
            try? fm.moveItem(at: primaryURL, to: directory.appendingPathComponent(name))
            quarantined = name
        }
        if let data = try? Data(contentsOf: previousURL), let (snapshot, migrated) = try? SnapshotCodec.decode(data) {
            return (snapshot, LoadReport(origin: .previousGeneration, migratedFrom: migrated, quarantinedFile: quarantined))
        }
        throw StoreError.unreadable(quarantined ?? "store.json")
    }

    public func save(_ snapshot: Snapshot) throws {
        let fm = FileManager.default
        try fm.createDirectory(at: directory, withIntermediateDirectories: true)
        let data = try SnapshotCodec.encode(snapshot)
        if fm.fileExists(atPath: primaryURL.path) {
            try? fm.removeItem(at: previousURL)
            try? fm.copyItem(at: primaryURL, to: previousURL)
        }
        #if os(iOS)
        try data.write(to: primaryURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try data.write(to: primaryURL, options: [.atomic])
        #endif
    }
}

public enum SnapshotCodec {
    public static func encoder() -> JSONEncoder {
        let e = JSONEncoder()
        e.outputFormatting = [.sortedKeys]
        e.dateEncodingStrategy = .secondsSince1970
        return e
    }

    public static func decoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .secondsSince1970
        return d
    }

    public static func encode(_ snapshot: Snapshot) throws -> Data {
        var s = snapshot
        s.schemaVersion = Snapshot.currentSchemaVersion
        return try encoder().encode(s)
    }

    /// Decodes and migrates. Returns the original schema version when a migration ran.
    public static func decode(_ data: Data) throws -> (Snapshot, Int?) {
        guard var object = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw StoreError.unreadable("not an object")
        }
        let version = object["schemaVersion"] as? Int ?? 1
        if version > Snapshot.currentSchemaVersion { throw StoreError.newerSchema(version) }
        if version < Snapshot.currentSchemaVersion {
            try SnapshotMigrator.migrate(&object, from: version)
        }
        let migrated = try JSONSerialization.data(withJSONObject: object)
        var snapshot = try decoder().decode(Snapshot.self, from: migrated)
        snapshot.schemaVersion = Snapshot.currentSchemaVersion
        return (snapshot, version < Snapshot.currentSchemaVersion ? version : nil)
    }
}

/// Forward-only, non-destructive schema migrations on the raw JSON object.
public enum SnapshotMigrator {
    public static func migrate(_ object: inout [String: Any], from version: Int) throws {
        var v = version
        while v < Snapshot.currentSchemaVersion {
            switch v {
            case 1:
                // v1 (pre-release) stored calendar blocks under "timeBlocks" and had no day closes.
                if object["blocks"] == nil, let legacy = object["timeBlocks"] {
                    object["blocks"] = legacy
                    object.removeValue(forKey: "timeBlocks")
                }
                if object["dayCloses"] == nil { object["dayCloses"] = [Any]() }
            default:
                break
            }
            v += 1
        }
        object["schemaVersion"] = Snapshot.currentSchemaVersion
    }
}

/// The single writer for one profile. Every change goes through `transaction`, which commits the
/// whole change or nothing, persists atomically and records a record-level undo batch.
public final class DataStore: @unchecked Sendable {
    private let lock = NSRecursiveLock()
    private var state: Snapshot
    private let persistence: SnapshotPersistence?
    private var undoBatches: [UndoBatch] = []
    private var observers: [UUID: @Sendable (Snapshot) -> Void] = [:]
    public let clock: Clock
    public let ids: IDGenerator
    public private(set) var lastSaveError: String?
    public let loadReport: LoadReport

    public init(snapshot: Snapshot, persistence: SnapshotPersistence? = nil, clock: Clock = SystemClock(),
                ids: IDGenerator = RandomIDGenerator(), loadReport: LoadReport = LoadReport(origin: .fresh)) {
        self.state = snapshot
        self.persistence = persistence
        self.clock = clock
        self.ids = ids
        self.loadReport = loadReport
    }

    /// Opens (or creates) the store in `directory`. Never resets an existing store destructively.
    public static func open(directory: URL, kind: ProfileKind = .real, clock: Clock = SystemClock(),
                            ids: IDGenerator = RandomIDGenerator()) throws -> DataStore {
        let persistence = FileSnapshotPersistence(directory: directory)
        if let (snapshot, report) = try persistence.load() {
            return DataStore(snapshot: snapshot, persistence: persistence, clock: clock, ids: ids, loadReport: report)
        }
        let fresh = Snapshot(profileID: ids.next(), kind: kind, createdAt: clock.now)
        let store = DataStore(snapshot: fresh, persistence: persistence, clock: clock, ids: ids, loadReport: LoadReport(origin: .fresh))
        try persistence.save(fresh)
        return store
    }

    public var snapshot: Snapshot {
        lock.lock(); defer { lock.unlock() }
        return state
    }

    public var undoHistory: [UndoBatch] {
        lock.lock(); defer { lock.unlock() }
        return undoBatches
    }

    @discardableResult
    public func observe(_ body: @escaping @Sendable (Snapshot) -> Void) -> UUID {
        lock.lock(); defer { lock.unlock() }
        let id = UUID()
        observers[id] = body
        return id
    }

    public func removeObserver(_ id: UUID) {
        lock.lock(); observers[id] = nil; lock.unlock()
    }

    /// Applies `body` to a copy; commits only if it returns without throwing.
    @discardableResult
    public func transaction<R>(_ label: String, undoable: Bool = true, _ body: (inout Snapshot) throws -> R) rethrows -> (result: R, batch: UndoBatch?) {
        lock.lock()
        var working = state
        let result: R
        do {
            result = try body(&working)
        } catch {
            lock.unlock()
            throw error
        }
        let before = state
        state = working
        var batch: UndoBatch?
        if undoable {
            let changes = working.changes(since: before)
            if !changes.isEmpty {
                let b = UndoBatch(id: ids.next(), label: label, at: clock.now, changes: changes)
                undoBatches.append(b)
                if undoBatches.count > 60 { undoBatches.removeFirst(undoBatches.count - 60) }
                batch = b
            }
        }
        persistLocked()
        let snapshotCopy = state
        let currentObservers = Array(observers.values)
        lock.unlock()
        for o in currentObservers { o(snapshotCopy) }
        return (result, batch)
    }

    /// Reverts one batch. Records changed afterwards are left as they are and reported.
    @discardableResult
    public func undo(_ batchID: UUID) -> UndoResult? {
        lock.lock()
        guard let index = undoBatches.firstIndex(where: { $0.id == batchID }) else { lock.unlock(); return nil }
        let batch = undoBatches.remove(at: index)
        var working = state
        let result = working.revert(batch)
        state = working
        persistLocked()
        let snapshotCopy = state
        let currentObservers = Array(observers.values)
        lock.unlock()
        for o in currentObservers { o(snapshotCopy) }
        return result
    }

    @discardableResult
    public func undoLast() -> UndoResult? {
        guard let last = undoHistory.last else { return nil }
        return undo(last.id)
    }

    /// Replaces the entire snapshot (restore, profile reset). Not undoable through batches.
    public func replace(with snapshot: Snapshot) {
        lock.lock()
        state = snapshot
        undoBatches.removeAll()
        persistLocked()
        let copy = state
        let currentObservers = Array(observers.values)
        lock.unlock()
        for o in currentObservers { o(copy) }
    }

    private func persistLocked() {
        guard let persistence else { return }
        do {
            try persistence.save(state)
            lastSaveError = nil
        } catch {
            lastSaveError = String(describing: error)
        }
    }
}
