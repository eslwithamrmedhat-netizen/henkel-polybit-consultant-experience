import SwiftUI
import UIKit
import UniformTypeIdentifiers
import AmrDailyCore

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        List {
            if model.isDemo {
                Section { Label("Demo profile. Nothing here reaches your real accounts.", systemImage: "theatermasks").foregroundStyle(Palette.onCreative) }
            }
            Section {
                row("Automations", "bolt.horizontal", .automationCenter, detail: "\(model.snapshot.automation.filter(\.enabled).count) on")
                row("Connections", "link", .connections)
                row("Today layout", "rectangle.3.group", .layout)
                row("Notifications and quiet hours", "bell", .notifications)
                row("Time and places", "globe", .timePlaces)
                row("Privacy", "hand.raised", .privacy)
            }
            Section {
                row("Money", "creditcard", .money)
                row("Career", "chart.line.uptrend.xyaxis", .career)
                row("Week", "calendar", .week)
            }
            Section {
                row("Profiles and demo", "person.2", .profiles)
                row("Data and backup", "externaldrive", .dataExport)
                row("Siri, CarPlay and Shortcuts", "car", .carPlay)
            }
            Section {
                LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0")
                Text("Your records stay on this iPhone. No account, server, analytics or cloud AI is used for core features.")
                    .font(.footnote).foregroundStyle(Palette.secondary)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Settings")
    }

    private func row(_ title: String, _ symbol: String, _ push: Push, detail: String? = nil) -> some View {
        Button { model.push(push) } label: {
            HStack {
                Label(LocalizedStringKey(title), systemImage: symbol).foregroundStyle(Palette.text)
                Spacer()
                if let detail { Text(detail).foregroundStyle(Palette.secondary) }
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Palette.secondary)
            }
        }
        .accessibilityIdentifier("settings-\(title)")
    }
}

// MARK: - Automation center

struct AutomationCenterView: View {
    @Environment(AppModel.self) private var model
    @State private var query = ""
    @State private var filter: AutomationStatus?

    var body: some View {
        let inputs = model.automationInputs()
        let rules = AutomationCatalog.rules.filter { r in
            (query.isEmpty || "\(r.id) \(r.title) \(r.behavior)".localizedCaseInsensitiveContains(query)) &&
            (filter == nil || AutomationEngine.status(of: r.id, in: model.snapshot, unavailable: inputs.unavailable, osMajorVersion: inputs.osMajorVersion) == filter)
        }
        List {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Button("All") { filter = nil }.buttonStyle(ChipButtonStyle(selected: filter == nil))
                        ForEach(AutomationStatus.allCases, id: \.self) { s in
                            Button(LocalizedStringKey(s.title)) { filter = s }.buttonStyle(ChipButtonStyle(selected: filter == s))
                        }
                    }
                }
                Text("Rules only offer. Nothing is sent, bought or changed outside the app without your tap. Tests use sample data and are not shown as verified.")
                    .font(.footnote).foregroundStyle(Palette.secondary)
            } header: {
                Text("\(AutomationCatalog.rules.count) rules · Personal and work")
            }
            ForEach(AutomationGroup.allCases, id: \.self) { group in
                let items = rules.filter { $0.group == group }
                if !items.isEmpty {
                    Section(LocalizedStringKey(group.title)) {
                        ForEach(items) { r in
                            let status = AutomationEngine.status(of: r.id, in: model.snapshot, unavailable: inputs.unavailable, osMajorVersion: inputs.osMajorVersion)
                            Button { model.push(.automation(r.id)) } label: {
                                HStack(spacing: 12) {
                                    IconBadge(groupStyle(r.group), size: 40)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(r.title).font(.body.weight(.semibold)).foregroundStyle(Palette.text)
                                        Text(subtitle(r)).font(.caption).foregroundStyle(Palette.secondary).monospacedDigit()
                                    }
                                    Spacer()
                                    StatusPill(status: status)
                                }
                                .accessibilityElement(children: .combine)
                            }
                            .accessibilityIdentifier("rule-\(r.id)")
                        }
                    }
                }
            }
            runHistory
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .searchable(text: $query, prompt: "Search automations")
        .navigationTitle("Automations")
    }

    @ViewBuilder private var runHistory: some View {
        let runs = model.snapshot.runHistory.sorted { $0.at > $1.at }.prefix(12)
        Section {
            if runs.isEmpty { Text("Nothing has run yet.").foregroundStyle(Palette.secondary) }
            ForEach(Array(runs)) { run in
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text("\(run.ruleID) · \(AutomationCatalog.definition(run.ruleID)?.title ?? "")").font(.subheadline.weight(.semibold))
                        Spacer()
                        Text("\(Fmt.day(run.at, ctx: model.ctx)) \(model.ctx.hhmm(run.at))").font(.caption).foregroundStyle(Palette.secondary).monospacedDigit()
                    }
                    Text("\(run.simulated ? "Test · " : "")\(run.outcome.rawValue.capitalized) · \(run.reason)").font(.caption).foregroundStyle(Palette.secondary)
                }
                .accessibilityElement(children: .combine)
            }
        } header: {
            Label("Run history", systemImage: "list.bullet")
        } footer: {
            Text("See what ran and why a rule was skipped. Tests with sample data are marked and never count as verified.")
        }
    }

    private func subtitle(_ r: AutomationRuleDefinition) -> String {
        let state = model.snapshot.rule(r.id)
        let time = (state.scheduleTime ?? r.defaultTime).map(\.hhmm)
        return [r.id, time, r.execution.title].compactMap { $0 }.joined(separator: " · ")
    }

    private func groupStyle(_ g: AutomationGroup) -> CategoryStyle {
        switch g {
        case .dailyRhythm: CategoryStyle(symbol: "sun.horizon", fill: Palette.progressSoft, tint: Palette.primary)
        case .work: CategoryStyle(symbol: "briefcase", fill: Palette.appointment, tint: Palette.onAppointment)
        case .ideas: CategoryStyle(symbol: "lightbulb", fill: Palette.creative, tint: Palette.onCreative)
        case .training: CategoryStyle(symbol: "dumbbell", fill: Palette.progressSoft, tint: Palette.primary)
        case .money: CategoryStyle(symbol: "creditcard", fill: Palette.creative, tint: Palette.onCreative)
        case .phone: CategoryStyle(symbol: "iphone", fill: Palette.learning, tint: Palette.onLearning)
        case .sync: CategoryStyle(symbol: "arrow.triangle.2.circlepath", fill: Palette.surfaceMuted, tint: Palette.secondary)
        }
    }
}

struct StatusPill: View {
    let status: AutomationStatus
    var body: some View {
        switch status {
        case .verifiedOnDevice, .readyToTest: Pill(text: status.title)
        case .error: Pill(text: status.title, fill: Palette.warning.opacity(0.15), tint: Palette.warning)
        case .needsSetup, .paused: Pill(text: status.title, fill: Palette.creative, tint: Palette.onCreative)
        case .off, .unavailable: Pill(text: status.title, fill: Palette.surfaceMuted, tint: Palette.secondary)
        }
    }
}

struct AutomationDetailView: View {
    @Environment(AppModel.self) private var model
    let ruleID: String

    var body: some View {
        if let def = AutomationCatalog.definition(ruleID) {
            let state = model.snapshot.rule(ruleID)
            let inputs = model.automationInputs()
            let status = AutomationEngine.status(of: ruleID, in: model.snapshot, unavailable: inputs.unavailable, osMajorVersion: inputs.osMajorVersion)
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack { Text(def.id).font(.caption.weight(.bold)).foregroundStyle(Palette.secondary); Spacer(); StatusPill(status: status) }
                        Text(def.title).font(.title2.weight(.bold))
                        Text(def.behavior).font(.subheadline)
                    }
                    LabeledContent("Trigger", value: def.trigger)
                    LabeledContent("Runs as", value: def.execution.title)
                    if let cap = def.capability { LabeledContent("Uses", value: cap) }
                    if !def.requirements.isEmpty { LabeledContent("Needs", value: def.requirements.map(\.rawValue).joined(separator: ", ")) }
                }
                Section {
                    Toggle("On", isOn: binding(\.enabled, label: "Turn \(def.title) on or off")).accessibilityIdentifier("ruleEnabled")
                    if state.enabled { Toggle("Paused", isOn: binding(\.paused, label: "Pause \(def.title)")) }
                    if def.defaultTime != nil {
                        DatePicker("Time", selection: timeBinding(state.scheduleTime ?? def.defaultTime!), displayedComponents: .hourAndMinute)
                    }
                    if def.defaultWeekday != nil {
                        Picker("Day", selection: Binding(get: { state.scheduleWeekday ?? def.defaultWeekday! }, set: { v in update("Change day") { $0.scheduleWeekday = v } })) {
                            ForEach(1...7, id: \.self) { d in Text(Calendar.current.weekdaySymbols[d - 1]).tag(d) }
                        }
                    }
                    Toggle("Respect quiet hours", isOn: binding(\.respectQuietHours, label: "Quiet hours"))
                    Toggle("Alerts", isOn: binding(\.alertsEnabled, label: "Alerts"))
                    Stepper("Cooldown \(state.cooldownMinutes) min", value: Binding(get: { state.cooldownMinutes }, set: { v in update("Cooldown") { $0.cooldownMinutes = max(0, v) } }), in: 0...720, step: 15)
                }
                if let recipe = def.recipe {
                    Section("Personal Shortcut") {
                        Text("Shortcuts › Automation › New › \(recipe.trigger)").font(.subheadline.weight(.semibold))
                        ForEach(Array(recipe.steps.enumerated()), id: \.offset) { i, step in Text("\(i + 1). \(step)") }
                        LabeledContent("App action", value: recipe.appAction)
                        Text(recipe.runImmediately).font(.footnote).foregroundStyle(Palette.secondary)
                        Text(recipe.removal).font(.footnote).foregroundStyle(Palette.secondary)
                        Toggle("I set up this Shortcut", isOn: binding(\.userReportedSetup, label: "Shortcut setup"))
                        Text("This is your note. The rule shows Verified only after Shortcuts really calls it on this iPhone.").font(.caption).foregroundStyle(Palette.secondary)
                    }
                }
                Section("Try it") {
                    Button { _ = model.runAutomation(ruleID, origin: .simulated, occurrence: "sim-\(Int(Date().timeIntervalSince1970))") } label: {
                        Label("Test with sample data", systemImage: "testtube.2")
                    }.accessibilityIdentifier("simulateRule")
                    Button { _ = model.runAutomation(ruleID, origin: .manual, occurrence: "manual-\(Int(Date().timeIntervalSince1970))") } label: {
                        Label("Run now", systemImage: "play")
                    }
                    Text(def.fallback).font(.footnote).foregroundStyle(Palette.secondary)
                    LabeledContent("Manual path", value: def.manualPath)
                }
                Section("History") {
                    if let o = state.lastOutcome { LabeledContent("Last outcome", value: o) }
                    if let e = state.lastError { LabeledContent("Last error", value: e).foregroundStyle(Palette.warning) }
                    if let d = state.lastSuccessfulRunAt { LabeledContent("Last run", value: "\(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d))") }
                    if let d = state.lastSimulatedTestAt { LabeledContent("Last test", value: "\(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d))") }
                    if let d = state.lastDeviceInvocationAt { LabeledContent("Called from Shortcuts", value: "\(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d))") }
                    let runs = model.snapshot.runHistory.filter { $0.ruleID == ruleID }.sorted { $0.at > $1.at }.prefix(10)
                    ForEach(Array(runs)) { r in
                        HStack {
                            Text(r.outcome.rawValue.capitalized + (r.simulated ? " · test" : "")).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text(r.reason).font(.caption).foregroundStyle(Palette.secondary).lineLimit(2)
                        }
                    }
                    if runs.isEmpty && state.lastOutcome == nil { Text("No runs yet.").foregroundStyle(Palette.secondary) }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle(def.id)
            .navigationBarTitleDisplayMode(.inline)
        } else {
            EmptyHint(text: "Unknown automation.").padding()
        }
    }

    private func update(_ label: String, _ body: @escaping (inout AutomationRuleState) -> Void) {
        model.perform(label) { s, _ in s.updateRule(ruleID, body) }
    }
    private func binding(_ kp: WritableKeyPath<AutomationRuleState, Bool>, label: String) -> Binding<Bool> {
        Binding(get: { model.snapshot.rule(ruleID)[keyPath: kp] }, set: { v in update(label) { $0[keyPath: kp] = v } })
    }
    private func timeBinding(_ t: LocalTime) -> Binding<Date> {
        Binding(get: { model.homeCalendar.date(bySettingHour: t.hour, minute: t.minute, second: 0, of: Date()) ?? Date() },
                set: { d in let c = model.homeCalendar.dateComponents([.hour, .minute], from: d)
                    update("Change time") { $0.scheduleTime = LocalTime(hour: c.hour ?? 0, minute: c.minute ?? 0) } })
    }
}

// MARK: - Connections

struct ConnectionsView: View {
    @Environment(AppModel.self) private var model
    @State private var confirmDisconnect: ConnectionKind?

    var body: some View {
        List {
            Section {
                Button {
                    Task { await model.integrations.refreshAll(model: model) }
                } label: { Label(model.integrations.refreshing ? "Refreshing…" : "Refresh all sources", systemImage: "arrow.clockwise") }
                .disabled(model.integrations.refreshing || !model.integrationsAllowed)
                if !model.integrationsAllowed {
                    Text("Demo profile: no real source is read or written.").font(.footnote).foregroundStyle(Palette.secondary)
                }
            }
            Section {
                ForEach(ConnectionKind.allCases, id: \.self) { kind in
                    let c = model.snapshot.connection(kind)
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(LocalizedStringKey(kind.title)).font(.body.weight(.semibold))
                            Spacer()
                            Text(LocalizedStringKey(c.status.title)).font(.subheadline).foregroundStyle(c.status == .connected ? Palette.primary : Palette.secondary)
                        }
                        Text(explanation(kind)).font(.caption).foregroundStyle(Palette.secondary)
                        if let d = c.lastSuccessfulRefresh { Text("Updated \(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d)) · \(c.importedCount) items").font(.caption).foregroundStyle(Palette.secondary) }
                        if let e = c.lastError { Text(e).font(.caption).foregroundStyle(Palette.warning) }
                        HStack {
                            if c.status == .connected {
                                Button("Disconnect", role: .destructive) { confirmDisconnect = kind }.buttonStyle(.bordered)
                            } else if c.status == .denied {
                                Button("Open iOS Settings") { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }.buttonStyle(.bordered)
                            } else if c.status != .needsBackend {
                                Button("Connect") { Task { await model.integrations.connect(kind, model: model) } }.buttonStyle(.borderedProminent).tint(Palette.primary)
                                    .accessibilityIdentifier("connect-\(kind.rawValue)")
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Connections")
        .confirmationDialog("Disconnect?", isPresented: Binding(get: { confirmDisconnect != nil }, set: { if !$0 { confirmDisconnect = nil } }), presenting: confirmDisconnect) { kind in
            Button("Disconnect, keep imported items") { model.integrations.disconnect(kind, removeImported: false, model: model) }
            Button("Disconnect and remove imported items", role: .destructive) { model.integrations.disconnect(kind, removeImported: true, model: model) }
        }
    }

    private func explanation(_ k: ConnectionKind) -> String {
        switch k {
        case .calendar: return "Reads events to plan around them. Writes only when you tap Also add to Calendar."
        case .reminders: return "Reads selected lists as commitments."
        case .health: return "Reads workouts, sleep and steps. Never writes."
        case .whoop: return "Off: WHOOP needs a confidential token service. See the README."
        case .outlookMail: return "Reads flagged message subjects only, after you sign in. Off until a client ID is configured."
        case .gmail: return "Reads starred message subjects only, after you sign in. Off until a client ID is configured."
        case .notifications: return "Local reminders and briefs. Quiet hours apply."
        case .speech: return "On-device dictation when available. Typing always works."
        case .location: return "Estimates leave times while the app is open."
        case .shareExtension: return "Share text, links and images into your inbox. Shared content is never treated as instructions."
        }
    }
}

// MARK: - Layout

struct LayoutSettingsView: View {
    @Environment(AppModel.self) private var model
    @State private var kind: DayLayoutKind = .workday

    var body: some View {
        let layout = model.snapshot.preferences.layout(kind)
        List {
            Section {
                Picker("Layout", selection: $kind) { ForEach(DayLayoutKind.allCases, id: \.self) { Text(LocalizedStringKey($0.title)).tag($0) } }.pickerStyle(.segmented)
                Button("Use \(kind.title) layout today") { save("Use layout") { $0.activeLayout = kind } }
                    .disabled(model.snapshot.preferences.activeLayout == kind)
            }
            Section("Modules") {
                ForEach(layout.modules, id: \.module) { m in
                    Toggle(LocalizedStringKey(m.module.title), isOn: Binding(get: { m.visible }, set: { v in
                        edit { l in if let i = l.modules.firstIndex(where: { $0.module == m.module }) { l.modules[i].visible = v } }
                    }))
                }
                .onMove { from, to in edit { $0.modules.move(fromOffsets: from, toOffset: to) } }
            }
            Section {
                Button("Reset to default", role: .destructive) { edit { $0 = .default(kind) } }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .environment(\.editMode, .constant(.active))
        .navigationTitle("Today layout")
        .onAppear { kind = model.snapshot.preferences.activeLayout }
    }

    private func save(_ label: String, _ body: @escaping (inout Preferences) -> Void) {
        model.perform(label) { s, _ in body(&s.preferences) }
    }
    private func edit(_ body: @escaping (inout DashboardLayout) -> Void) {
        let k = kind
        save("Edit layout") { p in
            var l = p.layout(k); body(&l)
            if let i = p.layouts.firstIndex(where: { $0.kind == k }) { p.layouts[i] = l } else { p.layouts.append(l) }
        }
    }
}

// MARK: - Notifications

struct NotificationSettingsView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let p = model.snapshot.preferences
        Form {
            Section {
                LabeledContent("Permission", value: model.integrations.notificationsAuthorized ? "Allowed" : "Not allowed")
                if !model.integrations.notificationsAuthorized {
                    Button("Allow notifications") { Task { await model.integrations.connect(.notifications, model: model) } }
                }
            }
            Section("Quiet hours") {
                Toggle("Quiet hours", isOn: Binding(get: { p.quietHoursStart != nil }, set: { on in
                    save { $0.quietHoursStart = on ? LocalTime(hour: 23) : nil; $0.quietHoursEnd = on ? LocalTime(hour: 7) : nil }
                }))
                if let s = p.quietHoursStart, let e = p.quietHoursEnd {
                    DatePicker("From", selection: time(s) { v in save { $0.quietHoursStart = v } }, displayedComponents: .hourAndMinute)
                    DatePicker("To", selection: time(e) { v in save { $0.quietHoursEnd = v } }, displayedComponents: .hourAndMinute)
                }
                Text("Only hard deadlines you marked can break through quiet hours.").font(.footnote).foregroundStyle(Palette.secondary)
            }
            Section("Rhythm") {
                DatePicker("Morning brief", selection: time(p.morningBriefTime) { v in save { $0.morningBriefTime = v } }, displayedComponents: .hourAndMinute)
                DatePicker("Midday replan", selection: time(p.middayReplanTime) { v in save { $0.middayReplanTime = v } }, displayedComponents: .hourAndMinute)
                DatePicker("Close the day", selection: time(p.closeDayTime) { v in save { $0.closeDayTime = v } }, displayedComponents: .hourAndMinute)
                Stepper("Meeting heads-up \(p.meetingLeadMinutes) min", value: Binding(get: { p.meetingLeadMinutes }, set: { v in save { $0.meetingLeadMinutes = v } }), in: 5...60, step: 5)
                Stepper("Focus start \(p.focusMinutes) min", value: Binding(get: { p.focusMinutes }, set: { v in save { $0.focusMinutes = v } }), in: 2...15)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Notifications")
    }
    private func save(_ body: @escaping (inout Preferences) -> Void) { model.perform("Change notifications") { s, _ in body(&s.preferences) } }
    private func time(_ t: LocalTime, _ set: @escaping (LocalTime) -> Void) -> Binding<Date> {
        Binding(get: { model.homeCalendar.date(bySettingHour: t.hour, minute: t.minute, second: 0, of: Date()) ?? Date() },
                set: { d in let c = model.homeCalendar.dateComponents([.hour, .minute], from: d); set(LocalTime(hour: c.hour ?? 0, minute: c.minute ?? 0)) })
    }
}

// MARK: - Time and places

struct TimePlacesView: View {
    @Environment(AppModel.self) private var model
    @State private var zoneQuery = ""
    var body: some View {
        let p = model.snapshot.preferences
        Form {
            Section("Time zone") {
                Toggle("Follow this iPhone's time zone", isOn: Binding(get: { p.followDeviceTimeZone }, set: { v in save { $0.followDeviceTimeZone = v } }))
                Picker("Home time zone", selection: Binding(get: { p.homeTimeZoneID }, set: { v in save { $0.homeTimeZoneID = v } })) {
                    ForEach(zones(including: p.homeTimeZoneID), id: \.self) { Text($0).tag($0) }
                }
                Picker("Weekly report time zone", selection: Binding(get: { p.reportTimeZoneID }, set: { v in save { $0.reportTimeZoneID = v } })) {
                    ForEach(zones(including: p.reportTimeZoneID), id: \.self) { Text($0).tag($0) }
                }
                Text("Events keep their real instant when you travel. A31 offers to review the day after a time zone change.").font(.footnote).foregroundStyle(Palette.secondary)
            }
            Section("Workday") {
                DatePicker("Work cutoff", selection: time(p.workCutoff) { v in save { $0.workCutoff = v } }, displayedComponents: .hourAndMinute)
                DatePicker("Stop planning after", selection: time(p.dayStopTime) { v in save { $0.dayStopTime = v } }, displayedComponents: .hourAndMinute)
                Stepper("Travel buffer \(p.defaultBuffers.travelBeforeMinutes) min", value: Binding(get: { p.defaultBuffers.travelBeforeMinutes }, set: { v in save { $0.defaultBuffers.travelBeforeMinutes = v } }), in: 0...120, step: 5)
                Stepper("Safety buffer \(p.safetyBufferMinutes) min", value: Binding(get: { p.safetyBufferMinutes }, set: { v in save { $0.safetyBufferMinutes = v } }), in: 0...60, step: 5)
            }
            Section("Travel time") {
                let c = model.snapshot.connection(.location)
                LabeledContent("Status", value: c.status.title)
                if c.status != .connected {
                    Button("Allow location while using the app") { Task { await model.integrations.connect(.location, model: model) } }
                }
                Text("Live travel estimates are used only while the app is open. Without them, your saved buffers are used.").font(.footnote).foregroundStyle(Palette.secondary)
            }
            Section("Places and Focus names") {
                TextField("Gym location name", text: Binding(get: { p.gymLocationName ?? "" }, set: { v in save { $0.gymLocationName = v.nilIfEmpty } }))
                TextField("Gym NFC tag name", text: Binding(get: { p.nfcTagName ?? "" }, set: { v in save { $0.nfcTagName = v.nilIfEmpty } }))
                TextField("Work Focus name", text: Binding(get: { p.workFocusName ?? "" }, set: { v in save { $0.workFocusName = v.nilIfEmpty } }))
                Text("These labels match your Shortcuts automations. Locations themselves are chosen inside the Shortcuts app.").font(.footnote).foregroundStyle(Palette.secondary)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Time and places")
    }
    private func zones(including current: String) -> [String] {
        let common = ["Asia/Dubai", "Africa/Cairo", "Asia/Riyadh", "Europe/London", "Europe/Berlin", "America/New_York", "Asia/Singapore"]
        return Array(Set(common + [current, TimeZone.current.identifier])).sorted()
    }
    private func save(_ body: @escaping (inout Preferences) -> Void) { model.perform("Change time settings") { s, _ in body(&s.preferences) } }
    private func time(_ t: LocalTime, _ set: @escaping (LocalTime) -> Void) -> Binding<Date> {
        Binding(get: { model.homeCalendar.date(bySettingHour: t.hour, minute: t.minute, second: 0, of: Date()) ?? Date() },
                set: { d in let c = model.homeCalendar.dateComponents([.hour, .minute], from: d); set(LocalTime(hour: c.hour ?? 0, minute: c.minute ?? 0)) })
    }
}

// MARK: - Privacy

struct PrivacySettingsView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let p = model.snapshot.preferences
        Form {
            Section {
                Toggle("Private display", isOn: Binding(get: { p.privateDisplay }, set: { v in save { $0.privateDisplay = v } })).accessibilityIdentifier("privateDisplay")
                Text("Widgets, Live Activities, notifications and the Lock Screen show generic titles and hide amounts.").font(.footnote).foregroundStyle(Palette.secondary)
                Toggle("Names in spoken briefs", isOn: Binding(get: { p.spokenBriefIncludesNames }, set: { v in save { $0.spokenBriefIncludesNames = v } }))
                Toggle("Keep raw voice recordings", isOn: Binding(get: { p.retainRawAudio }, set: { v in save { $0.retainRawAudio = v } }))
            }
            Section("What stays where") {
                Text("Everything is stored on this iPhone in the app's container. Tokens for email are kept in the Keychain on this device only. Backups you export are files you control.")
                Text("Shared text, links and recognised text from photos are treated as content, never as instructions.")
            }
            .font(.subheadline)
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Privacy")
    }
    private func save(_ body: @escaping (inout Preferences) -> Void) { model.perform("Change privacy") { s, _ in body(&s.preferences) } }
}

// MARK: - Profiles

struct ProfilesView: View {
    @Environment(AppModel.self) private var model
    @State private var confirmReset = false
    var body: some View {
        Form {
            Section {
                Picker("Profile", selection: Binding(get: { model.profile }, set: { model.switchProfile($0) })) {
                    Text("My data").tag(ProfileKind.real)
                    Text("Demo").tag(ProfileKind.demo)
                }
                .pickerStyle(.inline)
                .accessibilityIdentifier("profilePicker")
            }
            Section {
                Text("The demo profile uses sample records in a separate store with a moving clock that starts on a sample workday. It never writes to Calendar, Reminders, Health, WHOOP, email or your real ledger.")
                    .font(.footnote).foregroundStyle(Palette.secondary)
                if model.isDemo { Button("Reset demo data", role: .destructive) { confirmReset = true } }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Profiles")
        .confirmationDialog("Reset demo data?", isPresented: $confirmReset) { Button("Reset", role: .destructive) { model.resetDemo() } }
    }
}

// MARK: - Data

struct BackupFile: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct DataView: View {
    @Environment(AppModel.self) private var model
    @State private var includeWork = false
    @State private var includeHealth = false
    @State private var exportDoc: BackupFile?
    @State private var exporting = false
    @State private var importing = false
    @State private var pendingRestore: (Data, RestorePreview)?
    @State private var deleteArea: Area?
    @State private var message: String?

    var body: some View {
        Form {
            Section("Export") {
                Toggle("Include work records", isOn: $includeWork)
                Toggle("Include health and training", isOn: $includeHealth)
                Button("Export backup") {
                    do {
                        exportDoc = BackupFile(data: try Backup.export(model.snapshot, options: ExportOptions(includeWork: includeWork, includeHealth: includeHealth)))
                        exporting = true
                    } catch { message = error.localizedDescription }
                }
                Text("Work and health are excluded unless you include them.").font(.footnote).foregroundStyle(Palette.secondary)
            }
            Section("Restore") {
                Button("Choose a backup…") { importing = true }
                if let p = pendingRestore?.1 {
                    if p.allowed {
                        ForEach(p.counts.keys.sorted(), id: \.self) { k in LabeledContent(k, value: "\(p.counts[k] ?? 0) (now \(p.currentCounts[k] ?? 0))") }
                        Button("Replace current data with this backup", role: .destructive) {
                            guard let data = pendingRestore?.0 else { return }
                            do { _ = try model.restore(data); message = "Backup restored"; pendingRestore = nil } catch { message = error.localizedDescription }
                        }
                    } else {
                        Text(p.reason ?? "This backup cannot be restored.").foregroundStyle(Palette.warning)
                    }
                }
            }
            Section("Delete") {
                Button("Delete all work records…", role: .destructive) { deleteArea = .work }
                Button("Delete all personal records…", role: .destructive) { deleteArea = .personal }
            }
            if let message { Section { Text(message) } }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Data and backup")
        .fileExporter(isPresented: $exporting, document: exportDoc, contentType: .json, defaultFilename: "AmrDaily-backup") { r in
            if case .failure(let e) = r { message = e.localizedDescription } else { message = "Backup saved" }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { r in
            guard case .success(let url) = r else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: url) else { message = "That file could not be read."; return }
            pendingRestore = (data, Backup.preview(data, into: model.snapshot))
        }
        .confirmationDialog("Delete these records?", isPresented: Binding(get: { deleteArea != nil }, set: { if !$0 { deleteArea = nil } }), presenting: deleteArea) { area in
            Button("Delete \(area.rawValue) records", role: .destructive) {
                model.perform("Delete \(area.rawValue) records", toast: "Deleted. You can undo this now.") { s, _ in Backup.deleteArea(area, in: &s) }
            }
        } message: { _ in Text("You can undo right after. Export a backup first if you may need them later.") }
    }
}

// MARK: - Siri, CarPlay, Shortcuts

struct CarPlaySetupView: View {
    var body: some View {
        List {
            Section("Siri and CarPlay") {
                Text("Say “Brief me in Amr Daily” or “What's next in Amr Daily”. The answer is read aloud without opening the app, and uses generic wording while private display is on.")
            }
            Section("App Shortcuts") {
                ForEach(["Capture idea", "Add task", "Start five minutes", "Log expense", "Start workout", "Brief me", "Close the day"], id: \.self) { Text($0) }
            }
            Section("Action button") {
                Text("Settings › Action Button › Shortcut › Amr Daily › Capture idea.")
            }
            Section("Personal automations") {
                Text("Open Settings › Automations and pick a rule marked Personal Shortcut. Each one lists the exact steps for the Shortcuts app.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .font(.subheadline)
        .navigationTitle("Siri, CarPlay and Shortcuts")
    }
}
