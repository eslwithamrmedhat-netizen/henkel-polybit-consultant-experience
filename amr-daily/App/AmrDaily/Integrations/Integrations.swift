import Foundation
import Observation
import AmrDailyCore

/// Owns every adapter to Apple frameworks and outside services. Nothing here runs for the Demo profile.
@MainActor
@Observable
final class Integrations {
    let notifications = NotificationScheduler()
    let liveActivities = LiveActivityController()
    let eventKit = EventKitBridge()
    let health = HealthBridge()
    let travel = TravelEstimator()
    var notificationsAuthorized = false
    var travelMinutes: [UUID: Int] = [:]
    var refreshing = false

    func providers() -> [any SourceProvider] {
        var list: [any SourceProvider] = [CalendarProvider(bridge: eventKit), RemindersProvider(bridge: eventKit), health, WhoopProvider()]
        list.append(MailProvider(service: .graph))
        list.append(MailProvider(service: .gmail))
        return list
    }

    func refreshPermissionStatus(into model: AppModel) async {
        notificationsAuthorized = await notifications.isAuthorized()
        guard model.integrationsAllowed else { return }
        let statuses: [(ConnectionKind, ConnectionStatus)] = [
            (.calendar, EventKitBridge.status(for: .event)),
            (.reminders, EventKitBridge.status(for: .reminder)),
            (.notifications, notificationsAuthorized ? .connected : .notConnected),
            (.speech, SpeechDictation.authorizationStatus()),
            (.whoop, .needsBackend),
        ]
        model.perform("Connection status", undoable: false) { s, _ in
            for (kind, status) in statuses where s.connection(kind).status != status {
                // Keep a deliberate disconnect; only refresh live system states.
                if s.connection(kind).status == .disconnected { continue }
                s.updateConnection(kind) { $0.status = status }
            }
        }
    }

    /// Connects a source after an explicit tap. Returns the resulting status.
    func connect(_ kind: ConnectionKind, model: AppModel) async {
        guard model.integrationsAllowed else { model.show("Demo profile: connections are simulated only"); return }
        var status: ConnectionStatus
        switch kind {
        case .calendar: status = await eventKit.requestCalendar()
        case .reminders: status = await eventKit.requestReminders()
        case .health: status = await health.request()
        case .notifications:
            notificationsAuthorized = await notifications.requestAuthorization()
            status = notificationsAuthorized ? .connected : .denied
        case .speech: status = await SpeechDictation.requestAuthorization()
        case .location: status = await travel.requestAuthorization()
        case .whoop: status = .needsBackend
        case .outlookMail, .gmail:
            let service: MailService = kind == .gmail ? .gmail : .graph
            guard service.isConfigured else { status = .needsBackend; break }
            do { try await OAuthPKCE.shared.authorize(service); status = .connected }
            catch { status = .error }
        case .shareExtension: status = .connected
        }
        let final = status
        model.perform("Connect \(kind.title)", undoable: false) { s, _ in s.enableSource(kind, status: final) }
        if final == .connected && [.calendar, .reminders, .health, .outlookMail, .gmail].contains(kind) { await refreshAll(model: model) }
    }

    func disconnect(_ kind: ConnectionKind, removeImported: Bool, model: AppModel) {
        if kind == .outlookMail { Keychain.delete(MailService.graph.keychainAccount) }
        if kind == .gmail { Keychain.delete(MailService.gmail.keychainAccount) }
        model.perform("Disconnect \(kind.title)", toast: "\(kind.title) disconnected") { s, env in s.disconnectSource(kind, removeImported: removeImported, env: env) }
    }

    /// A29: refresh every enabled source concurrently; a failing source keeps its last good data.
    func refreshAll(model: AppModel) async {
        guard model.integrationsAllowed, !refreshing else { return }
        refreshing = true
        defer { refreshing = false }
        let s = model.snapshot
        let enabled = Set(ConnectionKind.allCases.filter { s.connection($0).enabled && s.connection($0).status == .connected })
        var since: [ConnectionKind: Date] = [:]
        for k in enabled { since[k] = s.connection(k).lastSuccessfulRefresh }
        let now = model.clock.now
        let window = TimeSpan(start: model.ctx.adding(days: -14, to: model.ctx.startOfDay(now)), end: model.ctx.adding(days: 21, to: now))
        let results = await RefreshAll.fetch(providers(), enabled: enabled, since: since, window: window)
        guard !results.isEmpty else { return }
        var batches: [ProviderBatch] = []
        var failures: [ConnectionKind: ProviderFailure] = [:]
        for (k, r) in results {
            switch r { case .success(let b): batches.append(b); case .failure(let f): failures[k] = f }
        }
        let healthBatch = batches.first { $0.kind == .health }
        let inputs = AutomationInputs(unavailable: [], osMajorVersion: ProcessInfo.processInfo.operatingSystemVersion.majorVersion,
                                      importedWorkouts: healthBatch?.workouts ?? [], importedMeasurements: healthBatch?.measurements ?? [],
                                      providerBatches: batches.filter { $0.kind != .health }, providerFailures: failures)
        let day = model.ctx.localDate(of: now).iso
        model.runAutomation("A29", origin: .system, occurrence: "A29:\(Int(now.timeIntervalSince1970))", inputs: inputs, present: false)
        if healthBatch != nil {
            let r = model.runAutomation("A24", origin: .system, occurrence: "A24:\(day):\(Int(now.timeIntervalSince1970 / 900))", inputs: inputs, present: false)
            if case .offered(.reconcile(let o), _) = r, o.needsReview > 0 { model.show("\(o.needsReview) imported workout needs a quick review in Training") }
        }
        if !failures.isEmpty { model.show("Some sources couldn't refresh. Their last data stays on this iPhone.") }
        await updateTravel(model: model)
    }

    func updateTravel(model: AppModel) async {
        guard model.integrationsAllowed, model.snapshot.connection(.location).status == .connected,
              let next = model.planner.nextCommitment(after: model.clock.now),
              let block = model.snapshot.block(next.ref.id), let place = block.location, !place.isEmpty else { return }
        if let minutes = await travel.minutes(to: place) { travelMinutes[block.id] = minutes }
    }
}
