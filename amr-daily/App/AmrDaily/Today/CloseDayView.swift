import SwiftUI
import AmrDailyCore

struct CloseDayView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var choices: [UUID: CloseChoice] = [:]
    @State private var index = 0
    @State private var firstStep = ""

    var body: some View {
        let ctx = model.ctx
        let date = ctx.localDate(of: model.now)
        let summary = Rhythm.closeSummary(model.snapshot, ctx: ctx, date: date)
        let total = summary.completed.count + summary.open.count
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("\(Fmt.weekdayLong(model.now, ctx: ctx)) · \(ctx.hhmm(model.now))").font(.subheadline).foregroundStyle(Palette.secondary)
                    StatTriplet(items: [("\(summary.completed.count) / \(total)", "Tasks done"), ("\(summary.ideasCaptured)", "Ideas saved"), trainingStat(date)])
                    SectionHeader("What happened") {
                        Button("Day log") { dismiss(); model.tab = .today }.font(.subheadline.weight(.semibold))
                    }
                    Card {
                        row("Focused work", Fmt.minutes(summary.actualMinutes), highlight: true)
                        row("Planned", Fmt.minutes(summary.plannedMinutes))
                        row("Study", Fmt.minutes(summary.studyMinutes))
                        row("Spent today", summary.spent[model.snapshot.preferences.currency]?.formatted ?? Money.zero(model.snapshot.preferences.currency).formatted)
                    }
                    if !summary.open.isEmpty {
                        SectionHeader("Make a decision") { Text("\(min(index + 1, summary.open.count)) of \(summary.open.count)").font(.subheadline.weight(.semibold)).foregroundStyle(Palette.primary) }
                        if index < summary.open.count {
                            let item = summary.open[index]
                            decisionCard(item)
                        } else {
                            Card(fill: Palette.progressSoft) { Label("All decided", systemImage: "checkmark.circle").foregroundStyle(Palette.progressText) }
                        }
                    }
                    Eyebrow(text: "First step tomorrow")
                    TextField("Open the notes and list the missing details", text: $firstStep, axis: .vertical)
                        .padding(16).background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .accessibilityIdentifier("firstStepField")
                    HStack(spacing: 12) {
                        Button("Later") { dismiss() }.buttonStyle(SoftButtonStyle(fill: Palette.surfaceMuted))
                        Button("Save review") { save(date: date, summary: summary) }.buttonStyle(PrimaryButtonStyle())
                            .accessibilityIdentifier("saveReview")
                    }
                    Button("Skip today (keeps everything as it is)") {
                        model.perform("Skip day close", toast: "Skipped. Nothing was changed.") { s, env in _ = s.closeDay(date, choices: [:], firstStepTomorrow: nil, skipped: true, env: env) }
                        dismiss()
                    }
                    .font(.footnote).foregroundStyle(Palette.secondary).frame(maxWidth: .infinity, minHeight: 44)
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Close the day")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            .onAppear {
                for item in summary.open where choices[item.taskID] == nil { choices[item.taskID] = item.suggestion }
            }
        }
    }

    /// Minutes trained today; before any workout is logged, the planned minutes.
    private func trainingStat(_ date: LocalDate) -> (String, String) {
        let day = model.ctx.dayInterval(date)
        let done = model.snapshot.workoutLogs.filter { day.contains($0.startedAt) && $0.endedAt != nil }.compactMap(\.activeMinutes).reduce(0, +)
        if done > 0 { return ("\(done) min", "Training") }
        let planned = model.planner.sessions(on: date).reduce(0) { $0 + $1.span.minutes }
        return planned > 0 ? ("\(planned) min", "Training planned") : ("—", "Training")
    }

    private func row(_ label: String, _ value: String, highlight: Bool = false) -> some View {
        HStack {
            Text(LocalizedStringKey(label)).foregroundStyle(Palette.secondary)
            Spacer()
            Text(value).font(.body.weight(.bold)).monospacedDigit().foregroundStyle(highlight ? Palette.primary : Palette.text)
        }
        .frame(minHeight: 36)
    }

    private func decisionCard(_ item: Rhythm.DayCloseItem) -> some View {
        let t = model.snapshot.task(item.taskID)
        return VStack(alignment: .leading, spacing: 12) {
            Text(item.title).font(.title3.weight(.bold)).foregroundStyle(Palette.onCreative)
            Text([t?.hardDeadline == nil ? "No fixed deadline" : "Has a deadline", t?.estimateMinutes.map { "Estimated \($0) min" }].compactMap { $0 }.joined(separator: " · "))
                .font(.subheadline).foregroundStyle(Palette.onCreative.opacity(0.85))
            HStack(spacing: 8) {
                ForEach([CloseChoice.keep, .move, .wait, .drop], id: \.self) { c in
                    Button(c.rawValue.capitalized) {
                        choices[item.taskID] = c
                        withAnimation { index += 1 }
                    }
                    .font(.headline)
                    .foregroundStyle(Palette.onCreative)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .background((choices[item.taskID] == c ? Palette.surface : Palette.surface.opacity(0.7)), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(choices[item.taskID] == c ? Palette.onCreative : .clear, lineWidth: 1.5))
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(Metrics.panelPadding)
        .background(Palette.creative, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }

    private func save(date: LocalDate, summary: Rhythm.DayCloseSummary) {
        let final = choices.filter { id, _ in summary.open.contains { $0.taskID == id } }
        model.perform("Close the day", toast: "Day closed. See you tomorrow.") { s, env in
            _ = s.closeDay(date, choices: final, firstStepTomorrow: firstStep.nilIfEmpty, env: env)
        }
        dismiss()
    }
}

// MARK: - Ask my day

struct AskMyDayView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var result: AskResult?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Answers come only from what's saved on this iPhone, with the records they used.").font(.subheadline).foregroundStyle(Palette.secondary)
                    ForEach(AskMyDay.Question.allCases, id: \.self) { q in
                        Button { result = AskMyDay.answer(q, snapshot: model.snapshot, ctx: model.ctx, now: model.now) } label: {
                            HStack { Text(q.rawValue).font(.headline).foregroundStyle(Palette.text); Spacer(); Image(systemName: "chevron.right").foregroundStyle(Palette.secondary) }
                                .padding(14).frame(minHeight: 52)
                                .background(result?.question == q.rawValue ? Palette.progressSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }.buttonStyle(.plain)
                    }
                    if let r = result {
                        Card(fill: Palette.progressSoft) {
                            Text(r.question).font(.headline).foregroundStyle(Palette.progressText)
                            if r.lines.isEmpty { Text("Nothing found.").foregroundStyle(Palette.progressText) }
                            ForEach(r.lines, id: \.self) { Text("• \($0)").font(.body).foregroundStyle(Palette.progressText) }
                            Text(r.coverage).font(.caption).foregroundStyle(Palette.secondary)
                            ForEach(r.refs.filter { $0.kind == .task }, id: \.self) { ref in
                                if let t = model.snapshot.task(ref.id) {
                                    Button("Open \(t.title)") { dismiss(); model.push(.task(t.id), on: .today); model.tab = .today }.font(.subheadline)
                                }
                            }
                        }
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Ask my day")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}

// MARK: - Search

struct SearchView: View {
    @Environment(AppModel.self) private var model
    @State private var query = ""
    @State private var area: Area?

    var body: some View {
        let hits = query.count < 2 ? [] : SearchIndex.search(query, in: model.snapshot, area: area)
        List {
            Picker("Area", selection: $area) {
                Text("All").tag(Area?.none)
                Text("Work").tag(Area?.some(.work))
                Text("Personal").tag(Area?.some(.personal))
            }
            .pickerStyle(.segmented)
            .listRowBackground(Color.clear)
            ForEach(hits) { h in
                Button { open(h) } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack { Text(h.title).font(.headline).foregroundStyle(Palette.text); Spacer(); Text(h.ref.kind.rawValue).font(.caption).foregroundStyle(Palette.secondary) }
                        if !h.snippet.isEmpty { Text(h.snippet).font(.subheadline).foregroundStyle(Palette.secondary).lineLimit(2) }
                    }
                }
            }
            if query.count >= 2 && hits.isEmpty { Text("No matches in English or Arabic.").foregroundStyle(Palette.secondary) }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search everything · ابحث")
        .navigationTitle("Search")
    }

    private func open(_ h: SearchHit) {
        switch h.ref.kind {
        case .task: model.push(.task(h.ref.id))
        case .idea: model.push(.idea(h.ref.id))
        case .meeting: model.push(.meeting(h.ref.id))
        case .experiment: model.push(.experiment(h.ref.id))
        case .capture: model.sheet = .reviewCapture(h.ref.id)
        case .lifeItem: model.push(.lifeItem(h.ref.id))
        case .expense: model.push(.money)
        default: break
        }
    }
}
