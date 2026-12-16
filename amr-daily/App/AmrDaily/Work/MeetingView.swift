import SwiftUI
import AmrDailyCore

/// Consultant call: Before (prep), Decisions, Follow-up, plus a 30-second debrief.
struct MeetingView: View {
    @Environment(AppModel.self) private var model
    let meetingID: UUID
    enum Pane: String, CaseIterable { case before = "Before", decisions = "Decisions", followUp = "Follow-up" }
    @State private var pane: Pane = .before

    var body: some View {
        if let m = model.snapshot.meeting(meetingID) {
            let ctx = model.ctx
            let prep = MeetingAssistant.prep(model.snapshot, meetingID: m.id)
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.title).font(.system(size: 30, weight: .bold))
                        Text("\(ctx.hhmm(m.start))–\(ctx.hhmm(m.end))\(model.snapshot.project(m.projectID).map { " · \($0.name)" } ?? "")").font(.subheadline).foregroundStyle(Palette.secondary)
                    }
                    Picker("Section", selection: $pane) { ForEach(Pane.allCases, id: \.self) { Text(LocalizedStringKey($0.rawValue)).tag($0) } }.pickerStyle(.segmented)
                    switch pane {
                    case .before: before(m, prep: prep)
                    case .decisions: decisions(m)
                    case .followUp: followUp(m)
                    }
                    Divider().overlay(Palette.separator)
                    Text("30-second debrief").font(.headline)
                    Text("Save decisions, promises and next dates.").font(.subheadline).foregroundStyle(Palette.secondary)
                    Button { model.sheet = .debrief(m.id) } label: { Label("Capture debrief", systemImage: "mic") }
                        .buttonStyle(PrimaryButtonStyle())
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Meeting")
            .navigationBarTitleDisplayMode(.inline)
        } else {
            EmptyHint(text: "This meeting was removed.").padding()
        }
    }

    @ViewBuilder private func before(_ m: Meeting, prep: MeetingPrep?) -> some View {
        let s = model.snapshot
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow(text: "Meeting outcome", color: Palette.mint)
            Text(prep?.lastOutcome ?? m.outcome ?? prep?.lastDecision ?? "Write the outcome you want from this call.")
                .font(.title3.weight(.bold)).foregroundStyle(Palette.nowText)
            if prep?.lastOutcome != nil || prep?.lastDecision != nil { Text("Previous note").font(.subheadline).foregroundStyle(Palette.mint) }
        }
        .padding(Metrics.panelPadding + 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.nowPanel, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
        let owe = s.tasks.filter { $0.status.isOpen && $0.commitment == .iOwe && ($0.projectID == m.projectID && m.projectID != nil || $0.accountID == m.accountID && m.accountID != nil) }
        let waiting = s.tasks.filter { $0.status.isOpen && $0.commitment == .waitingFor && ($0.projectID == m.projectID && m.projectID != nil || $0.accountID == m.accountID && m.accountID != nil) }
        SectionHeader("I owe")
        if owe.isEmpty && (prep?.documentsPromised ?? []).isEmpty { EmptyHint(text: "Nothing owed for this project.") }
        ForEach(owe) { t in Button { model.push(.task(t.id)) } label: { ListRow(leading: nil, style: .init(symbol: "paperclip", fill: Palette.appointment, tint: Palette.onAppointment), title: t.title, subtitle: t.hardDeadline.map { "Due at \(model.ctx.hhmm($0))" } ?? "") }.buttonStyle(.plain) }
        ForEach(prep?.documentsPromised ?? [], id: \.self) { d in ListRow(leading: nil, style: .init(symbol: "doc", fill: Palette.appointment, tint: Palette.onAppointment), title: d, subtitle: "Promised", chevron: false) }
        SectionHeader("Waiting for")
        if waiting.isEmpty { EmptyHint(text: "Nothing waiting.") }
        ForEach(waiting) { t in Button { model.push(.task(t.id)) } label: { ListRow(leading: nil, style: .init(symbol: "briefcase", fill: Palette.progressSoft, tint: Palette.primary), title: t.title, subtitle: [t.person, t.waitingReviewDate.map { "Review \(Fmt.localDate($0, ctx: model.ctx))" }].compactMap { $0 }.joined(separator: " · ")) }.buttonStyle(.plain) }
        let ideas = prep?.relatedIdeas ?? []
        if !ideas.isEmpty {
            SectionHeader("Idea for this meeting")
            ForEach(ideas) { i in Button { model.tab = .ideas; model.push(.idea(i.id), on: .ideas) } label: { ListRow(leading: nil, style: .init(symbol: "lightbulb", fill: Palette.creative, tint: Palette.onCreative), title: i.title, subtitle: i.sourceLabel) }.buttonStyle(.plain) }
        }
        if !m.agenda.isEmpty {
            SectionHeader("Agenda")
            ForEach(m.agenda, id: \.self) { Text("• \($0)") }
        }
    }

    @ViewBuilder private func decisions(_ m: Meeting) -> some View {
        let ds = model.snapshot.decisions.filter { $0.meetingID == m.id || (m.projectID != nil && $0.projectID == m.projectID) }.sorted { $0.at > $1.at }
        if ds.isEmpty { EmptyHint(text: "No decisions yet. Add them in the debrief.") }
        ForEach(ds) { d in
            VStack(alignment: .leading, spacing: 2) {
                Text(d.text).font(.body)
                Text(Fmt.day(d.at, ctx: model.ctx)).font(.caption).foregroundStyle(Palette.secondary)
            }.padding(.vertical, 4)
        }
    }

    @ViewBuilder private func followUp(_ m: Meeting) -> some View {
        if let t = m.technicalNextStep { LabeledContent("Technical next step", value: t) }
        if let c = m.commercialNextStep { LabeledContent("Commercial next step", value: c) }
        if let d = m.nextDate { LabeledContent("Next date", value: Fmt.localDate(d, ctx: model.ctx)) }
        ForEach(m.debriefs) { d in
            Card {
                Text(Fmt.day(d.at, ctx: model.ctx) + " " + model.ctx.hhmm(d.at)).font(.caption).foregroundStyle(Palette.secondary)
                Text(d.whatHappened)
                ForEach(d.promised, id: \.self) { Label($0, systemImage: "arrow.up.right") }
                ForEach(d.owedToMe, id: \.self) { Label($0, systemImage: "arrow.down.left") }
            }
        }
        if m.debriefs.isEmpty && m.technicalNextStep == nil { EmptyHint(text: "Follow-ups appear after a debrief.") }
    }
}

/// A07 debrief: decisions, promises in both directions and the next date, from one short entry.
struct DebriefView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let meetingID: UUID?
    @State private var dictation = SpeechDictation()
    @State private var text = ""
    @State private var decisions = ""
    @State private var promised = ""
    @State private var owed = ""
    @State private var hasFollowUp = true
    @State private var followUp = Date().addingTimeInterval(3 * 86_400)
    @State private var chosenMeeting: UUID?

    var body: some View {
        NavigationStack {
            Form {
                if meetingID == nil {
                    Picker("Meeting", selection: $chosenMeeting) {
                        Text("Choose").tag(UUID?.none)
                        ForEach(model.snapshot.meetings.filter { $0.start < model.now }.sorted { $0.start > $1.start }.prefix(10)) { m in Text(m.title).tag(UUID?.some(m.id)) }
                    }
                }
                Section("What happened") {
                    TextField("One or two lines", text: $text, axis: .vertical).lineLimit(3...8)
                    Button(dictation.state == .listening ? "Stop" : "Dictate") {
                        if dictation.state == .listening { dictation.stop() } else { dictation.transcript = text; Task { await dictation.start() } }
                    }
                    if case .unavailable(let why) = dictation.state { Text(why).font(.footnote).foregroundStyle(Palette.secondary) }
                }
                Section("Decisions (one per line)") { TextField("Agreed to…", text: $decisions, axis: .vertical) }
                Section("I promised (one per line)") { TextField("Send…", text: $promised, axis: .vertical) }
                Section("They owe me (one per line)") { TextField("Confirm…", text: $owed, axis: .vertical) }
                Section {
                    Toggle("Follow-up date", isOn: $hasFollowUp)
                    if hasFollowUp { DatePicker("On", selection: $followUp, displayedComponents: .date) }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle("Debrief")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { save() }.disabled(text.nilIfEmpty == nil || (meetingID ?? chosenMeeting) == nil) }
            }
            .onChange(of: dictation.transcript) { _, t in if !t.isEmpty { text = t } }
            .onDisappear { dictation.stop() }
            .onAppear {
                followUp = model.now.addingTimeInterval(3 * 86_400)
                if meetingID == nil, case .matched(let id) = MeetingAssistant.matchDebrief(model.snapshot, at: model.now) { chosenMeeting = id }
            }
        }
    }

    private func lines(_ s: String) -> [String] { s.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }

    private func save() {
        guard let mid = meetingID ?? chosenMeeting else { return }
        let follow = hasFollowUp ? model.ctx.localDate(of: followUp) : nil
        model.perform("Save debrief", toast: "Debrief saved. Promises are in Commitments.") { s, env in
            _ = s.saveDebrief(meetingID: mid, text: text, promised: lines(promised), owedToMe: lines(owed), followUp: follow, decisions: lines(decisions), env: env)
        }
        dismiss()
    }
}
