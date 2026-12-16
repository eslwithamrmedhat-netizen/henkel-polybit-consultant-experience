import SwiftUI
import AmrDailyCore

struct TrainingView: View {
    @Environment(AppModel.self) private var model
    @State private var selected: LocalDate?

    var body: some View {
        let ctx = model.ctx
        let planner = model.planner
        let week = ctx.weekInterval(containing: model.now)
        let days = (0..<7).map { ctx.adding(days: $0, to: ctx.localDate(of: week.start)) }
        let day = selected ?? planner.today
        let s = model.snapshot
        let live = s.workoutLogs.first { $0.endedAt == nil && $0.source == .manual }
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top) {
                    ScreenTitle(title: "Training", subtitle: "\(Fmt.day(model.now, ctx: ctx)) · \(ctx.hhmm(model.now))")
                    Spacer()
                    CircleIconButton(symbol: "calendar", label: "Weekly plan") { selected = nil }
                    Menu {
                        ForEach(s.templates) { t in Button(t.name) { start(templateID: t.id, type: t.type, title: t.name) } }
                        Button("Football") { start(templateID: nil, type: .football, title: "Football") }
                        Button("Cardio") { start(templateID: nil, type: .cardio, title: "Cardio") }
                    } label: {
                        Image(systemName: "plus").font(.system(size: 18, weight: .semibold)).foregroundStyle(Palette.primary)
                            .frame(width: 48, height: 48).background(Palette.progressSoft, in: Circle())
                    }
                    .accessibilityLabel("Log a workout")
                }
                HStack(spacing: 4) {
                    ForEach(days, id: \.self) { d in
                        let isSel = d == day
                        let has = !planner.sessions(on: d).isEmpty
                        Button { selected = d } label: {
                            VStack(spacing: 4) {
                                Text(Fmt.weekdayLong(ctx.startOfDay(d), ctx: ctx).prefix(1)).font(.caption)
                                Text("\(d.day)").font(.title3.weight(.bold)).monospacedDigit()
                                Circle().fill(has ? (isSel ? Palette.onPrimary : Palette.secondary) : .clear).frame(width: 5, height: 5)
                            }
                            .foregroundStyle(isSel ? Palette.onPrimary : Palette.text)
                            .frame(maxWidth: .infinity, minHeight: 72)
                            .background(isSel ? Palette.primary : .clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }.buttonStyle(.plain)
                    }
                }
                if let live { LiveWorkoutCard(log: live) }
                ForEach(planner.sessions(on: day)) { session in SessionCard(session: session) }
                if planner.sessions(on: day).isEmpty && live == nil { EmptyHint(text: "Nothing planned this day.") }
                reviewImports
                let adh = TrainingAdvisor.adherence(s, week: week)
                HStack(spacing: 10) {
                    Image(systemName: "calendar").foregroundStyle(Palette.primary)
                    Text("This week").font(.headline)
                    Text("\(adh.done) complete · \(max(0, adh.planned - adh.done)) left").font(.subheadline).foregroundStyle(Palette.secondary)
                    Spacer()
                }
                .padding(16).background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                recent
                // Personal tracking sits next to training, as on the design board.
                LifeAtAGlanceSection(rows: ["sleep", "steps", "water", "weight", "spending", "study"], compact: false)
            }
            .padding(.horizontal, Metrics.margin)
            .padding(.top, 8)
        }
        .background(Palette.canvas)
        .toolbar(.hidden, for: .navigationBar)
    }

    private func start(templateID: UUID?, type: TrainingType, title: String) {
        let log = model.perform("Start workout") { s, env in s.startWorkout(sessionID: nil, templateID: templateID, type: type, title: title, env: env) }
        model.sheet = .logger(log.id)
    }

    @ViewBuilder private var reviewImports: some View {
        let pending = model.snapshot.workoutLogs.filter { $0.matchState == .needsReview }
        if !pending.isEmpty {
            SectionHeader("Imported to review")
            ForEach(pending) { imp in
                let match = WorkoutMatcher.match(imp, in: model.snapshot.workoutLogs.filter { $0.source == .manual })
                Card(fill: Palette.creative) {
                    Text("\(imp.title) from \(imp.sourceName ?? imp.source.rawValue)").font(.headline).foregroundStyle(Palette.onCreative)
                    Text("\(Fmt.day(imp.startedAt, ctx: model.ctx)) \(model.ctx.hhmm(imp.startedAt))\(imp.activeMinutes.map { " · \($0) min" } ?? "")").font(.subheadline).foregroundStyle(Palette.onCreative)
                    HStack {
                        if let manual = match.manualID {
                            Button("Same as my log") { model.perform("Link workout", toast: "Linked. Counted once.") { s, _ in s.resolveWorkoutMatch(importedID: imp.id, manualID: manual, accept: true) } }
                                .buttonStyle(SoftButtonStyle(fill: Palette.surface, foreground: Palette.onCreative))
                        }
                        Button("Separate workout") { model.perform("Keep separate") { s, _ in s.resolveWorkoutMatch(importedID: imp.id, manualID: nil, accept: false) } }
                            .buttonStyle(SoftButtonStyle(fill: Palette.surface, foreground: Palette.onCreative))
                    }
                }
            }
        }
    }

    @ViewBuilder private var recent: some View {
        let logs = model.snapshot.displayedWorkouts.filter { $0.endedAt != nil }.sorted { $0.startedAt > $1.startedAt }.prefix(6)
        if !logs.isEmpty {
            SectionHeader("Recent")
            ForEach(Array(logs)) { log in
                ListRow(leading: nil, style: .of(log.type), title: log.title,
                        subtitle: "\(Fmt.day(log.startedAt, ctx: model.ctx)) · \(log.activeMinutes.map { "\($0) min" } ?? "")\(log.source == .manual ? "" : " · \(log.sourceName ?? log.source.rawValue)")",
                        chevron: false)
            }
        }
    }
}

struct SessionCard: View {
    @Environment(AppModel.self) private var model
    let session: PlannedSession
    var body: some View {
        let ctx = model.ctx
        Card {
            HStack(spacing: 14) {
                IconBadge(.of(session.type))
                VStack(alignment: .leading, spacing: 2) {
                    Text(session.title).font(.headline)
                    Text("\(ctx.hhmm(session.start))–\(ctx.hhmm(session.end))\(session.leaveAt.map { " · leave \(ctx.hhmm($0))" } ?? "")\(session.isFixedClass ? " · class" : "")")
                        .font(.subheadline).foregroundStyle(Palette.secondary)
                    if let v = model.snapshot.template(session.templateID)?.versions.first(where: { $0.id == session.versionID }) {
                        Text("Version: \(v.label) · \(v.durationMinutes) min").font(.caption).foregroundStyle(Palette.primary)
                    }
                }
                Spacer()
                Pill(text: session.status.rawValue.capitalized)
            }
            if let pack = session.packReminder { Label(pack, systemImage: "bag").font(.subheadline).foregroundStyle(Palette.secondary) }
            let plan = exercises
            if !plan.isEmpty {
                Divider().overlay(Palette.separator)
                ForEach(plan) { e in
                    HStack(alignment: .firstTextBaseline) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(e.name).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.text)
                            Text(previous(e)).font(.caption).foregroundStyle(Palette.secondary).monospacedDigit()
                        }
                        Spacer()
                        Text("\(e.workingSets) × \(e.targetReps.map(String.init) ?? "—")").font(.subheadline.weight(.semibold))
                            .foregroundStyle(Palette.primary).monospacedDigit()
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if session.status == .planned || session.status == .moved {
                HStack(spacing: 10) {
                    Button("Adjust") { model.sheet = .adjustWorkout(session.id) }.buttonStyle(SoftButtonStyle()).accessibilityIdentifier("adjustWorkout")
                    Button { let log = model.perform("Start workout") { s, env in s.startWorkout(sessionID: session.id, env: env) }; model.sheet = .logger(log.id) } label: { Label("Start", systemImage: "play.fill") }
                        .buttonStyle(PrimaryButtonStyle())
                }
            }
        }
    }
}

extension SessionCard {
    /// The exercises in the planned version of this session's routine.
    var exercises: [ExerciseTemplate] {
        guard let t = model.snapshot.template(session.templateID) else { return [] }
        guard let v = t.versions.first(where: { $0.id == session.versionID }) else { return Array(t.exercises.prefix(6)) }
        return v.exerciseIDs.compactMap { id in t.exercises.first { $0.id == id } }
    }

    func previous(_ e: ExerciseTemplate) -> String {
        let sets = model.snapshot.lastSets(for: e.name)
        guard let top = sets.max(by: { ($0.kg ?? 0) < ($1.kg ?? 0) }) else { return String(localized: "No previous session") }
        let kg = top.kg.map { $0.truncatingRemainder(dividingBy: 1) == 0 ? String(format: "%.0f", $0) : String(format: "%.1f", $0) } ?? "—"
        return "Previous session · \(kg) kg × \(top.reps ?? 0) reps"
    }
}

struct LiveWorkoutCard: View {
    @Environment(AppModel.self) private var model
    let log: WorkoutLog
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let now = model.clock.now
            let elapsed = Int(now.timeIntervalSince(log.startedAt) - log.pauses.reduce(0) { $0 + $1.duration })
            let step = log.rounds.isEmpty ? nil : IntervalProgram.step(rounds: log.rounds, elapsed: elapsed)
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Eyebrow(text: log.type.title, dot: true)
                    Spacer()
                    Text("\(elapsed / 60) min elapsed").font(.subheadline).foregroundStyle(Palette.secondary).monospacedDigit()
                }
                if let step {
                    HStack(spacing: 18) {
                        ZStack {
                            let total = Double(step.phase == .rest ? (log.rounds.first?.restSeconds ?? 60) : (log.rounds.first?.roundSeconds ?? 180))
                            ProgressRing(progress: 1 - Double(step.remainingSeconds) / max(1, total))
                            VStack(spacing: 0) {
                                Text(Fmt.clock(step.remainingSeconds)).font(.system(size: 30, weight: .bold, design: .rounded)).monospacedDigit()
                                Text("remaining").font(.caption).foregroundStyle(Palette.secondary)
                            }
                        }
                        .frame(width: 130, height: 130)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(step.label).font(.title3.weight(.bold))
                            Text(step.phase == .rest ? "Rest" : "Work").font(.subheadline).foregroundStyle(Palette.secondary)
                        }
                    }
                } else {
                    Text(log.title).font(.title3.weight(.bold))
                    Text("\(log.sets.filter(\.done).count) of \(log.sets.count) sets done").foregroundStyle(Palette.secondary)
                }
                Button("Open logger") { model.sheet = .logger(log.id) }.buttonStyle(PrimaryButtonStyle())
            }
            .padding(Metrics.panelPadding)
            .background(Palette.progressSoft, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
        }
    }
}

/// F06: Full / Short / Minimum, chosen from the real window. The baseline stays visible.
struct AdjustWorkoutView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let sessionID: UUID

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let fit = WorkoutFitter(snapshot: model.snapshot, ctx: model.ctx, now: model.now).fit(sessionID: sessionID) {
                        Text(fit.explanation).font(.body).foregroundStyle(Palette.secondary)
                        HStack {
                            stat("\(fit.availableMinutes)", "min available")
                            stat("\(fit.overheadMinutes)", "min travel and change")
                            stat("\(fit.trainingMinutes)", "min to train")
                        }
                        ForEach(fit.options) { o in
                            Button { choose(o, fit: fit) } label: {
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(o.title).font(.headline).foregroundStyle(o.recommended ? Palette.onPrimary : Palette.text)
                                        Text(o.detail).font(.subheadline).foregroundStyle(o.recommended ? Palette.onPrimary.opacity(0.85) : Palette.secondary)
                                    }
                                    Spacer()
                                    if o.versionID != nil && o.versionID == fit.plannedVersionID { Pill(text: "Planned") }
                                    if o.recommended { Image(systemName: "checkmark.circle.fill").foregroundStyle(Palette.onPrimary) }
                                }
                                .padding(16)
                                .background(o.recommended ? Palette.primary : Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    } else {
                        EmptyHint(text: "This session is no longer planned.")
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Adjust workout")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }

    private func stat(_ v: String, _ l: String) -> some View {
        VStack(spacing: 2) { Text(v).font(.title2.bold()).monospacedDigit(); Text(LocalizedStringKey(l)).font(.caption).foregroundStyle(Palette.secondary).multilineTextAlignment(.center) }
            .frame(maxWidth: .infinity).padding(.vertical, 10).background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: 14))
    }

    private func choose(_ o: WorkoutFitOption, fit: WorkoutFitResult) {
        switch o.kind {
        case .version:
            if let v = o.versionID { model.perform("Choose version", toast: "\(o.title) selected") { s, env in s.chooseWorkoutVersion(sessionID: sessionID, versionID: v, env: env) } }
        case .otherSlot:
            if let span = o.span { model.perform("Move session", toast: "Moved to \(model.ctx.hhmm(span.start))") { s, env in _ = s.moveSession(sessionID, to: span.start, env: env) } }
        case .rest:
            model.perform("Rest day", toast: "Rest it is") { s, env in s.restSession(sessionID, reason: "Not enough time", env: env) }
        case .keepFixedClass:
            model.show("Class time kept")
        }
        dismiss()
    }
}
