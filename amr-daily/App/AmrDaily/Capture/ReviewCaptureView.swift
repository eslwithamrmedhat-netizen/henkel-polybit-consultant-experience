import SwiftUI
import AmrDailyCore

/// F01: turns one capture into proposed changes, grouped by section. Nothing changes until "Apply".
struct ReviewCaptureView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let captureID: UUID
    @State private var proposals: [Proposal] = []
    @State private var original = ""
    @State private var repeatImport = false
    @State private var loaded = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Card(fill: Palette.surfaceMuted) {
                        Eyebrow(text: "You said", color: Palette.secondary)
                        Text(original).font(.body).foregroundStyle(Palette.text)
                    }
                    if repeatImport { Label("Already applied before. Repeated items are skipped.", systemImage: "arrow.triangle.2.circlepath").font(.footnote).foregroundStyle(Palette.secondary) }
                    ForEach(ProposalSection.allCases, id: \.self) { section in
                        let items = proposals.indices.filter { proposals[$0].section == section }
                        if !items.isEmpty {
                            Text(LocalizedStringKey(section.title)).font(.title3.weight(.bold)).padding(.top, 4)
                            ForEach(items, id: \.self) { i in proposalRow(i) }
                        }
                    }
                    if proposals.isEmpty && loaded { EmptyHint(text: "Nothing to change. Keep it as a note.") }
                    let count = proposals.filter(\.isApplicable).count
                    HStack(spacing: 12) {
                        Button("Keep note") {
                            model.perform("Keep as note", toast: "Kept as a note") { s, env in s.keepCaptureAsNote(captureID, env: env) }
                            dismiss()
                        }
                        .buttonStyle(SoftButtonStyle())
                        Button("Apply \(count) change\(count == 1 ? "" : "s")") { apply() }
                            .buttonStyle(PrimaryButtonStyle())
                            .disabled(count == 0)
                            .accessibilityIdentifier("applyChanges")
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Review capture")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            .onAppear(perform: load)
        }
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        guard let preview = BrainDumpPlanner(snapshot: model.snapshot, env: model.env).preview(captureID: captureID) else { return }
        proposals = preview.proposals
        original = preview.original
        repeatImport = preview.isRepeatImport
    }

    private func proposalRow(_ i: Int) -> some View {
        let p = proposals[i]
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 12) {
                Button { proposals[i].selected.toggle() } label: {
                    Image(systemName: p.selected ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(p.selected ? Palette.primary : Palette.secondary)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(p.selected ? "Included" : "Not included")
                VStack(alignment: .leading, spacing: 3) {
                    HStack { Pill(text: p.kind.title); if let amount = p.amount { Text(amount.formatted).font(.subheadline.weight(.semibold)).monospacedDigit() } }
                    Text(p.title).font(.headline).foregroundStyle(Palette.text)
                    if !p.detail.isEmpty { Text(p.detail).font(.subheadline).foregroundStyle(Palette.secondary) }
                    ForEach(p.conflicts, id: \.self) { Label($0, systemImage: "exclamationmark.triangle").font(.footnote).foregroundStyle(Palette.warning) }
                    ForEach(p.notes, id: \.self) { Text($0).font(.footnote).foregroundStyle(Palette.secondary) }
                    if let leave = p.newLeaveAt { Text("New leave time \(model.ctx.hhmm(leave))").font(.footnote.weight(.semibold)).foregroundStyle(Palette.primary) }
                }
            }
            if let c = p.clarification {
                Text(c.question).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.onCreative)
                HStack(spacing: 8) {
                    ForEach(c.options) { o in
                        Button(o.label) {
                            proposals[i] = Snapshot.resolve(proposals[i], with: o, ctx: model.ctx, today: model.ctx.localDate(of: model.now))
                        }
                        .buttonStyle(ChipButtonStyle(selected: true))
                    }
                }
            }
        }
        .padding(14)
        .background(p.clarification != nil ? Palette.creative.opacity(0.5) : Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func apply() {
        let chosen = proposals.filter(\.isApplicable)
        let result = model.perform("Apply capture") { s, env in s.applyProposals(chosen, captureID: captureID, env: env) }
        var msg = "Applied \(result.created.count + result.updated.count) change\(result.created.count + result.updated.count == 1 ? "" : "s")"
        if result.skippedAsAlreadyApplied > 0 { msg += " · \(result.skippedAsAlreadyApplied) already applied" }
        if !result.externalWriteCandidates.isEmpty { msg += ". Calendar was not changed." }
        model.show(msg, undo: model.store.undoHistory.last?.id)
        dismiss()
    }
}
