import EventKit
import Foundation
import AmrDailyCore

final class EventKitBridge: @unchecked Sendable {
    let store = EKEventStore()

    static func status(for type: EKEntityType) -> ConnectionStatus {
        switch EKEventStore.authorizationStatus(for: type) {
        case .fullAccess: return .connected
        case .writeOnly: return .needsPermission
        case .denied: return .denied
        case .restricted: return .restricted
        case .notDetermined: return .notConnected
        default: return .connected
        }
    }

    func requestCalendar() async -> ConnectionStatus {
        do { return try await store.requestFullAccessToEvents() ? .connected : .denied } catch { return .error }
    }

    func requestReminders() async -> ConnectionStatus {
        do { return try await store.requestFullAccessToReminders() ? .connected : .denied } catch { return .error }
    }

    /// Writes one event to the default calendar. Called only from an explicit "Add to Calendar" tap.
    func addEvent(title: String, start: Date, end: Date, location: String?) throws -> String {
        guard EKEventStore.authorizationStatus(for: .event) == .fullAccess, let cal = store.defaultCalendarForNewEvents else { throw ProviderFailure.denied }
        let e = EKEvent(eventStore: store)
        e.title = title; e.startDate = start; e.endDate = end; e.location = location; e.calendar = cal
        try store.save(e, span: .thisEvent, commit: true)
        return e.eventIdentifier ?? ""
    }
}

struct CalendarProvider: SourceProvider {
    let bridge: EventKitBridge
    var kind: ConnectionKind { .calendar }

    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .fullAccess: break
        case .restricted: throw ProviderFailure.restricted
        default: throw ProviderFailure.revoked
        }
        let predicate = bridge.store.predicateForEvents(withStart: window.start, end: window.end, calendars: nil)
        let iso = ISO8601DateFormatter()
        let events: [ExternalEvent] = bridge.store.events(matching: predicate).map { e in
            let calTitle = e.calendar?.title.lowercased() ?? ""
            let personal = ["personal", "family", "home", "birthdays", "holidays"].contains { calTitle.contains($0) }
            return ExternalEvent(externalID: e.eventIdentifier ?? e.calendarItemIdentifier, calendarID: e.calendar?.calendarIdentifier,
                                 title: e.title ?? "Event", start: e.startDate, end: e.endDate, isAllDay: e.isAllDay,
                                 location: e.location, revision: e.lastModifiedDate.map { iso.string(from: $0) },
                                 occurrenceStart: e.occurrenceDate ?? e.startDate, isWork: !personal, link: nil)
        }
        return ProviderBatch(kind: .calendar, events: events, complete: true, window: window)
    }
}

struct RemindersProvider: SourceProvider {
    let bridge: EventKitBridge
    var kind: ConnectionKind { .reminders }

    func fetch(since: Date?, window: TimeSpan) async throws -> ProviderBatch {
        guard EKEventStore.authorizationStatus(for: .reminder) == .fullAccess else { throw ProviderFailure.revoked }
        let predicate = bridge.store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: window.end, calendars: nil)
        let items: [ExternalReminder] = await withCheckedContinuation { cont in
            bridge.store.fetchReminders(matching: predicate) { reminders in
                let iso = ISO8601DateFormatter()
                let mapped = (reminders ?? []).map { r in
                    ExternalReminder(externalID: r.calendarItemIdentifier, title: r.title ?? "Reminder",
                                     due: r.dueDateComponents.flatMap { Calendar.current.date(from: $0) }, hasAlarm: !(r.alarms ?? []).isEmpty,
                                     completed: r.isCompleted, revision: r.lastModifiedDate.map { iso.string(from: $0) })
                }
                cont.resume(returning: mapped)
            }
        }
        return ProviderBatch(kind: .reminders, reminders: items, complete: true, window: window)
    }
}
