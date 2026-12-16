import SwiftUI
import AmrDailyCore

// MARK: - F03 Before you say yes

struct SchedulePreviewView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let initial: ProposedCommitment?
    @State private var title = ""
    @State private var start = Date()
    @State private var end = Date()
    @State private var travel = 0
    @State private var addToCalendar = false
    @State private var loaded = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Card {
                        TextField("What are you saying yes to?", text: $title).font(.headline)
                            .accessibilityIdentifier("proposalTitle")
                        DatePicker("Starts", selection: $start)
                        DatePicker("Ends", selection: $end, in: start...)
                        Stepper("Travel before: \(travel) min", value: $travel, in: 0...120, step: 5)
                    }
                    let result = SchedulePreviewer(planner: model.planner).preview(proposal)
                    if result.isClear {
                        Card(fill: Palette.progressSoft) {
                            Label("Fits. Nothing else moves.", systemImage: "checkmark.circle").font(.headline).foregroundStyle(Palette.progressText)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 8) {
                            if let h = result.headline { Text(h).font(.title2.weight(.bold)).foregroundStyle(Palette.text) }
                            if let c = result.constraintSentence { Text(c).font(.body).foregroundStyle(Palette.secondary) }
                        }
                        LaneTimeline(existing: result.existingLane, proposed: result.proposedLane, ctx: model.ctx)
                        Card {
                            Text("What changes").font(.headline)
                            ForEach(result.impacts) { i in
                                HStack(alignment: .top, spacing: 10) {
                                    Image(systemName: icon(i.kind)).foregroundStyle(i.kind == .overlap || i.kind == .importedConflict ? Palette.warning : Palette.primary).frame(width: 22)
                                    VStack(alignment: .leading) {
                                        Text(i.title).font(.subheadline.weight(.semibold))
                                        Text(i.description).font(.subheadline).foregroundStyle(Palette.secondary)
                                    }
                                }
                            }
                            if result.totalOverlapMinutes > 0 { Text("Total overlap \(result.totalOverlapMinutes) min").font(.caption).foregroundStyle(Palette.secondary) }
                        }
                        if !result.alternatives.isEmpty {
                            Text("Or").font(.headline)
                            ForEach(result.alternatives) { alt in
                                Button {
                                    start = alt.span.start; end = alt.span.end
                                } label: {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(alt.title).font(.headline).foregroundStyle(Palette.primary)
                                        Text(alt.detail).font(.subheadline).foregroundStyle(Palette.secondary)
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                                    .background(Palette.progressSoft, in: RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous))
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                    if model.integrationsAllowed && model.snapshot.connection(.calendar).status == .connected && initial?.replacingBlockID == nil {
                        Toggle("Also add to Calendar", isOn: $addToCalendar)
                    }
                    Button(initial?.replacingBlockID == nil ? "Say yes" : "Move it") { accept() }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                        .accessibilityIdentifier("acceptProposal")
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Before you say yes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            .onAppear(perform: load)
        }
    }

    private var proposal: ProposedCommitment {
        var p = ProposedCommitment(title: title.isEmpty ? "New commitment" : title, start: start, end: max(end, start.addingTimeInterval(300)),
                                   buffers: BufferSpec(travelBefore: travel), replacingBlockID: initial?.replacingBlockID)
        if let b = initial?.replacingBlockID.flatMap({ model.snapshot.block($0) }) { p.buffers = b.buffers; p.area = b.area }
        return p
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        if let i = initial {
            title = i.title; start = i.start; end = i.end; travel = i.buffers.travelBeforeMinutes
        } else if model.uiTesting || model.isDemo {
            // Demo: the board's example, a call proposed for 18:15–18:45.
            title = "Call with the lab"
            start = model.ctx.instant(on: model.planner.today, at: LocalTime(hour: 18, minute: 15))
            end = start.addingTimeInterval(1800)
        } else {
            start = Date().addingTimeInterval(3600); end = start.addingTimeInterval(1800)
        }
    }

    private func icon(_ k: ImpactItem.Kind) -> String {
        switch k {
        case .overlap: "exclamationmark.triangle"
        case .departure: "car"
        case .flexibleDisplaced: "arrow.right.circle"
        case .pastStopTime: "moon"
        case .importedConflict: "calendar.badge.exclamationmark"
        }
    }

    private func accept() {
        let p = proposal
        model.runAutomation("A10", origin: .manual, occurrence: "A10:\(Int(p.start.timeIntervalSince1970)):\(p.title)",
                            fields: ["title": p.title, "start": String(p.start.timeIntervalSince1970), "end": String(p.end.timeIntervalSince1970)], present: false)
        if let bid = p.replacingBlockID, let b = model.snapshot.block(bid) {
            if b.isMovable {
                model.perform("Move block", toast: "Moved") { s, env in _ = s.moveFlexibleBlock(bid, to: p.start, env: env) }
            } else {
                model.perform("Change time", toast: "Time changed") { s, env in
                    s.update(\.blocks, id: bid) { blk in
                        blk.revisions.append(BlockRevision(at: env.now, start: blk.start, end: blk.end, reason: "Changed after preview"))
                        blk.start = p.start; blk.end = p.end
                    }
                }
            }
        } else {
            model.perform("Accept commitment", toast: "Added to My day") { s, env in _ = s.acceptCommitment(p, env: env) }
            if addToCalendar {
                do { _ = try model.integrations.eventKit.addEvent(title: p.title, start: p.start, end: p.end, location: nil); model.show("Added to Calendar") }
                catch { model.show("Couldn't add to Calendar. It's saved in Amr Daily.") }
            }
        }
        dismiss()
    }
}

/// Two lanes, current plan and plan with the proposal, over the affected window.
struct LaneTimeline: View {
    let existing: [LaneItem]
    let proposed: [LaneItem]
    let ctx: TimeContext

    var body: some View {
        let all = existing + proposed
        if let lo = all.map(\.span.start).min(), let hi = all.map(\.span.end).max(), hi > lo {
            VStack(alignment: .leading, spacing: 6) {
                lane("Now", existing, lo, hi)
                lane("If you say yes", proposed, lo, hi)
                HStack { Text(ctx.hhmm(lo)); Spacer(); Text(ctx.hhmm(hi)) }.font(.caption2).foregroundStyle(Palette.secondary).monospacedDigit()
            }
            .padding(14)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(accessibilitySummary)
        }
    }

    private var accessibilitySummary: String {
        proposed.map { "\($0.title) \(ctx.hhmm($0.span.start)) to \(ctx.hhmm($0.span.end))" }.joined(separator: ", ")
    }

    private func lane(_ label: String, _ items: [LaneItem], _ lo: Date, _ hi: Date) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(LocalizedStringKey(label)).font(.caption.weight(.semibold)).foregroundStyle(Palette.secondary)
            GeometryReader { geo in
                let total = hi.timeIntervalSince(lo)
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 8).fill(Palette.surfaceMuted)
                    ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                        let x = geo.size.width * item.span.start.timeIntervalSince(lo) / total
                        let w = max(4, geo.size.width * item.span.duration / total)
                        RoundedRectangle(cornerRadius: 6)
                            .fill(color(item.kind))
                            .overlay(alignment: .leading) {
                                Text(item.title).font(.caption2.weight(.semibold)).foregroundStyle(textColor(item.kind)).lineLimit(1).padding(.horizontal, 4)
                            }
                            .frame(width: w, height: 30)
                            .offset(x: x)
                    }
                }
            }
            .frame(height: 34)
        }
    }

    private func color(_ k: LaneItem.Kind) -> Color {
        switch k {
        case .event: Palette.appointment
        case .proposed: Palette.mint
        case .buffer: Palette.separator
        case .conflict: Palette.warning.opacity(0.25)
        case .training: Palette.progressFill
        }
    }
    private func textColor(_ k: LaneItem.Kind) -> Color {
        switch k {
        case .event: Palette.onAppointment
        case .proposed, .training: Palette.onMint
        case .buffer: Palette.secondary
        case .conflict: Palette.warning
        }
    }
}

// MARK: - A02 Replan

struct ReplanView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let preview = Replanner(planner: model.planner).preview()
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Fixed commitments stay where they are. Only flexible blocks move.").font(.subheadline).foregroundStyle(Palette.secondary)
                    if preview.isEmpty {
                        Card(fill: Palette.progressSoft) { Label("Your day still fits", systemImage: "checkmark.circle").font(.headline).foregroundStyle(Palette.progressText) }
                    }
                    ForEach(preview.moves) { m in
                        Card {
                            Text(m.title).font(.headline)
                            Text("\(model.ctx.hhmm(m.from.start))–\(model.ctx.hhmm(m.from.end))  →  \(model.ctx.hhmm(m.to.start))–\(model.ctx.hhmm(m.to.end))")
                                .font(.subheadline.monospacedDigit()).foregroundStyle(Palette.primary)
                        }
                    }
                    if !preview.unplaceable.isEmpty {
                        Card(fill: Palette.creative) {
                            Text("Doesn't fit today").font(.headline).foregroundStyle(Palette.onCreative)
                            ForEach(preview.unplaceable, id: \.self) { Text($0).font(.subheadline).foregroundStyle(Palette.onCreative) }
                        }
                    }
                    if preview.unusedMinutes > 0 { Text("\(Fmt.minutes(preview.unusedMinutes)) stays free").font(.subheadline).foregroundStyle(Palette.secondary) }
                    if !preview.moves.isEmpty {
                        Button("Apply \(preview.moves.count) change\(preview.moves.count == 1 ? "" : "s")") {
                            model.perform("Replan", toast: "Day replanned") { s, env in s.applyReplan(preview.moves, env: env) }
                            dismiss()
                        }
                        .buttonStyle(PrimaryButtonStyle())
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Replan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}

// MARK: - Week

struct WeekView: View {
    @Environment(AppModel.self) private var model
    @State private var selected: LocalDate?

    var body: some View {
        let planner = model.planner
        let ctx = model.ctx
        let week = ctx.weekInterval(containing: model.now)
        let days = (0..<7).map { ctx.adding(days: $0, to: ctx.localDate(of: week.start)) }
        let day = selected ?? planner.today
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 4) {
                    ForEach(days, id: \.self) { d in
                        let isSel = d == day
                        let has = !planner.agenda(on: d).isEmpty
                        Button { selected = d } label: {
                            VStack(spacing: 4) {
                                Text(Fmt.weekdayLong(ctx.startOfDay(d), ctx: ctx).prefix(1)).font(.caption)
                                Text("\(d.day)").font(.title3.weight(.bold)).monospacedDigit()
                                Circle().fill(has ? (isSel ? Palette.onPrimary : Palette.secondary) : .clear).frame(width: 5, height: 5)
                            }
                            .foregroundStyle(isSel ? Palette.onPrimary : Palette.text)
                            .frame(maxWidth: .infinity, minHeight: 72)
                            .background(isSel ? Palette.primary : Color.clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
                let conflicts = planner.conflicts(on: day)
                if !conflicts.isEmpty {
                    Label("\(conflicts.count) overlap\(conflicts.count == 1 ? "" : "s") on this day", systemImage: "exclamationmark.triangle").foregroundStyle(Palette.warning)
                }
                ForEach(planner.agenda(on: day).filter { $0.kind != .departure }) { item in
                    ListRow(leading: item.isAllDay ? "All day" : ctx.hhmm(item.start), style: .of(item.category), title: item.title, subtitle: item.subtitle, chevron: false)
                }
                if planner.agenda(on: day).isEmpty { EmptyHint(text: "Nothing planned.") }
                let gaps = planner.gaps(on: day, minMinutes: 30)
                if !gaps.isEmpty {
                    Text("Free 30 min or more").font(.headline).padding(.top, 8)
                    ForEach(gaps, id: \.self) { g in
                        Text("\(ctx.hhmm(g.start))–\(ctx.hhmm(g.end)) · \(Fmt.minutes(g.minutes))").font(.subheadline.monospacedDigit()).foregroundStyle(Palette.secondary)
                    }
                }
            }
            .padding(Metrics.margin)
        }
        .background(Palette.canvas)
        .navigationTitle("Week")
    }
}
