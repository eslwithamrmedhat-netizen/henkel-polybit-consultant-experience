import SwiftUI
import Observation
import WidgetKit
import AmrDailyCore

/// Demo clock: starts at the frozen acceptance time and then advances in real time, so timers still run.
struct OffsetClock: AmrDailyCore.Clock {
    let base: Date
    let launched: Date
    var now: Date { base.addingTimeInterval(Date().timeIntervalSince(launched)) }
}

enum Tab: String, CaseIterable, Identifiable {
    case today, ideas, training, review
    var id: String { rawValue }
    var title: LocalizedStringKey {
        switch self { case .today: "Today"; case .ideas: "Ideas"; case .training: "Training"; case .review: "Review" }
    }
    var symbol: String {
        switch self { case .today: "calendar"; case .ideas: "lightbulb"; case .training: "dumbbell"; case .review: "chart.bar" }
    }
}

enum Push: Hashable {
    case task(UUID), meeting(UUID), idea(UUID), experiment(UUID)
    case week, money, career, weeklyReport, settings, automationCenter, automation(String), connections
    case layout, notifications, privacy, profiles, dataExport, timePlaces, lifeItem(UUID), search, carPlay
}

/// Wraps a non-Hashable engine offer so it can drive a sheet.
final class OfferBox: Identifiable {
    let id = UUID()
    let ruleID: String
    let offer: AutomationOffer
    init(ruleID: String, offer: AutomationOffer) { self.ruleID = ruleID; self.offer = offer }
}

enum Sheet: Identifiable {
    case capture
    case reviewCapture(UUID)
    case schedulePreview(ProposedCommitment?)
    case closeDay
    case askMyDay
    case replan
    case logger(UUID)
    case adjustWorkout(UUID)
    case offer(OfferBox)
    case logExpense
    case debrief(UUID?)
    case newExperiment([UUID])

    var id: String {
        switch self {
        case .capture: "capture"
        case .reviewCapture(let id): "review-\(id)"
        case .schedulePreview: "preview"
        case .closeDay: "close"
        case .askMyDay: "ask"
        case .replan: "replan"
        case .logger(let id): "logger-\(id)"
        case .adjustWorkout(let id): "adjust-\(id)"
        case .offer(let box): "offer-\(box.id)"
        case .logExpense: "expense"
        case .debrief(let id): "debrief-\(id?.uuidString ?? "-")"
        case .newExperiment(let ids): "exp-\(ids.map(\.uuidString).joined())"
        }
    }
}

struct Toast: Identifiable, Equatable {
    let id = UUID()
    var message: String
    var undoBatchID: UUID?
}

@MainActor
@Observable
final class AppModel {
    static let shared = AppModel()

    // Launch configuration
    let uiTesting: Bool
    let frozenClock: Bool

    // Store
    private(set) var store: DataStore
    private(set) var snapshot: Snapshot
    private(set) var profile: ProfileKind
    private(set) var clock: AmrDailyCore.Clock
    let ids: IDGenerator = RandomIDGenerator()
    var storeNotice: String?

    // Navigation
    var tab: Tab = .today
    var paths: [Tab: NavigationPath] = [:]
    var sheet: Sheet?
    var toast: Toast?
    var captureDraft: String = UserDefaults.standard.string(forKey: "captureDraft") ?? "" {
        didSet { UserDefaults.standard.set(captureDraft, forKey: "captureDraft") }
    }
    var captureKind: ProposalKind = .idea
    /// Set by "Capture by voice" so the capture sheet starts listening when it opens.
    var captureStartsDictation = false

    /// Bumped every 20 seconds so time-based views refresh.
    var tick: Int = 0

    let integrations = Integrations()

    private init() {
        let args = ProcessInfo.processInfo.arguments
        uiTesting = args.contains("-uiTestDemo")
        frozenClock = args.contains("-frozenClock") || uiTesting
        let kind: ProfileKind = (uiTesting || UserDefaults.standard.string(forKey: "profile") == ProfileKind.demo.rawValue) ? .demo : .real
        profile = kind
        let (store, clock, notice) = AppModel.openStore(kind, frozen: args.contains("-frozenClock") || args.contains("-uiTestDemo"), reset: args.contains("-uiTestDemo"))
        self.store = store
        self.clock = clock
        self.snapshot = store.snapshot
        self.storeNotice = notice
        Intake.onEnqueue = {
            Task { @MainActor in AppModel.shared.processIntake() }
        }
    }

    private static func openStore(_ kind: ProfileKind, frozen: Bool, reset: Bool) -> (DataStore, AmrDailyCore.Clock, String?) {
        let dir = AppGroup.profileURL(kind)
        let clock: AmrDailyCore.Clock
        if kind == .demo {
            clock = frozen ? FixedClock(DemoFixtures.referenceNow) : OffsetClock(base: DemoFixtures.referenceNow, launched: Date())
        } else {
            clock = SystemClock()
        }
        if kind == .demo && reset {
            try? FileManager.default.removeItem(at: dir)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        }
        do {
            let store = try DataStore.open(directory: dir, kind: kind, clock: clock, ids: RandomIDGenerator())
            var notice: String?
            switch store.loadReport.origin {
            case .previousGeneration: notice = "The last save was incomplete. Amr Daily restored the previous copy and kept the unreadable file aside."
            case .quarantinedAndFresh: notice = "Your data file could not be read. It was kept aside, not deleted. Restore a backup from Settings › Data."
            default: break
            }
            if let v = store.loadReport.migratedFrom { notice = (notice ?? "") + " Upgraded your data from version \(v)." }
            if kind == .demo && store.snapshot.tasks.isEmpty && store.snapshot.blocks.isEmpty {
                store.replace(with: DemoFixtures.make())
            }
            return (store, clock, notice)
        } catch StoreError.newerSchema(let v) {
            let s = DataStore(snapshot: Snapshot(profileID: UUID(), kind: kind, createdAt: clock.now), clock: clock)
            return (s, clock, "This data was saved by a newer version (\(v)). Update Amr Daily; nothing was changed. You are viewing an empty, unsaved session.")
        } catch {
            let s = DataStore(snapshot: Snapshot(profileID: UUID(), kind: kind, createdAt: clock.now), clock: clock)
            return (s, clock, "Amr Daily could not open its data folder. Nothing was deleted. Changes in this session are not saved.")
        }
    }

    // MARK: Derived

    var ctx: TimeContext {
        let p = snapshot.preferences
        if p.followDeviceTimeZone && profile == .real { return TimeContext(timeZone: .current, firstWeekday: p.firstWeekday) }
        return snapshot.home
    }
    var now: Date { _ = tick; return clock.now }
    /// The home time zone, used by every date picker and formatter in the UI.
    var homeTimeZone: TimeZone { TimeZone(identifier: ctx.timeZoneID) ?? .current }
    var homeCalendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = homeTimeZone
        return c
    }
    var env: ActionEnv { ActionEnv(now: clock.now, ctx: ctx, ids: ids) }
    var planner: DayPlanner { DayPlanner(snapshot: snapshot, ctx: ctx, now: now) }
    var isDemo: Bool { profile == .demo }
    /// Demo never reaches Calendar, Reminders, Health, WHOOP, mail or notifications.
    var integrationsAllowed: Bool { profile == .real && !uiTesting }
    var privateDisplay: Bool { snapshot.preferences.privateDisplay }

    // MARK: Mutations

    @discardableResult
    func perform<R>(_ label: String, undoable: Bool = true, toast message: String? = nil, _ body: (inout Snapshot, ActionEnv) -> R) -> R {
        let env = self.env
        let (result, batch) = store.transaction(label, undoable: undoable) { body(&$0, env) }
        snapshot = store.snapshot
        if let message { show(message, undo: undoable ? batch?.id : nil) }
        afterChange()
        return result
    }

    func show(_ message: String, undo: UUID? = nil) {
        withAnimation(.snappy) { toast = Toast(message: message, undoBatchID: undo) }
        let id = toast?.id
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(5))
            if self.toast?.id == id { withAnimation(.snappy) { self.toast = nil } }
        }
    }

    func undo(_ batchID: UUID) {
        guard let result = store.undo(batchID) else { return }
        snapshot = store.snapshot
        afterChange()
        if result.conflicts.isEmpty { show("Undone") }
        else { show("Undone, except \(result.conflicts.count) item\(result.conflicts.count == 1 ? "" : "s") you changed since") }
    }

    func afterChange() {
        let widget = WidgetSnapshot.build(snapshot, ctx: ctx, now: clock.now)
        WidgetStore.write(widget)
        WidgetCenter.shared.reloadAllTimelines()
        integrations.liveActivities.sync(snapshot: snapshot, privateDisplay: privateDisplay, now: clock.now)
        if integrationsAllowed { integrations.notifications.reschedule(snapshot: snapshot, ctx: ctx, now: clock.now) }
    }

    func startTicking() {
        Task { @MainActor in
            while true {
                try? await Task.sleep(for: .seconds(20))
                self.tick &+= 1
                self.checkTimerCheckpoints()
            }
        }
    }

    // MARK: Profiles

    func switchProfile(_ kind: ProfileKind) {
        guard kind != profile else { return }
        UserDefaults.standard.set(kind.rawValue, forKey: "profile")
        let (store, clock, notice) = AppModel.openStore(kind, frozen: frozenClock && kind == .demo, reset: false)
        self.store = store; self.clock = clock; self.profile = kind
        snapshot = store.snapshot; storeNotice = notice
        paths = [:]; sheet = nil
        afterChange()
        show(kind == .demo ? "Demo profile. Nothing here reaches your real accounts." : "Back to your own data")
    }

    func resetDemo() {
        guard profile == .demo else { return }
        store.replace(with: DemoFixtures.make())
        snapshot = store.snapshot
        afterChange()
        show("Demo data reset")
    }

    @discardableResult
    func restore(_ data: Data) throws -> RestorePreview {
        let p = try Backup.restore(data, into: store)
        snapshot = store.snapshot
        afterChange()
        return p
    }

    // MARK: Intake

    func processIntake() {
        let queue = IntakeQueue(directory: AppGroup.intakeURL)
        let pending = queue.pending()
        for item in pending.items {
            let outcome = perform("Quick action", toast: nil) { s, env in s.processIntake(item, env: env, inputs: automationInputs()) }
            queue.remove(item.id)
            switch outcome {
            case .captured: show("Capture saved to your inbox")
            case .applied(let msg): show(msg)
            case .automation(let result): present(result, ruleID: signalRule(item))
            case .duplicate, .ignored: break
            }
        }
        if !pending.unreadable.isEmpty { show("\(pending.unreadable.count) shared item could not be read and was kept aside") }
    }

    private func signalRule(_ item: IntakeItem) -> String {
        if case .signal(let s) = item.payload { return s.ruleID }
        return "intake"
    }

    func openPendingRoute() {
        guard let route = AppGroup.takePendingRoute() else { return }
        handle(url: URL(string: "amrdaily://\(route)")!)
    }

    func handle(url: URL) {
        guard url.scheme == "amrdaily" else { return }
        switch url.host ?? "" {
        case "capture": sheet = .capture
        case "today": tab = .today
        case "ideas": tab = .ideas
        case "training": tab = .training
        case "review": tab = .review
        case "workout":
            tab = .training
            if let log = snapshot.workoutLogs.last(where: { $0.endedAt == nil }) { sheet = .logger(log.id) }
        case "closeday": sheet = .closeDay
        case "replan": sheet = .replan
        case "task":
            if let id = UUID(uuidString: url.lastPathComponent) { tab = .today; push(.task(id), on: .today) }
        case "meeting":
            if let id = UUID(uuidString: url.lastPathComponent) { tab = .today; push(.meeting(id), on: .today) }
        case "automation":
            let rule = url.lastPathComponent
            runAutomation(rule, origin: .manual, occurrence: "\(rule):\(ctx.localDate(of: now).iso)")
        default: break
        }
    }

    func push(_ p: Push, on tab: Tab? = nil) {
        let t = tab ?? self.tab
        var path = paths[t] ?? NavigationPath()
        path.append(p)
        paths[t] = path
    }

    func path(for tab: Tab) -> Binding<NavigationPath> {
        Binding(get: { self.paths[tab] ?? NavigationPath() }, set: { self.paths[tab] = $0 })
    }

    // MARK: Automations

    func automationInputs() -> AutomationInputs {
        var unavailable = Set<Requirement>()
        if !integrationsAllowed || !integrations.notificationsAuthorized { unavailable.insert(.notifications) }
        if snapshot.connection(.calendar).status != .connected { unavailable.insert(.calendar) }
        if snapshot.connection(.health).status != .connected { unavailable.insert(.health) }
        if snapshot.connection(.whoop).status != .connected { unavailable.insert(.whoop) }
        if isDemo { unavailable = [] }
        let os = ProcessInfo.processInfo.operatingSystemVersion.majorVersion
        return AutomationInputs(unavailable: unavailable, osMajorVersion: os, liveTravelMinutes: integrations.travelMinutes)
    }

    @discardableResult
    func runAutomation(_ ruleID: String, origin: EventOrigin, occurrence: String, fields: [String: String] = [:], inputs: AutomationInputs? = nil, present presentOffer: Bool = true) -> AutomationResult {
        let event = AutomationEvent(ruleID: ruleID, origin: origin, occurrence: occurrence, fields: fields)
        let inp = inputs ?? automationInputs()
        let result = perform("Automation \(ruleID)", undoable: true) { s, env in AutomationEngine.run(event, snapshot: &s, env: env, inputs: inp) }
        if presentOffer {
            if case .offered = result { present(result, ruleID: ruleID) }
            else if origin == .manual || origin == .simulated || origin == .shortcut { present(result, ruleID: ruleID) }
        }
        return result
    }

    func present(_ result: AutomationResult, ruleID: String) {
        switch result {
        case .offered(let offer, _):
            switch offer {
            case .brainDump(let p): sheet = .reviewCapture(p.captureID)
            case .schedulePreview(let r): sheet = .schedulePreview(r.proposed)
            case .closeDay: sheet = .closeDay
            case .replan: sheet = .replan
            default: sheet = .offer(OfferBox(ruleID: ruleID, offer: offer))
            }
        case .nothing(let why): show(why)
        case .suppressed(let why): show(why)
        }
    }

    /// Time-based rules run when the app comes to the foreground; idempotency keys prevent repeats.
    func reconcileScheduled() {
        let p = snapshot.preferences
        let today = ctx.localDate(of: now)
        let t = ctx.localTime(of: now)
        var due: [(String, String)] = []
        func ruleTime(_ id: String, _ fallback: LocalTime) -> LocalTime { snapshot.rule(id).scheduleTime ?? fallback }
        if t >= ruleTime("A01", p.morningBriefTime) && t < ruleTime("A02", p.middayReplanTime) { due.append(("A01", today.iso)) }
        if t >= ruleTime("A03", p.closeDayTime) { due.append(("A03", today.iso)) }
        if ctx.weekday(of: today) == (snapshot.rule("A04").scheduleWeekday ?? p.reportWeekday) && t >= ruleTime("A04", p.reportTime) { due.append(("A04", today.iso)) }
        for (id, occ) in due where snapshot.rule(id).enabled && !snapshot.rule(id).paused {
            let result = runAutomation(id, origin: .schedule, occurrence: occ, present: false)
            if case .offered = result, sheet == nil, !uiTesting { present(result, ruleID: id) }
        }
        // Background-safe rules that only update state.
        for id in ["A26"] where snapshot.rule(id).enabled { runAutomation(id, origin: .schedule, occurrence: "\(id):\(today.iso)", present: false) }
    }

    private func checkTimerCheckpoints() {
        guard let timer = snapshot.activeFocusTimer, timer.state == .running, let remaining = timer.remainingSeconds(at: clock.now), remaining <= 0 else { return }
        if snapshot.rule("A13").enabled && sheet == nil {
            runAutomation("A13", origin: .schedule, occurrence: "A13:\(timer.id.uuidString):\(timer.checkpointsOffered.count)", fields: ["timerID": timer.id.uuidString])
        }
    }

    // MARK: Convenience actions

    func startFive(taskID: UUID?) {
        let t = perform("Start five minutes", toast: "Five minutes started") { s, env in s.startFocus(taskID: taskID, minutes: 5, env: env) }
        if integrationsAllowed || isDemo { integrations.liveActivities.start(timer: t, snapshot: snapshot, privateDisplay: privateDisplay) }
    }

    func completeTask(_ id: UUID) {
        perform("Complete task", toast: "Done") { s, env in s.completeTask(id, env: env) }
        // A12: after the third completion in a long-deferred block, ask once.
        if snapshot.rule("A12").enabled { runAutomation("A12", origin: .schedule, occurrence: "A12:\(id.uuidString)", present: true) }
    }
}
