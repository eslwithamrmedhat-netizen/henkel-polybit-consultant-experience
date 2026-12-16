import SwiftUI
import AmrDailyCore

struct IdeasView: View {
    @Environment(AppModel.self) private var model
    enum Segment: String, CaseIterable { case inbox = "Inbox", starred = "Starred", experiments = "Experiments", archive = "Archive" }
    @State private var segment: Segment = .inbox

    var body: some View {
        let s = model.snapshot
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top) {
                    ScreenTitle(title: "Ideas", subtitle: "\(s.ideas.filter { $0.stage != .archived }.count) open · \(s.captures.filter { $0.state == .unprocessed }.count) to review")
                    Spacer()
                    CircleIconButton(symbol: "magnifyingglass", label: "Search") { model.push(.search) }
                    CircleIconButton(symbol: "plus", label: "Capture", fill: Palette.progressSoft, tint: Palette.primary) { model.captureKind = .idea; model.sheet = .capture }
                }
                Picker("Show", selection: $segment) {
                    ForEach(Segment.allCases, id: \.self) { Text(LocalizedStringKey($0.rawValue)).tag($0) }
                }
                .pickerStyle(.segmented)
                switch segment {
                case .inbox: inbox
                case .starred: list(s.ideas.filter { $0.starred && $0.stage != .archived })
                case .experiments: experiments
                case .archive: list(s.ideas.filter { $0.stage == .archived })
                }
            }
            .padding(.horizontal, Metrics.margin)
            .padding(.top, 8)
        }
        .background(Palette.canvas)
        .toolbar(.hidden, for: .navigationBar)
    }

    @ViewBuilder private var inbox: some View {
        let s = model.snapshot
        let captures = s.captures.filter { $0.state == .unprocessed }.sorted { $0.createdAt > $1.createdAt }
        if !captures.isEmpty {
            SectionHeader("To review")
            ForEach(captures) { c in
                Button { model.sheet = .reviewCapture(c.id) } label: {
                    HStack(alignment: .top, spacing: 12) {
                        IconBadge(symbol: c.source == .dictation || c.source == .voiceDebrief ? "waveform" : "tray.and.arrow.down", fill: Palette.creative, tint: Palette.onCreative)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(c.workingText).font(.body).foregroundStyle(Palette.text).lineLimit(3).multilineTextAlignment(.leading)
                            Text([c.context.label, "\(Fmt.day(c.createdAt, ctx: model.ctx)) \(model.ctx.hhmm(c.createdAt))"].compactMap { $0 }.joined(separator: " · "))
                                .font(.caption).foregroundStyle(Palette.secondary)
                        }
                        Spacer()
                    }
                    .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }.buttonStyle(.plain)
            }
        }
        let clusters = ExperimentBuilder.clusters(in: s)
        if let cluster = clusters.first {
            Card(fill: Palette.creative) {
                Eyebrow(text: "These ideas connect", color: Palette.onCreative)
                ForEach(cluster.ideaIDs, id: \.self) { id in Text("• \(s.idea(id)?.title ?? "")").font(.subheadline).foregroundStyle(Palette.onCreative) }
                Text(cluster.reasons.joined(separator: " · ")).font(.caption).foregroundStyle(Palette.onCreative.opacity(0.8))
                Button("Make an experiment") { model.sheet = .newExperiment(cluster.ideaIDs) }
                    .buttonStyle(PrimaryButtonStyle(fill: Palette.onCreative, foreground: Palette.creative))
            }
        }
        SectionHeader("Ideas")
        list(s.ideas.filter { $0.stage != .archived })
    }

    @ViewBuilder private func list(_ ideas: [Idea]) -> some View {
        if ideas.isEmpty { EmptyHint(text: "Nothing here yet.") }
        ForEach(ideas.sorted { ($0.starred ? 0 : 1, $1.createdAt) < ($1.starred ? 0 : 1, $0.createdAt) }) { i in
            Button { model.push(.idea(i.id)) } label: { IdeaRow(idea: i) }.buttonStyle(.plain)
        }
    }

    @ViewBuilder private var experiments: some View {
        let s = model.snapshot
        if s.experiments.isEmpty { EmptyHint(text: "Connect two or more ideas into a small test. Suggestions appear in Inbox.") }
        ForEach(s.experiments.sorted { $0.createdAt > $1.createdAt }) { e in
            Button { model.push(.experiment(e.id)) } label: {
                ListRow(leading: nil, style: .init(symbol: "flask", fill: Palette.learning, tint: Palette.onLearning), title: e.title,
                        subtitle: "\(e.status.rawValue.capitalized) · \(e.ideaIDs.count) ideas")
            }.buttonStyle(.plain)
        }
    }
}

struct IdeaRow: View {
    @Environment(AppModel.self) private var model
    let idea: Idea
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            IconBadge(symbol: "lightbulb", fill: Palette.creative, tint: Palette.onCreative)
            VStack(alignment: .leading, spacing: 3) {
                Text(idea.title).font(.headline).foregroundStyle(Palette.text).multilineTextAlignment(.leading)
                Text([idea.sourceLabel, model.snapshot.project(idea.projectID)?.name, idea.stage == .inbox ? nil : idea.stage.rawValue.capitalized].compactMap { $0 }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(Palette.secondary)
                if !idea.tags.isEmpty { Text(idea.tags.map { "#\($0)" }.joined(separator: " ")).font(.caption).foregroundStyle(Palette.primary) }
            }
            Spacer()
            if idea.starred { Image(systemName: "star.fill").foregroundStyle(Palette.onCreative).accessibilityLabel("Starred") }
        }
        .padding(14)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct IdeaDetailView: View {
    @Environment(AppModel.self) private var model
    let ideaID: UUID
    @State private var followUp = ""

    var body: some View {
        if let i = model.snapshot.idea(ideaID) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(i.title).font(.system(size: 28, weight: .bold))
                    if !i.body.isEmpty && i.body != i.title { Text(i.body).foregroundStyle(Palette.text) }
                    if let src = i.sourceLabel { Text(src).font(.caption).foregroundStyle(Palette.secondary) }
                    Picker("Stage", selection: Binding(get: { i.stage }, set: { st in model.perform("Idea stage") { s, env in s.setIdeaStage(i.id, st, env: env) } })) {
                        ForEach(IdeaStage.allCases, id: \.self) { Text($0.rawValue.capitalized).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    HStack(spacing: 10) {
                        Button { model.perform("Star") { s, _ in s.toggleStar(i.id) } } label: { Label(i.starred ? "Starred" : "Star", systemImage: i.starred ? "star.fill" : "star") }
                            .buttonStyle(SoftButtonStyle(fill: Palette.creative, foreground: Palette.onCreative))
                        Button { if let t = model.perform("Promote idea", toast: "Task created", { s, env in s.promoteIdea(i.id, env: env) }) { model.push(.task(t.id)) } } label: { Label("Make a task", systemImage: "checkmark.circle") }
                            .buttonStyle(SoftButtonStyle())
                    }
                    Button { model.perform("Switch", toast: "Your place is saved") { s, env in s.switchToIdea(i.id, env: env, returnRoute: "today") } } label: {
                        Label("Work on this now (saves where you were)", systemImage: "arrow.left.arrow.right")
                    }
                    .buttonStyle(SoftButtonStyle(fill: Palette.surfaceMuted, foreground: Palette.text))
                    if let p = i.projectID, let m = RelatedIdeas.nextMeeting(for: p, in: model.snapshot, after: model.now) {
                        Button { model.perform("Attach to meeting", toast: "Attached to \(m.title)") { s, _ in s.attachIdea(i.id, toMeeting: m.id) } } label: {
                            Label("Bring to \(m.title) · \(model.ctx.hhmm(m.start))", systemImage: "video")
                        }.buttonStyle(SoftButtonStyle(fill: Palette.appointment, foreground: Palette.onAppointment))
                    }
                    Card {
                        Text("Follow-ups").font(.headline)
                        ForEach(i.followUps) { f in Text("\(Fmt.day(f.at, ctx: model.ctx)) · \(f.text)").font(.subheadline) }
                        HStack {
                            TextField("Add a thought", text: $followUp).textFieldStyle(.roundedBorder)
                            Button("Add") { let t = followUp; followUp = ""; model.perform("Follow-up") { s, env in s.addFollowUp(i.id, text: t, env: env) } }
                                .disabled(followUp.nilIfEmpty == nil)
                        }
                    }
                    let related = model.snapshot.ideas.filter { i.linkedIdeaIDs.contains($0.id) }
                    if !related.isEmpty {
                        Text("Linked ideas").font(.headline)
                        ForEach(related) { r in Button { model.push(.idea(r.id)) } label: { IdeaRow(idea: r) }.buttonStyle(.plain) }
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Idea")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

/// F05: a small, testable experiment from connected ideas. The originals stay untouched.
struct ExperimentBuilderView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let ideaIDs: [UUID]
    @State private var title = ""
    @State private var audience = ""
    @State private var problem = ""
    @State private var output = ""
    @State private var firstTest = ""
    @State private var signal = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Ideas") { ForEach(ideaIDs, id: \.self) { Text(model.snapshot.idea($0)?.title ?? "") } }
                Section("Experiment") {
                    TextField("Title", text: $title)
                    TextField("Who is it for?", text: $audience)
                    TextField("Problem", text: $problem, axis: .vertical)
                    TextField("What you'll make", text: $output, axis: .vertical)
                }
                Section("First test") {
                    TextField("Smallest test", text: $firstTest, axis: .vertical)
                    TextField("Success signal", text: $signal, axis: .vertical)
                }
            }
            .navigationTitle("New experiment")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") {
                        let e = model.perform("Create experiment", toast: "Experiment created") { s, env in
                            s.createExperiment(title: title, ideaIDs: ideaIDs, audience: audience, problem: problem, output: output, firstTest: firstTest, signal: signal, env: env)
                        }
                        dismiss()
                        model.tab = .ideas
                        model.push(.experiment(e.id), on: .ideas)
                    }.disabled(title.nilIfEmpty == nil)
                }
            }
            .onAppear {
                let d = ExperimentBuilder.draft(for: ideaIDs, in: model.snapshot)
                title = d.title; audience = d.audience; problem = d.problem; output = d.output; firstTest = d.firstTest; signal = d.signal
            }
        }
    }
}

struct ExperimentDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let experimentID: UUID

    var body: some View {
        if let e = model.snapshot.experiments.first(where: { $0.id == experimentID }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Eyebrow(text: "Experiment · \(e.status.rawValue)")
                    Text(e.title).font(.system(size: 28, weight: .bold))
                    field("For", e.audience); field("Problem", e.problem); field("Output", e.proposedOutput)
                    Card(fill: Palette.creative) {
                        Eyebrow(text: "First test", color: Palette.onCreative)
                        Text(e.firstTest).font(.headline).foregroundStyle(Palette.onCreative)
                        Text("Success: \(e.successSignal)").font(.subheadline).foregroundStyle(Palette.onCreative)
                    }
                    Text("From ideas").font(.headline)
                    ForEach(e.ideaIDs, id: \.self) { id in if let i = model.snapshot.idea(id) { Button { model.push(.idea(id)) } label: { IdeaRow(idea: i) }.buttonStyle(.plain) } }
                    if e.scheduledBlockID == nil {
                        Button("Schedule a 45-minute session") {
                            let planner = model.planner
                            let gap = (0..<7).lazy.compactMap { d in planner.gaps(on: model.ctx.adding(days: d, to: planner.today), from: model.now, minMinutes: 45).first }.first
                            guard let gap else { model.show("No 45-minute gap this week"); return }
                            model.perform("Schedule experiment", toast: "Scheduled \(Fmt.day(gap.start, ctx: model.ctx)) \(model.ctx.hhmm(gap.start))") { s, env in
                                _ = s.scheduleExperimentSession(e.id, span: TimeSpan(start: gap.start, minutes: 45), env: env)
                            }
                        }.buttonStyle(PrimaryButtonStyle())
                    }
                    Button("Delete experiment (ideas stay)", role: .destructive) {
                        model.perform("Delete experiment", toast: "Deleted. Ideas kept.") { s, env in s.deleteExperiment(e.id, env: env) }
                        dismiss()
                    }.frame(maxWidth: .infinity, minHeight: 44)
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Experiment")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private func field(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(LocalizedStringKey(label)).font(.caption.weight(.semibold)).foregroundStyle(Palette.secondary)
            Text(value.isEmpty ? "—" : value).foregroundStyle(Palette.text)
        }
    }
}
