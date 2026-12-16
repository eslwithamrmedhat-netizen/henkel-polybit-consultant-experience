import SwiftUI
import AmrDailyCore

/// Live logger for sets (gym) and rounds (Muay Thai). Advancing the timer never records a set or round:
/// only a tap does. Rest timers are derived from the moment the set was marked done.
struct WorkoutLoggerView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let logID: UUID
    @State private var note = ""
    @State private var effort = 7
    @State private var showFinish = false
    @State private var edits: [UUID: (kg: String, reps: String)] = [:]

    var body: some View {
        NavigationStack {
            if let log = model.snapshot.log(logID) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        LiveHeader(log: log)
                        if !log.sets.isEmpty { setsSection(log) }
                        if !log.rounds.isEmpty { roundsSection(log) }
                        if log.sets.isEmpty && log.rounds.isEmpty {
                            Text("Free session. Add notes as you go and finish when you're done.").foregroundStyle(Palette.secondary)
                        }
                        notesSection(log)
                        if log.endedAt == nil {
                            HStack(spacing: 10) {
                                let paused = log.pauses.last.map { $0.end > model.now } ?? false
                                Button(paused ? "Resume" : "Pause") {
                                    model.perform(paused ? "Resume workout" : "Pause workout") { s, env in paused ? s.resumeWorkout(logID: log.id, env: env) : s.pauseWorkout(logID: log.id, env: env) }
                                }.buttonStyle(SoftButtonStyle())
                                Button("Finish") { showFinish = true }.buttonStyle(PrimaryButtonStyle())
                                    .accessibilityIdentifier("finishWorkout")
                            }
                        } else {
                            Label("Saved · \(log.activeMinutes ?? 0) min", systemImage: "checkmark.circle").foregroundStyle(Palette.primary)
                        }
                    }
                    .padding(Metrics.margin)
                }
                .background(Palette.canvas)
                .navigationTitle(log.title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
                .sheet(isPresented: $showFinish) {
                    VStack(spacing: 18) {
                        Text("How hard was it?").font(.title2.bold())
                        Stepper("Effort \(effort) of 10", value: $effort, in: 1...10)
                        Button("Save workout") {
                            model.perform("Finish workout", toast: "Workout saved") { s, env in s.finishWorkout(logID: log.id, effort: effort, env: env) }
                            showFinish = false
                            dismiss()
                        }.buttonStyle(PrimaryButtonStyle())
                    }
                    .padding(Metrics.margin)
                    .presentationDetents([.height(260)])
                }
            } else {
                EmptyHint(text: "This workout was removed.").padding()
            }
        }
    }

    private func restSeconds(for exercise: String, log: WorkoutLog) -> Int {
        model.snapshot.template(log.templateID)?.exercises.first { $0.name == exercise }?.restSeconds ?? 90
    }

    private func setsSection(_ log: WorkoutLog) -> some View {
        let groups = Dictionary(grouping: log.sets, by: \.exerciseName)
        let order = log.sets.map(\.exerciseName).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        let lastDone = log.sets.filter { $0.done && $0.at != nil }.max { $0.at! < $1.at! }
        return VStack(alignment: .leading, spacing: 14) {
            if let lastDone, let at = lastDone.at, log.endedAt == nil {
                TimelineView(.periodic(from: .now, by: 1)) { _ in
                    let rest = IntervalProgram.restRemaining(setDoneAt: at, restSeconds: restSeconds(for: lastDone.exerciseName, log: log), now: model.clock.now)
                    if rest > 0 {
                        HStack {
                            Image(systemName: "timer")
                            Text("Rest").font(.headline)
                            Spacer()
                            Text(Fmt.clock(rest)).font(.system(size: 34, weight: .bold, design: .rounded)).monospacedDigit()
                        }
                        .foregroundStyle(Palette.progressText)
                        .padding(16).background(Palette.progressFill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            ForEach(order, id: \.self) { name in
                Card {
                    HStack {
                        Text(name).font(.headline)
                        Spacer()
                        if let last = model.snapshot.lastSets(for: name).first(where: { !$0.isWarmup }) {
                            Text("Last: \(last.kg.map { String(format: "%g kg", $0) } ?? "") × \(last.reps ?? 0)").font(.caption).foregroundStyle(Palette.secondary)
                        }
                    }
                    ForEach((groups[name] ?? []).sorted { $0.index < $1.index }) { set in setRow(set, log: log) }
                }
            }
        }
    }

    private func setRow(_ set: SetLog, log: WorkoutLog) -> some View {
        let e = edits[set.id] ?? (set.kg.map { String(format: "%g", $0) } ?? "", set.reps.map(String.init) ?? "")
        return HStack(spacing: 10) {
            Text(set.isWarmup ? "W" : "\(set.index + 1)").font(.subheadline.weight(.bold)).frame(width: 28).foregroundStyle(set.isWarmup ? Palette.secondary : Palette.text)
            TextField("kg", text: Binding(get: { e.kg }, set: { edits[set.id] = ($0, edits[set.id]?.reps ?? e.reps) }))
                .keyboardType(.decimalPad).textFieldStyle(.roundedBorder).frame(width: 80)
            Text("×").foregroundStyle(Palette.secondary)
            TextField("reps", text: Binding(get: { e.reps }, set: { edits[set.id] = (edits[set.id]?.kg ?? e.kg, $0) }))
                .keyboardType(.numberPad).textFieldStyle(.roundedBorder).frame(width: 64)
            Spacer()
            Button {
                let kg = Double(e.kg.replacingOccurrences(of: ",", with: "."))
                let reps = Int(e.reps)
                model.perform("Complete set") { s, env in s.completeSet(logID: log.id, setID: set.id, kg: kg, reps: reps, env: env) }
            } label: {
                Image(systemName: set.done ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(set.done ? Palette.primary : Palette.secondary).frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .disabled(log.endedAt != nil)
            .accessibilityLabel(set.done ? "Set done" : "Mark set done")
        }
    }

    private func roundsSection(_ log: WorkoutLog) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Session log")
            ForEach(log.rounds.sorted { $0.index < $1.index }) { r in
                HStack(spacing: 14) {
                    IconBadge(symbol: symbol(r.kind), fill: r.done ? Palette.progressSoft : Palette.surfaceMuted, tint: r.done ? Palette.primary : Palette.secondary)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(r.kind.title) · round \(r.index + 1)").font(.headline)
                        Text("\(r.roundSeconds / 60) min · rest \(r.restSeconds)s").font(.subheadline).foregroundStyle(Palette.secondary)
                    }
                    Spacer()
                    Button { model.perform("Complete round") { s, _ in s.completeRound(logID: log.id, roundID: r.id) } } label: {
                        Image(systemName: r.done ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(r.done ? Palette.primary : Palette.secondary).frame(width: 44, height: 44)
                    }
                    .buttonStyle(.plain)
                    .disabled(r.done || log.endedAt != nil)
                    .accessibilityLabel(r.done ? "Round done" : "End round")
                }
                .padding(.vertical, 4)
            }
        }
    }

    private func symbol(_ k: RoundKind) -> String {
        switch k {
        case .warmup: "flame"
        case .footwork, .drill: "bolt"
        case .pads: "timer"
        case .bag: "figure.boxing"
        case .sparring, .clinch: "figure.martial.arts"
        case .shadow: "figure.kickboxing"
        case .conditioning: "heart"
        }
    }

    private func notesSection(_ log: WorkoutLog) -> some View {
        Card {
            Text("Notes").font(.headline)
            ForEach(Array(log.notes.enumerated()), id: \.offset) { _, n in Text("• \(n)").font(.subheadline) }
            HStack {
                TextField("What did you notice?", text: $note).textFieldStyle(.roundedBorder)
                Button("Add") { let t = note; note = ""; model.perform("Workout note") { s, _ in s.addWorkoutNote(logID: log.id, t) } }.disabled(note.nilIfEmpty == nil)
            }
            Button { model.captureKind = .idea; model.sheet = .capture } label: { Label("Capture an idea (keeps the workout running)", systemImage: "lightbulb") }.font(.subheadline)
        }
    }
}

private struct LiveHeader: View {
    @Environment(AppModel.self) private var model
    let log: WorkoutLog
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { _ in
            let now = log.endedAt ?? model.clock.now
            let elapsed = Int(now.timeIntervalSince(log.startedAt) - log.pauses.reduce(0) { $0 + min($1.end, now).timeIntervalSince($1.start) })
            HStack {
                Eyebrow(text: log.type.title, dot: log.endedAt == nil)
                Spacer()
                Text(Fmt.clock(max(0, elapsed)).count > 5 ? "\(elapsed / 60) min" : "\(elapsed / 60):\(String(format: "%02d", elapsed % 60)) elapsed")
                    .font(.subheadline.monospacedDigit()).foregroundStyle(Palette.secondary)
            }
        }
    }
}
