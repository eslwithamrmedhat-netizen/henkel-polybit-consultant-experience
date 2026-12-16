import SwiftUI
import AmrDailyCore

struct TodayView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let s = model.snapshot
        let layout = s.preferences.layout(s.preferences.activeLayout)
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                if model.isDemo { DemoBanner() }
                PromptBanners()
                ForEach(layout.modules.filter(\.visible), id: \.module) { m in
                    module(m.module, compact: m.compact, lifeRows: layout.lifeRows)
                }
                Spacer(minLength: 24)
            }
            .padding(.horizontal, Metrics.margin)
            .padding(.top, 8)
        }
        .scrollIndicators(.hidden)
        .background(Palette.canvas)
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await model.integrations.refreshAll(model: model) }
    }

    private var header: some View {
        HStack(alignment: .top) {
            ScreenTitle(title: "Today", subtitle: "\(Fmt.day(model.now, ctx: model.ctx)) · \(model.ctx.hhmm(model.now))")
            Spacer()
            Menu {
                Button { model.runAutomation("A01", origin: .manual, occurrence: "manual-\(Int(Date().timeIntervalSince1970))") } label: { Label("Morning brief", systemImage: "sun.max") }
                Button { model.sheet = .askMyDay } label: { Label("Ask my day", systemImage: "sparkles") }
                Button { model.push(.week) } label: { Label("Week", systemImage: "calendar") }
                Button { model.push(.money) } label: { Label("Money", systemImage: "creditcard") }
                Button { model.sheet = .closeDay } label: { Label("Close day", systemImage: "moon") }
            } label: {
                Image(systemName: "ellipsis").font(.headline.weight(.semibold)).foregroundStyle(Palette.primary)
                    .frame(width: 48, height: 48).background(Palette.progressSoft, in: Circle())
            }
            .accessibilityLabel("More")
            .accessibilityIdentifier("todayMore")
            CircleIconButton(symbol: "magnifyingglass", label: "Search") { model.push(.search) }
            Button { model.push(.settings) } label: {
                Text("AM").font(.headline.weight(.bold)).foregroundStyle(Palette.primary)
                    .frame(width: 48, height: 48).background(Palette.progressSoft, in: Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Settings")
            .accessibilityIdentifier("settingsButton")
        }
    }

    @ViewBuilder
    private func module(_ m: TodayModule, compact: Bool, lifeRows: [String]) -> some View {
        switch m {
        case .now: NowPanel()
        case .myDay: MyDaySection(compact: compact)
        case .commitments: CommitmentsSection(compact: compact)
        case .workout: TodayWorkoutSection()
        case .ideas: IdeasNotesSection(compact: compact)
        case .life: LifeAtAGlanceSection(rows: lifeRows, compact: compact)
        case .dayLog: DayLogSection()
        }
    }
}

struct DemoBanner: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "theatermasks").foregroundStyle(Palette.onLearning)
            Text("Demo profile · invented sample data. Nothing reaches your real accounts.").font(.footnote).foregroundStyle(Palette.onLearning)
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(Palette.learning, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Now

struct NowPanel: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let planner = model.planner
        let s = model.snapshot
        let usable = planner.usableTime()
        let timer = s.activeFocusTimer
        let task = s.task(timer?.taskID) ?? s.pinnedTask ?? planner.whatFitsNow().fits.first?.task
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Eyebrow(text: "Now", color: Palette.mint, dot: true)
                Spacer()
                Text(usable.minutes > 0 ? "\(Fmt.minutes(usable.minutes)) free" : "No free time now")
                    .font(.subheadline).foregroundStyle(Palette.nowSecondary).monospacedDigit()
            }
            Text(task?.title ?? "Nothing pinned")
                .font(.title.weight(.bold)).foregroundStyle(Palette.nowText).lineLimit(3)
                .accessibilityIdentifier("nowTitle")
            Text(subtitle(task: task, usable: usable))
                .font(.body).foregroundStyle(Palette.nowSecondary).lineLimit(3)
            if let timer {
                TimerStrip(timer: timer)
            } else {
                HStack(spacing: 12) {
                    Button { model.startFive(taskID: task?.id) } label: { Label("Start 5 min", systemImage: "play.fill") }
                        .buttonStyle(PrimaryButtonStyle(fill: Palette.mint, foreground: Palette.onMint))
                        .accessibilityIdentifier("startFive")
                    if let task {
                        Button { model.completeTask(task.id) } label: { Label("Done", systemImage: "checkmark") }
                            .buttonStyle(PrimaryButtonStyle(fill: Palette.nowPanelRaised, foreground: Palette.nowText))
                    }
                }
            }
            if let task {
                Button { model.push(.task(task.id)) } label: {
                    HStack { Text("Open task").font(.subheadline.weight(.semibold)); Image(systemName: "chevron.right").font(.caption.weight(.bold)) }
                        .foregroundStyle(Palette.mint).frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(Metrics.panelPadding + 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.nowPanel, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Now")
    }

    private func subtitle(task: TaskItem?, usable: UsableTime) -> String {
        if let step = task?.nextStep ?? task?.finishCriteria { return step }
        if let task, let suggestion = FirstStepTemplates.suggestion(for: task) { return suggestion }
        return usable.explanation
    }
}

struct TimerStrip: View {
    @Environment(AppModel.self) private var model
    let timer: TimerRecord
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let now = model.clock.now
            let remaining = Int(timer.remainingSeconds(at: now) ?? timer.elapsedSeconds(at: now))
            let total = Double(timer.targetSeconds ?? 1)
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text(Fmt.clock(remaining)).font(.system(size: 44, weight: .bold, design: .rounded)).monospacedDigit().foregroundStyle(Palette.mint)
                        .accessibilityLabel("\(remaining / 60) minutes \(remaining % 60) seconds left")
                    Text(timer.state == .paused ? "Paused" : "remaining").font(.subheadline).foregroundStyle(Palette.nowSecondary)
                    Spacer()
                }
                ProgressView(value: min(1, timer.elapsedSeconds(at: now) / total)).tint(Palette.mint)
                HStack(spacing: 12) {
                    if timer.state == .running {
                        Button { model.perform("Pause timer") { s, env in s.pauseTimer(timer.id, env: env) } } label: { Label("Pause", systemImage: "pause.fill") }
                            .buttonStyle(PrimaryButtonStyle(fill: Palette.mint, foreground: Palette.onMint))
                    } else {
                        Button { model.perform("Resume timer") { s, env in s.resumeTimer(timer.id, env: env) } } label: { Label("Resume", systemImage: "play.fill") }
                            .buttonStyle(PrimaryButtonStyle(fill: Palette.mint, foreground: Palette.onMint))
                    }
                    Button { model.perform("Finish step", toast: "Step finished") { s, env in s.finishTimer(timer.id, stepDone: true, env: env) } } label: { Label("Finish", systemImage: "checkmark") }
                        .buttonStyle(PrimaryButtonStyle(fill: Palette.nowPanelRaised, foreground: Palette.nowText))
                }
            }
        }
    }
}

// MARK: - My day

struct MyDaySection: View {
    @Environment(AppModel.self) private var model
    var compact: Bool

    var body: some View {
        let planner = model.planner
        let items = planner.agenda(on: planner.today).filter { $0.kind != .departure }
        let shown = compact ? Array(items.filter { ($0.end ?? $0.start) >= model.now }.prefix(4)) : items
        let counts = planner.counts(on: planner.today)
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("My day") {
                Button { model.push(.week) } label: {
                    HStack(spacing: 4) { Text("Week"); Image(systemName: "chevron.right").font(.caption.weight(.bold)) }
                        .font(.headline).foregroundStyle(Palette.primary).frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
            if shown.isEmpty { EmptyHint(text: "Nothing scheduled. Your free time is shown in Now.") }
            ForEach(shown) { item in
                Button { open(item) } label: {
                    ListRow(leading: item.isAllDay ? "All day" : model.ctx.hhmm(item.start), style: style(item), title: displayTitle(item),
                            subtitle: item.subtitle + (item.isConflict ? " · Overlaps" : ""))
                }
                .buttonStyle(.plain)
            }
            HStack(spacing: 10) {
                Button { model.sheet = .schedulePreview(nil) } label: { Label("Before you say yes", systemImage: "calendar.badge.plus") }
                    .accessibilityIdentifier("beforeYesButton")
                    .buttonStyle(SoftButtonStyle())
                Button { model.runAutomation("A02", origin: .manual, occurrence: "A02:manual:\(Int(model.now.timeIntervalSince1970 / 60))") } label: { Label("Replan", systemImage: "arrow.triangle.2.circlepath") }
                    .buttonStyle(SoftButtonStyle())
                    .accessibilityIdentifier("replanButton")
            }
            .padding(.top, 6)
            StatTriplet(items: [("\(counts.tasksDue)", "Tasks due"), ("\(counts.iOwe)", "I owe"), ("\(counts.waitingFor)", "Waiting for")])
                .padding(.top, 8)
        }
    }

    private func displayTitle(_ item: AgendaItem) -> String {
        item.title
    }

    private func style(_ item: AgendaItem) -> CategoryStyle {
        if item.kind == .training, let s = model.snapshot.session(item.ref.id) { return .of(s.type) }
        if item.kind == .reminder { return .init(symbol: "bell", fill: Palette.creative, tint: Palette.onCreative) }
        if item.kind == .deadline { return .init(symbol: "flag", fill: Palette.creative, tint: Palette.onCreative) }
        return .of(item.category)
    }

    private func open(_ item: AgendaItem) {
        switch item.ref.kind {
        case .timeBlock:
            if let b = model.snapshot.block(item.ref.id) {
                if let m = b.meetingID { model.push(.meeting(m)) }
                else if let mt = model.snapshot.meetings.first(where: { $0.blockID == b.id }) { model.push(.meeting(mt.id)) }
                else if let t = b.taskID { model.push(.task(t)) }
                else { model.sheet = .schedulePreview(ProposedCommitment(title: b.title, start: b.start, end: b.end, buffers: b.buffers, area: b.area, replacingBlockID: b.id)) }
            }
        case .plannedSession: model.sheet = .adjustWorkout(item.ref.id)
        case .task: model.push(.task(item.ref.id))
        case .workoutLog: model.sheet = .logger(item.ref.id)
        default: break
        }
    }
}

// MARK: - Commitments

struct CommitmentsSection: View {
    @Environment(AppModel.self) private var model
    var compact: Bool
    var body: some View {
        let open = model.snapshot.tasks.filter { $0.status.isOpen }
        let owe = open.filter { $0.commitment == .iOwe }
        let waiting = open.filter { $0.commitment == .waitingFor || $0.status == .waiting }
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Commitments")
            Text("I owe").font(.headline).foregroundStyle(Palette.text)
            if owe.isEmpty { EmptyHint(text: "No promises open.") }
            ForEach(owe.prefix(compact ? 2 : 5)) { t in
                Button { model.push(.task(t.id)) } label: {
                    ListRow(leading: nil, style: .init(symbol: "paperclip", fill: Palette.appointment, tint: Palette.onAppointment),
                            title: t.title, subtitle: dueText(t))
                }.buttonStyle(.plain)
            }
            Text("Waiting for").font(.headline).foregroundStyle(Palette.text).padding(.top, 6)
            if waiting.isEmpty { EmptyHint(text: "Nothing waiting on others.") }
            ForEach(waiting.prefix(compact ? 2 : 5)) { t in
                Button { model.push(.task(t.id)) } label: {
                    ListRow(leading: nil, style: .init(symbol: "hourglass", fill: Palette.progressSoft, tint: Palette.primary),
                            title: t.title, subtitle: [t.person, t.waitingReviewDate.map { "Review \(Fmt.localDate($0, ctx: model.ctx))" }].compactMap { $0 }.joined(separator: " · "))
                }.buttonStyle(.plain)
            }
        }
    }

    private func dueText(_ t: TaskItem) -> String {
        if let d = t.hardDeadline { return "Due \(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d))" }
        if let d = t.dueDate { return "Due \(Fmt.localDate(d, ctx: model.ctx))" }
        if let f = t.followUpDate { return "Follow up \(Fmt.localDate(f, ctx: model.ctx))" }
        return t.person ?? ""
    }
}

// MARK: - Workout

struct TodayWorkoutSection: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let planner = model.planner
        let sessions = planner.sessions(on: planner.today)
        let live = model.snapshot.workoutLogs.first { $0.endedAt == nil && $0.source == .manual }
        VStack(alignment: .leading, spacing: 8) {
            SectionHeader("Today's workout")
            if let live {
                Card(fill: Palette.progressSoft) {
                    Eyebrow(text: live.type.title, dot: true)
                    Text(live.title).font(.title3.weight(.bold)).foregroundStyle(Palette.text)
                    Button("Open logger") { model.sheet = .logger(live.id) }.buttonStyle(PrimaryButtonStyle())
                }
            } else if sessions.isEmpty {
                EmptyHint(text: "Rest day. Training can wait until tomorrow.")
            }
            ForEach(sessions.filter { live == nil || $0.id != live?.sessionID }) { s in
                Card(fill: Palette.surface) {
                    HStack(spacing: 14) {
                        IconBadge(.of(s.type))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(s.title).font(.headline).foregroundStyle(Palette.text)
                            Text(sessionSubtitle(s)).font(.subheadline).foregroundStyle(Palette.secondary)
                        }
                        Spacer()
                        Pill(text: s.status.rawValue.capitalized)
                    }
                    if s.status == .planned || s.status == .moved {
                        HStack(spacing: 10) {
                            Button("Adjust") { model.sheet = .adjustWorkout(s.id) }.buttonStyle(SoftButtonStyle())
                            Button { startWorkout(s) } label: { Label("Start", systemImage: "play.fill") }.buttonStyle(PrimaryButtonStyle())
                        }
                    }
                }
            }
        }
    }

    private func sessionSubtitle(_ s: PlannedSession) -> String {
        var parts = ["\(model.ctx.hhmm(s.start)) · \(s.durationMinutes) min"]
        if let leave = s.leaveAt { parts.append("Leave at \(model.ctx.hhmm(leave))") }
        if s.wasMoved { parts.append("Moved") }
        return parts.joined(separator: " · ")
    }

    private func startWorkout(_ s: PlannedSession) {
        let log = model.perform("Start workout") { snap, env in snap.startWorkout(sessionID: s.id, env: env) }
        model.sheet = .logger(log.id)
    }
}

// MARK: - Ideas and notes

struct IdeasNotesSection: View {
    @Environment(AppModel.self) private var model
    var compact: Bool
    var body: some View {
        let s = model.snapshot
        let unprocessed = s.captures.filter { $0.state == .unprocessed }.sorted { $0.createdAt > $1.createdAt }
        let ideas = s.ideas.filter { $0.stage != .archived }.sorted { $0.createdAt > $1.createdAt }
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Ideas and notes") {
                Button { model.tab = .ideas } label: { Text("All").font(.headline).foregroundStyle(Palette.primary).frame(minHeight: 44) }.buttonStyle(.plain)
            }
            if !unprocessed.isEmpty {
                Button { model.sheet = .reviewCapture(unprocessed[0].id) } label: {
                    HStack(spacing: 12) {
                        IconBadge(symbol: "tray.and.arrow.down", fill: Palette.creative, tint: Palette.onCreative)
                        VStack(alignment: .leading) {
                            Text("\(unprocessed.count) capture\(unprocessed.count == 1 ? "" : "s") to review").font(.headline).foregroundStyle(Palette.onCreative)
                            Text("Nothing changes until you apply").font(.subheadline).foregroundStyle(Palette.onCreative.opacity(0.8))
                        }
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(Palette.onCreative)
                    }
                    .padding(14).background(Palette.creative, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }.buttonStyle(.plain)
            }
            ForEach(ideas.prefix(compact ? 2 : 3)) { i in
                Button { model.push(.idea(i.id)) } label: {
                    ListRow(leading: nil, style: .init(symbol: "lightbulb", fill: Palette.creative, tint: Palette.onCreative), title: i.title,
                            subtitle: i.sourceLabel ?? Fmt.day(i.createdAt, ctx: model.ctx))
                }.buttonStyle(.plain)
            }
            if ideas.isEmpty && unprocessed.isEmpty { EmptyHint(text: "Capture anything with the + button.") }
        }
    }
}

// MARK: - Life at a glance

struct LifeAtAGlanceSection: View {
    @Environment(AppModel.self) private var model
    var rows: [String]
    var compact: Bool

    var body: some View {
        let lines = rows.compactMap(line).prefix(compact ? 4 : 8)
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Life at a glance") {
                Button { model.push(.money) } label: { Text("Money").font(.headline).foregroundStyle(Palette.primary).frame(minHeight: 44) }.buttonStyle(.plain)
            }
            Card {
                ForEach(Array(lines.enumerated()), id: \.offset) { i, l in
                    if i > 0 { Divider().overlay(Palette.separator) }
                    Button { l.action?() } label: {
                        HStack(spacing: 12) {
                            Image(systemName: l.symbol).foregroundStyle(Palette.primary).frame(width: 24)
                            Text(LocalizedStringKey(l.title)).foregroundStyle(Palette.text)
                            Spacer()
                            Text(l.value).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(l.value == "—" ? Palette.secondary : Palette.text)
                        }
                        .frame(minHeight: 40)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .combine)
                }
                if lines.isEmpty { EmptyHint(text: "Choose rows in Settings › Today layout.") }
            }
        }
    }

    private struct Line { var symbol: String; var title: String; var value: String; var action: (() -> Void)? }

    private func line(_ key: String) -> Line? {
        let s = model.snapshot
        let ctx = model.ctx
        let day = ctx.dayInterval(ctx.localDate(of: model.now))
        func latest(_ k: MeasurementKind) -> AmrDailyCore.Measurement? { s.measurements.filter { $0.kind == k }.max { $0.at < $1.at } }
        switch key {
        case "sleep":
            return Line(symbol: "bed.double", title: "Sleep", value: latest(.sleep).map { String(format: "%.1f h", $0.value) } ?? "—")
        case "steps":
            let today = s.measurements.filter { $0.kind == .steps && day.contains($0.at) }.map(\.value).max()
            return Line(symbol: "figure.walk", title: "Steps", value: today.map { "\(Int($0))" } ?? "—")
        case "water":
            guard let w = s.lifeItems.first(where: { $0.title.lowercased().contains("water") && !$0.archived }) else { return nil }
            let n = w.entries.filter { day.contains($0.at) }.map(\.value).reduce(0, +)
            return Line(symbol: "drop", title: "Water", value: "\(Int(n)) \(w.unit ?? "")", action: { model.push(.lifeItem(w.id)) })
        case "spending":
            let totals = Ledger.totals(s, in: day)
            let value = totals[s.preferences.currency].map(\.formatted) ?? Money.zero(s.preferences.currency).formatted
            return Line(symbol: "creditcard", title: "Spent today", value: value, action: { model.push(.money) })
        case "bills":
            let next = s.bills.min { $0.nextDue < $1.nextDue }
            return Line(symbol: "doc.text", title: "Next bill", value: next.map { "\($0.name) · \(Fmt.localDate($0.nextDue, ctx: ctx))" } ?? "—", action: { model.push(.money) })
        case "reminders":
            let n = s.reminders.filter { $0.status == .scheduled && day.contains($0.effectiveFireAt) }.count
            return Line(symbol: "bell", title: "Reminders today", value: "\(n)")
        case "study":
            guard let c = s.lifeItems.first(where: { $0.kind == .course && !$0.archived }) else { return nil }
            let v = c.entries.last?.value ?? 0
            return Line(symbol: "book", title: c.title, value: "\(Int(v))\(c.unit ?? "")", action: { model.push(.lifeItem(c.id)) })
        case "weight":
            guard let w = latest(.weight) else { return nil }
            return Line(symbol: "scalemass", title: "Weight", value: String(format: "%.1f %@", w.value, w.unit))
        case "goals":
            guard let g = s.savingsGoals.first else { return nil }
            return Line(symbol: "target", title: g.name, value: "\(g.saved.formatted) of \(g.target.formatted)", action: { model.push(.money) })
        default:
            return nil
        }
    }
}

// MARK: - Day log

struct DayLogSection: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let s = model.snapshot
        let day = model.ctx.dayInterval(model.ctx.localDate(of: model.now))
        let done = s.tasks.filter { $0.completedAt.map(day.contains) ?? false }
        let timers = s.timers.filter { day.contains($0.startedAt) && $0.kind == .focus }
        let focused = timers.reduce(0) { $0 + Int($1.elapsedSeconds(at: model.now) / 60) }
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Day log")
            Card {
                HStack { Text("Focused").foregroundStyle(Palette.secondary); Spacer(); Text(Fmt.minutes(focused)).bold().monospacedDigit().foregroundStyle(Palette.primary) }
                HStack { Text("Tasks done").foregroundStyle(Palette.secondary); Spacer(); Text("\(done.count)").bold().monospacedDigit().foregroundStyle(Palette.text) }
                ForEach(done.prefix(4)) { t in
                    Label(t.title, systemImage: "checkmark.circle").font(.subheadline).foregroundStyle(Palette.text)
                }
            }
            Button { model.sheet = .closeDay } label: { Label("Close the day", systemImage: "moon") }
                .buttonStyle(SoftButtonStyle())
                .accessibilityIdentifier("closeDayButton")
        }
    }
}

// MARK: - Prompts (F02, F08 follow-ups shown in place)

struct PromptBanners: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let s = model.snapshot
        if let p = ProcrastinationCheck.evaluate(s, now: model.now), s.promptsShown[p.promptKey] == nil, s.rule("A12").enabled {
            Card(fill: Palette.creative) {
                Text(p.question).font(.headline).foregroundStyle(Palette.onCreative)
                HStack(spacing: 8) {
                    ForEach(p.options, id: \.self) { o in
                        Button(o) {
                            model.perform("Answer check") { snap, env in
                                snap.markPromptShown(p.promptKey, at: env.now)
                                if o.lowercased().contains("start") || o.lowercased().contains("5") { _ = snap.startFocus(taskID: p.taskID, minutes: 5, env: env) }
                            }
                        }
                        .buttonStyle(ChipButtonStyle(selected: true, selectedFill: Palette.surface))
                    }
                }
            }
        }
        if let ctxSwitch = s.switchContext {
            Card(fill: Palette.progressSoft) {
                Text("Back to \(s.task(ctxSwitch.fromTaskID)?.title ?? "your task")?").font(.headline).foregroundStyle(Palette.progressText)
                if let step = ctxSwitch.nextStep { Text("Next step: \(step)").font(.subheadline).foregroundStyle(Palette.progressText) }
                Button("Return") { model.perform("Return from switch") { snap, env in _ = snap.returnFromSwitch(env: env) } }
                    .buttonStyle(PrimaryButtonStyle())
            }
        }
    }
}
