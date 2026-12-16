import SwiftUI
import AmrDailyCore

struct TaskDetailView: View {
    @Environment(AppModel.self) private var model
    let taskID: UUID
    @State private var nextStep = ""
    @State private var finishCriteria = ""
    @State private var newSubtask = ""
    @State private var deferOffers: [DeferralOffer] = []
    @State private var showDefer = false
    @State private var resumeNote = ""

    var body: some View {
        if let t = model.snapshot.task(taskID) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header(t)
                    if t.pinned { pinnedCard(t) }
                    actions(t)
                    if let g = ProcrastinationCheck.goodEnough(model.snapshot, taskID: t.id, now: model.now) {
                        Card(fill: Palette.progressSoft) {
                            Eyebrow(text: "Good enough?")
                            Text("Finish line: \(g.finishCriteria)").font(.headline).foregroundStyle(Palette.progressText)
                            Text(g.reason).font(.subheadline).foregroundStyle(Palette.progressText)
                            Button("Mark done") { model.completeTask(t.id) }.buttonStyle(PrimaryButtonStyle())
                        }
                    }
                    if !deferOffers.isEmpty { deferralCard(t) }
                    EstimateCard(task: t)
                    stepsCard(t)
                    subtasks(t)
                    history(t)
                }
                .padding(.horizontal, Metrics.margin)
                .padding(.bottom, 24)
            }
            .background(Palette.canvas)
            .navigationTitle("Task")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear { nextStep = t.nextStep ?? ""; finishCriteria = t.finishCriteria ?? ""; resumeNote = t.resumeNote ?? "" }
            .confirmationDialog("Why are you moving it?", isPresented: $showDefer, titleVisibility: .visible) {
                Button("I'm choosing to (deliberate)") { deferTask(t, .deliberate) }
                Button("Calendar conflict") { deferTask(t, .calendarConflict) }
                Button("Travel") { deferTask(t, .travel) }
                Button("Planned reschedule") { deferTask(t, .intentionalReschedule) }
            }
        } else {
            EmptyHint(text: "This task was removed.").padding()
        }
    }

    private func header(_ t: TaskItem) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Pill(text: t.status.rawValue.capitalized)
                if t.commitment == .iOwe { Pill(text: "I owe", fill: Palette.appointment, tint: Palette.onAppointment) }
                if t.commitment == .waitingFor { Pill(text: "Waiting for", fill: Palette.creative, tint: Palette.onCreative) }
                if let p = model.snapshot.project(t.projectID) { Pill(text: p.name, fill: Palette.surfaceMuted, tint: Palette.secondary) }
            }
            Text(t.title).font(.system(size: 30, weight: .bold)).foregroundStyle(Palette.text)
            if let d = t.hardDeadline { Label("Hard deadline \(Fmt.day(d, ctx: model.ctx)) \(model.ctx.hhmm(d))", systemImage: "flag").font(.subheadline).foregroundStyle(Palette.warning) }
            if let link = t.sourceLink, let url = URL(string: link) { Link(destination: url) { Label("Open source", systemImage: "link") }.font(.subheadline) }
        }
    }

    private func pinnedCard(_ t: TaskItem) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow(text: "Pinned", color: Palette.mint, dot: true)
            Text(t.finishCriteria ?? "Define what done looks like").font(.title3.weight(.semibold)).foregroundStyle(Palette.nowText)
            if let r = t.resumeNote { Text("Resume: \(r)").font(.subheadline).foregroundStyle(Palette.nowSecondary) }
            if let timer = model.snapshot.activeFocusTimer, timer.taskID == t.id { TimerStrip(timer: timer) }
        }
        .padding(Metrics.panelPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.nowPanel, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
    }

    private func actions(_ t: TaskItem) -> some View {
        VStack(spacing: 10) {
            if t.status.isOpen {
                if model.snapshot.activeFocusTimer?.taskID != t.id {
                    HStack(spacing: 10) {
                        Button { model.startFive(taskID: t.id) } label: { Label("Start 5 min", systemImage: "play.fill") }.buttonStyle(PrimaryButtonStyle())
                        Menu {
                            ForEach(model.snapshot.preferences.focusDurations, id: \.self) { m in
                                Button("\(m) minutes") { model.perform("Start focus", toast: "\(m) minutes started") { s, env in _ = s.startFocus(taskID: t.id, minutes: m, env: env) } }
                            }
                        } label: { Label("Focus", systemImage: "timer").frame(maxWidth: .infinity, minHeight: 52) }
                        .buttonStyle(SoftButtonStyle())
                    }
                }
                HStack(spacing: 10) {
                    Button { model.completeTask(t.id) } label: { Label("Done", systemImage: "checkmark") }.buttonStyle(SoftButtonStyle())
                    Button { showDefer = true } label: { Label("Move", systemImage: "arrow.uturn.right") }.buttonStyle(SoftButtonStyle())
                    Menu {
                        Button(t.pinned ? "Unpin" : "Pin as Now") {
                            model.perform(t.pinned ? "Unpin" : "Pin") { s, env in
                                if t.pinned { s.update(\.tasks, id: t.id) { $0.pinned = false } } else { s.pinTask(t.id, finishCriteria: t.finishCriteria, env: env) }
                            }
                        }
                        Button("Log progress") { model.perform("Progress", toast: "Progress noted") { s, env in s.recordProgress(t.id, note: nil, env: env) } }
                        Button("Waiting on someone") { model.perform("Waiting", toast: "Moved to Waiting for") { s, env in s.moveToWaiting(t.id, on: t.person, review: model.ctx.adding(days: 2, to: model.ctx.localDate(of: env.now)), env: env) } }
                        Button(t.status == .blocked ? "Unblock" : "Blocked") {
                            model.perform("Block") { s, env in t.status == .blocked ? s.unblockTask(t.id, env: env) : s.blockTask(t.id, reason: nil, env: env) }
                        }
                        Button("Drop", role: .destructive) { model.perform("Drop task", toast: "Dropped") { s, env in s.dropTask(t.id, env: env) } }
                    } label: { Label("More", systemImage: "ellipsis").frame(maxWidth: .infinity, minHeight: 52) }
                    .buttonStyle(SoftButtonStyle())
                }
            } else {
                Button("Reopen") { model.perform("Reopen") { s, env in s.reopenTask(t.id, env: env) } }.buttonStyle(SoftButtonStyle())
            }
        }
    }

    private func deferTask(_ t: TaskItem, _ reason: DeferralReason) {
        let planner = model.planner
        let gap = planner.gaps(on: planner.today, from: model.now, minMinutes: max(15, t.estimateMinutes ?? 15)).dropFirst().first
        let target = gap?.start ?? model.ctx.instant(on: model.ctx.adding(days: 1, to: planner.today), at: LocalTime(hour: 9))
        let offers = model.perform("Move task", toast: "Moved to \(Fmt.day(target, ctx: model.ctx)) \(model.ctx.hhmm(target))") { s, env in
            s.deferTask(t.id, to: target, reason: reason, env: env)
        }
        // A11: only after the second deliberate deferral; ordinary schedule changes never shame.
        if model.snapshot.rule("A11").enabled, case .offered = model.runAutomation("A11", origin: .schedule, occurrence: "A11:\(t.id):\(t.deferrals.count + 1)", fields: ["taskID": t.id.uuidString], present: false) {
            deferOffers = offers.isEmpty ? DeferralOffer.allCases : offers
        } else { deferOffers = [] }
    }

    private func deferralCard(_ t: TaskItem) -> some View {
        Card(fill: Palette.creative) {
            Text("Make it easier to start?").font(.headline).foregroundStyle(Palette.onCreative)
            if let step = FirstStepTemplates.suggestion(for: t) { Text("A first step: \(step)").font(.subheadline).foregroundStyle(Palette.onCreative) }
            ForEach(deferOffers, id: \.self) { o in
                Button(o.title) { apply(o, t) }.buttonStyle(ChipButtonStyle(selected: true, selectedFill: Palette.surface)).frame(maxWidth: .infinity, alignment: .leading)
            }
            Button("Not now") { deferOffers = [] }.font(.subheadline).foregroundStyle(Palette.onCreative).frame(minHeight: 44)
        }
    }

    private func apply(_ o: DeferralOffer, _ t: TaskItem) {
        switch o {
        case .shrink:
            let step = FirstStepTemplates.suggestion(for: t) ?? FirstStepTemplates.unclearOptions[0]
            model.perform("Make smaller", toast: "First step set") { s, _ in s.update(\.tasks, id: t.id) { $0.nextStep = step; $0.estimateMinutes = min($0.estimateMinutes ?? 10, 10) } }
        case .reserveGap:
            let planner = model.planner
            if let gap = planner.gaps(on: planner.today, from: model.now, minMinutes: 15).first {
                model.perform("Reserve gap", toast: "Reserved \(model.ctx.hhmm(gap.start))") { s, env in
                    _ = s.acceptCommitment(ProposedCommitment(title: t.title, start: gap.start, end: min(gap.end, gap.start.addingTimeInterval(Double(max(15, t.estimateMinutes ?? 25)) * 60)), area: t.area), kind: .flexible, category: .task, env: env)
                }
            } else { model.show("No gap of 15 minutes left today") }
        case .markDependency: model.perform("Blocked") { s, env in s.blockTask(t.id, reason: "Waiting on a dependency", env: env) }
        case .delegate: model.perform("Delegate") { s, env in s.moveToWaiting(t.id, on: t.person, review: model.ctx.adding(days: 3, to: model.ctx.localDate(of: env.now)), env: env) }
        case .drop: model.perform("Drop", toast: "Dropped") { s, env in s.dropTask(t.id, env: env) }
        }
        deferOffers = []
    }

    private func stepsCard(_ t: TaskItem) -> some View {
        Card {
            Text("Next step").font(.headline)
            TextField("The smallest visible action", text: $nextStep, axis: .vertical).textFieldStyle(.roundedBorder)
            Text("Finish line").font(.headline)
            TextField("What makes this done", text: $finishCriteria, axis: .vertical).textFieldStyle(.roundedBorder)
            Text("Resume note").font(.headline)
            TextField("Where you stopped", text: $resumeNote, axis: .vertical).textFieldStyle(.roundedBorder)
            Button("Save") {
                model.perform("Edit task", toast: "Saved") { s, env in
                    s.update(\.tasks, id: t.id) {
                        $0.nextStep = nextStep.nilIfEmpty; $0.finishCriteria = finishCriteria.nilIfEmpty
                    }
                    if resumeNote != (t.resumeNote ?? "") { s.saveResumeNote(taskID: t.id, lastAction: "Edited", nextStep: resumeNote.nilIfEmpty, route: "task/\(t.id)", env: env) }
                    s.update(\.tasks, id: t.id) { $0.resumeNote = resumeNote.nilIfEmpty }
                }
            }
            .buttonStyle(SoftButtonStyle())
        }
    }

    private func subtasks(_ t: TaskItem) -> some View {
        Card {
            Text("Subtasks").font(.headline)
            ForEach(t.subtasks) { st in
                Button {
                    model.perform("Subtask") { s, _ in s.update(\.tasks, id: t.id) { task in
                        if let i = task.subtasks.firstIndex(where: { $0.id == st.id }) { task.subtasks[i].done.toggle() }
                    } }
                } label: {
                    Label(st.title, systemImage: st.done ? "checkmark.circle.fill" : "circle").foregroundStyle(st.done ? Palette.secondary : Palette.text).frame(minHeight: 40, alignment: .leading)
                }.buttonStyle(.plain)
            }
            HStack {
                TextField("Add a subtask", text: $newSubtask).textFieldStyle(.roundedBorder)
                Button("Add") {
                    let title = newSubtask; newSubtask = ""
                    model.perform("Add subtask") { s, env in s.update(\.tasks, id: t.id) { $0.subtasks.append(Subtask(id: env.ids.next(), title: title)) } }
                }.disabled(newSubtask.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }

    private func history(_ t: TaskItem) -> some View {
        Card {
            Text("Activity").font(.headline)
            ForEach(t.activity.suffix(8).reversed()) { e in
                HStack {
                    Text(e.kind.rawValue.capitalized).font(.subheadline)
                    if let n = e.note { Text(n).font(.subheadline).foregroundStyle(Palette.secondary).lineLimit(1) }
                    Spacer()
                    Text("\(Fmt.day(e.at, ctx: model.ctx)) \(model.ctx.hhmm(e.at))").font(.caption).foregroundStyle(Palette.secondary)
                }
            }
            if t.deliberateDeferralCount > 0 { Text("Moved deliberately \(t.deliberateDeferralCount)×").font(.caption).foregroundStyle(Palette.secondary) }
        }
    }
}

/// F04: estimate from my own completed history, shown with its sample count and exclusions.
struct EstimateCard: View {
    @Environment(AppModel.self) private var model
    let task: TaskItem
    @State private var showDetail = false

    var body: some View {
        let p = model.snapshot.preferences
        let est = DurationEstimator.estimate(samples: DurationEstimator.samples(from: model.snapshot), group: DurationGroup(activity: task.activityType, subtype: task.subtype),
                                             minimum: p.estimateMinimumSamples, window: p.estimateWindow, userEstimate: task.estimateMinutes)
        Card(fill: Palette.surface) {
            HStack {
                Text("Time estimate").font(.headline)
                Spacer()
                Button(showDetail ? "Hide" : "Why?") { showDetail.toggle() }.font(.subheadline)
            }
            Text(est.label).font(.subheadline).foregroundStyle(Palette.secondary)
            if let median = est.median {
                HStack(spacing: 10) {
                    Button("Keep \(task.estimateMinutes ?? median)") { model.show("Kept your estimate") }.buttonStyle(SoftButtonStyle())
                    if median != task.estimateMinutes {
                        Button("Use \(median) minutes") { model.perform("Use estimate", toast: "Estimate set to \(median) min") { s, env in s.acceptEstimate(task.id, minutes: median, env: env) } }
                            .buttonStyle(PrimaryButtonStyle())
                    }
                }
                if let orig = task.originalEstimateMinutes, orig != task.estimateMinutes { Text("Original estimate: \(orig) min").font(.caption).foregroundStyle(Palette.secondary) }
            }
            if showDetail {
                ForEach(Array(est.used.enumerated()), id: \.offset) { _, s in
                    Text("\(Fmt.day(s.completedAt, ctx: model.ctx)) · \(s.minutes) min").font(.caption).foregroundStyle(Palette.text)
                }
                ForEach(Array(est.excluded.enumerated()), id: \.offset) { _, s in
                    Text("Excluded \(Fmt.day(s.completedAt, ctx: model.ctx)): \(s.exclusionReason ?? "")").font(.caption).foregroundStyle(Palette.secondary)
                }
            }
        }
    }
}
