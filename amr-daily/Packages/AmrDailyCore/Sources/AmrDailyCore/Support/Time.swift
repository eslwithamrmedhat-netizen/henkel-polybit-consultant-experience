import Foundation

/// A calendar date with no time and no time zone ("date-only"). Never shifts when travelling.
public struct LocalDate: Codable, Hashable, Comparable, Sendable, CustomStringConvertible {
    public var year: Int
    public var month: Int
    public var day: Int

    public init(year: Int, month: Int, day: Int) {
        self.year = year; self.month = month; self.day = day
    }

    /// Parses "2026-12-16".
    public init?(iso: String) {
        let parts = iso.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        self.init(year: parts[0], month: parts[1], day: parts[2])
    }

    public var iso: String { String(format: "%04d-%02d-%02d", year, month, day) }
    public var description: String { iso }

    public static func < (a: LocalDate, b: LocalDate) -> Bool {
        (a.year, a.month, a.day) < (b.year, b.month, b.day)
    }
}

/// A wall-clock time with no date and no zone ("floating"), e.g. a routine at 19:00 wherever I am.
public struct LocalTime: Codable, Hashable, Comparable, Sendable, CustomStringConvertible {
    public var hour: Int
    public var minute: Int

    public init(hour: Int, minute: Int = 0) {
        self.hour = hour; self.minute = minute
    }

    public init?(hhmm: String) {
        let parts = hhmm.split(separator: ":").compactMap { Int($0) }
        guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { return nil }
        self.init(hour: parts[0], minute: parts[1])
    }

    public var minutesFromMidnight: Int { hour * 60 + minute }
    public var hhmm: String { String(format: "%02d:%02d", hour, minute) }
    public var description: String { hhmm }

    public static func < (a: LocalTime, b: LocalTime) -> Bool { a.minutesFromMidnight < b.minutesFromMidnight }

    public func adding(minutes: Int) -> LocalTime {
        let total = ((minutesFromMidnight + minutes) % 1440 + 1440) % 1440
        return LocalTime(hour: total / 60, minute: total % 60)
    }
}

/// Calendar arithmetic in one explicit time zone. Every engine receives one of these instead of
/// reading the device zone, so Dubai home time and local travel time stay distinct.
public struct TimeContext: Sendable, Hashable {
    public let timeZone: TimeZone
    public let calendar: Calendar

    public init(timeZone: TimeZone, firstWeekday: Int = 2) {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = timeZone
        cal.firstWeekday = firstWeekday
        cal.minimumDaysInFirstWeek = 1
        cal.locale = Locale(identifier: "en_US_POSIX")
        self.timeZone = timeZone
        self.calendar = cal
    }

    public init(timeZoneID: String, firstWeekday: Int = 2) {
        self.init(timeZone: TimeZone(identifier: timeZoneID) ?? .current, firstWeekday: firstWeekday)
    }

    public static let dubaiID = "Asia/Dubai"
    public static var dubai: TimeContext { TimeContext(timeZoneID: dubaiID) }

    public var timeZoneID: String { timeZone.identifier }

    public func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 0, _ minute: Int = 0) -> Date {
        var c = DateComponents()
        c.year = year; c.month = month; c.day = day; c.hour = hour; c.minute = minute; c.second = 0
        c.timeZone = timeZone
        return calendar.date(from: c)!
    }

    public func instant(on date: LocalDate, at time: LocalTime) -> Date {
        self.date(date.year, date.month, date.day, time.hour, time.minute)
    }

    public func localDate(of date: Date) -> LocalDate {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return LocalDate(year: c.year!, month: c.month!, day: c.day!)
    }

    public func localTime(of date: Date) -> LocalTime {
        let c = calendar.dateComponents([.hour, .minute], from: date)
        return LocalTime(hour: c.hour!, minute: c.minute!)
    }

    public func startOfDay(_ date: Date) -> Date { calendar.startOfDay(for: date) }

    public func startOfDay(_ date: LocalDate) -> Date { instant(on: date, at: LocalTime(hour: 0)) }

    public func dayInterval(_ date: LocalDate) -> TimeSpan {
        let start = startOfDay(date)
        let end = calendar.date(byAdding: .day, value: 1, to: start)!
        return TimeSpan(start: start, end: end)
    }

    public func adding(days: Int, to date: LocalDate) -> LocalDate {
        let start = startOfDay(date)
        let shifted = calendar.date(byAdding: .day, value: days, to: start)!
        return localDate(of: shifted)
    }

    public func adding(days: Int, to date: Date) -> Date {
        calendar.date(byAdding: .day, value: days, to: date)!
    }

    /// 1 = Sunday ... 7 = Saturday (Gregorian convention).
    public func weekday(of date: LocalDate) -> Int {
        calendar.component(.weekday, from: startOfDay(date))
    }

    public func weekday(of date: Date) -> Int { calendar.component(.weekday, from: date) }

    /// The week containing `date`, starting on the calendar's first weekday, exclusive end.
    public func weekInterval(containing date: Date) -> TimeSpan {
        let interval = calendar.dateInterval(of: .weekOfYear, for: date)!
        return TimeSpan(start: interval.start, end: interval.end)
    }

    public func monthInterval(containing date: Date) -> TimeSpan {
        let interval = calendar.dateInterval(of: .month, for: date)!
        return TimeSpan(start: interval.start, end: interval.end)
    }

    /// Next date on or after `from` with the given weekday (1...7).
    public func next(weekday: Int, onOrAfter from: LocalDate) -> LocalDate {
        var d = from
        for _ in 0..<7 {
            if self.weekday(of: d) == weekday { return d }
            d = adding(days: 1, to: d)
        }
        return d
    }

    public func minutes(from a: Date, to b: Date) -> Int { Int((b.timeIntervalSince(a) / 60).rounded(.down)) }

    public func hhmm(_ date: Date) -> String { localTime(of: date).hhmm }
}

/// A half-open interval `[start, end)` between two instants. The end is exclusive so adjacent
/// blocks (09:00–09:30, 09:30–10:00) never overlap.
public struct TimeSpan: Codable, Hashable, Sendable, Comparable {
    public var start: Date
    public var end: Date

    public init(start: Date, end: Date) {
        self.start = start
        self.end = max(start, end)
    }

    public init(start: Date, minutes: Int) {
        self.init(start: start, end: start.addingTimeInterval(Double(minutes) * 60))
    }

    public var duration: TimeInterval { end.timeIntervalSince(start) }
    public var minutes: Int { Int((duration / 60).rounded()) }
    public var isEmpty: Bool { end <= start }

    public func contains(_ date: Date) -> Bool { date >= start && date < end }

    public func overlaps(_ other: TimeSpan) -> Bool { start < other.end && other.start < end }

    public func intersection(_ other: TimeSpan) -> TimeSpan? {
        let s = max(start, other.start), e = min(end, other.end)
        return s < e ? TimeSpan(start: s, end: e) : nil
    }

    public func overlapMinutes(_ other: TimeSpan) -> Int { intersection(other)?.minutes ?? 0 }

    public func shifted(minutes: Int) -> TimeSpan {
        TimeSpan(start: start.addingTimeInterval(Double(minutes) * 60), end: end.addingTimeInterval(Double(minutes) * 60))
    }

    public func clamped(to bounds: TimeSpan) -> TimeSpan? { intersection(bounds) }

    public static func < (a: TimeSpan, b: TimeSpan) -> Bool { (a.start, a.end) < (b.start, b.end) }
}

public enum Intervals {
    /// Merges overlapping or touching spans. Used before every subtraction or total so the same
    /// minute is never counted twice.
    public static func union(_ spans: [TimeSpan]) -> [TimeSpan] {
        let sorted = spans.filter { !$0.isEmpty }.sorted()
        var result: [TimeSpan] = []
        for span in sorted {
            if var last = result.last, span.start <= last.end {
                last.end = max(last.end, span.end)
                result[result.count - 1] = last
            } else {
                result.append(span)
            }
        }
        return result
    }

    /// `window` minus the union of `busy`.
    public static func subtract(_ busy: [TimeSpan], from window: TimeSpan) -> [TimeSpan] {
        var free: [TimeSpan] = []
        var cursor = window.start
        for b in union(busy) {
            if b.end <= window.start { continue }
            if b.start >= window.end { break }
            if b.start > cursor { free.append(TimeSpan(start: cursor, end: min(b.start, window.end))) }
            cursor = max(cursor, b.end)
            if cursor >= window.end { break }
        }
        if cursor < window.end { free.append(TimeSpan(start: cursor, end: window.end)) }
        return free.filter { !$0.isEmpty }
    }

    /// Total minutes covered by `spans`, never double-counting overlaps.
    public static func totalMinutes(_ spans: [TimeSpan]) -> Int {
        union(spans).reduce(0) { $0 + $1.minutes }
    }
}
