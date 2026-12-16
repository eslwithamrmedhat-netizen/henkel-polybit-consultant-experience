import Foundation

/// Source of "now". Production uses `SystemClock`; tests and the Demo profile use `FixedClock`.
public protocol Clock: Sendable {
    var now: Date { get }
}

public struct SystemClock: Clock {
    public init() {}
    public var now: Date { Date() }
}

/// A clock that only moves when told to. Thread-safe.
public final class FixedClock: Clock, @unchecked Sendable {
    private let lock = NSLock()
    private var current: Date

    public init(_ date: Date) { current = date }

    public var now: Date {
        lock.lock(); defer { lock.unlock() }
        return current
    }

    public func set(_ date: Date) {
        lock.lock(); current = date; lock.unlock()
    }

    public func advance(minutes: Double) {
        lock.lock(); current = current.addingTimeInterval(minutes * 60); lock.unlock()
    }

    public func advance(seconds: Double) {
        lock.lock(); current = current.addingTimeInterval(seconds); lock.unlock()
    }
}

/// Generates identifiers. Injected so fixtures are reproducible.
public protocol IDGenerator: Sendable {
    func next() -> UUID
}

public struct RandomIDGenerator: IDGenerator {
    public init() {}
    public func next() -> UUID { UUID() }
}

/// Deterministic UUIDs for tests: 00000000-0000-0000-0000-000000000001, ...
public final class SequentialIDGenerator: IDGenerator, @unchecked Sendable {
    private let lock = NSLock()
    private var counter: UInt64
    public init(start: UInt64 = 1) { counter = start }
    public func next() -> UUID {
        lock.lock(); defer { lock.unlock() }
        let value = counter
        counter += 1
        let hex = String(format: "%012llx", value)
        return UUID(uuidString: "00000000-0000-4000-8000-\(hex)")!
    }
}
