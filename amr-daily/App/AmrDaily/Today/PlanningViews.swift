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
    @State private var confirming = false

    var body: some View {
        let result = SchedulePreviewer(planner: model.planner).preview(proposal)
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    Text(subtitle).font(.subheadline).foregroundStyle(Palette.secondary).monospacedDigit()
                    statusPanel(result)
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader("Compare plans")
                        CompareColumns(existing: result.existingLane, proposed: result.proposedLane, focus: proposal.busySpan, ctx: model.ctx)
                    }
                    if !result.impacts.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            SectionHeader("What changes")
                            ForEach(result.impacts) { i in
                                HStack(alignment: .top, spacing: 12) {
                                    Image(systemName: icon(i.kind)).font(.body.weight(.semibold))
                                        .foregroundStyle(i.kind == .overlap || i.kind == .importedConflict ? Palette.onCreative : Palette.primary)
                                        .frame(width: 24)
                                        .accessibilityHidden(true)
                                    Text(i.description).font(.subheadline).foregroundStyle(Palette.text)
                                }
                                .accessibilityElement(children: .combine)
                            }
                        }
                    }
                    if !result.alternatives.isEmpty {
                        VStack(alignment: .leading, spacing: 4) {
                            SectionHeader("Alternatives")
                            ForEach(result.alternatives) { alt in
                                Button {
                                    withAnimation(.snappy) { start = alt.span.start; end = alt.span.end }
                                } label: {
                                    ListRow(style: alternativeStyle(alt), title: alt.title, subtitle: alt.detail)
                                }
                                .buttonStyle(.plain)
                                .accessibilityHint("Updates the preview to this time")
                            }
                        }
                    }
                    details
                }
                .padding(.horizontal, Metrics.margin)
                .padding(.bottom, 24)
            }
            .background(Palette.canvas)
            .navigationTitle("Before you say yes")
            .navigationBarTitleDisplayMode(.inline)
            .safeAreaInset(edge: .bottom) { actionBar(result) }
            .confirmationDialog(confirmTitle, isPresented: $confirming, titleVisibility: .visible) {
                Button(initial?.replacingBlockID == nil ? "Say yes" : "Move it") { accept() }
                    .accessibilityIdentifier("confirmProposal")
                Button("Keep looking", role: .cancel) {}
            } message: {
                Text(confirmMessage(result))
            }
            .onAppear(perform: load)
        }
    }

    // MARK: Pieces

    @ViewBuilder private func statusPanel(_ result: SchedulePreviewResult) -> some View {
        if result.isClear {
            VStack(alignment: .leading, spacing: 8) {
                Eyebrow(text: "Fits", color: Palette.progressText)
                Text("Nothing else moves").font(.title2.weight(.bold)).foregroundStyle(Palette.text)
                Text("\(proposal.title) \(model.ctx.hhmm(proposal.start))–\(model.ctx.hhmm(proposal.end)) sits in free time.")
                    .font(.body).foregroundStyle(Palette.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Metrics.panelPadding + 4)
            .background(Palette.progressSoft, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
            .accessibilityElement(children: .combine)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                if result.totalOverlapMinutes > 0 {
                    Eyebrow(text: "\(result.totalOverlapMinutes) min overlap", color: Palette.onCreative)
                } else {
                    Eyebrow(text: "Check this", color: Palette.onCreative)
                }
                Text(result.headline ?? result.impacts.first?.description ?? "")
                    .font(.title2.weight(.bold)).foregroundStyle(Palette.text)
                    .accessibilityIdentifier("previewHeadline")
                if let c = result.constraintSentence { Text(c).font(.body).foregroundStyle(Palette.text.opacity(0.85)) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Metrics.panelPadding + 4)
            .background(Palette.creative, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
            .accessibilityElement(children: .combine)
        }
    }

    private var details: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeader("Details")
            Card {
                TextField("What are you saying yes to?", text: $title).font(.headline)
                    .accessibilityIdentifier("proposalTitle")
                Divider()
                DatePicker("Starts", selection: $start)
                DatePicker("Ends", selection: $end, in: start...)
                Stepper("Travel before: \(travel) min", value: $travel, in: 0...120, step: 5)
                if model.integrationsAllowed && model.snapshot.connection(.calendar).status == .connected && initial?.replacingBlockID == nil {
                    Divider()
                    Toggle("Also add to Calendar", isOn: $addToCalendar)
                }
            }
            Label("Cancelling changes nothing.", systemImage: "lock")
                .font(.footnote).foregroundStyle(Palette.secondary)
        }
    }

    private func actionBar(_ result: SchedulePreviewResult) -> some View {
        HStack(spacing: 12) {
            Button("Cancel") { dismiss() }
                .buttonStyle(SoftButtonStyle(fill: Palette.surfaceMuted))
                .frame(maxWidth: 140)
                .accessibilityIdentifier("previewCancel")
            Button(result.isClear ? (initial?.replacingBlockID == nil ? "Say yes" : "Move it") : "Review changes") {
                if result.isClear { accept() } else { confirming = true }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
            .accessibilityIdentifier("acceptProposal")
        }
        .padding(.horizontal, Metrics.margin)
        .padding(.top, 10)
        .padding(.bottom, 6)
        .background { Rectangle().fill(Palette.canvas).shadow(color: .black.opacity(0.05), radius: 6, y: -2).ignoresSafeArea(edges: .bottom) }
    }

    private var subtitle: String {
        let f = DateFormatter()
        f.timeZone = TimeZone(identifier: model.ctx.timeZoneID) ?? .current
        f.setLocalizedDateFormatFromTemplate("EEEE")
        let kind = initial?.replacingBlockID == nil ? String(localized: "Proposed") : String(localized: "Moving")
        return "\(kind) · \(f.string(from: start)) · \(model.ctx.hhmm(start))–\(model.ctx.hhmm(max(end, start)))"
    }

    private var confirmTitle: String {
        "\(proposal.title) \(model.ctx.hhmm(proposal.start))–\(model.ctx.hhmm(proposal.end))"
    }

    private func confirmMessage(_ r: SchedulePreviewResult) -> String {
        (r.impacts.map(\.description) + ["Nothing is sent to anyone."]).joined(separator: "\n")
    }

    private func alternativeStyle(_ alt: Alternative) -> CategoryStyle {
        alt.title.hasPrefix("Finish")
            ? CategoryStyle(symbol: "timer", fill: Palette.progressSoft, tint: Palette.primary)
            : CategoryStyle(symbol: "calendar", fill: Palette.appointment, tint: Palette.onAppointment)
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
            let base = model.now.addingTimeInterval(3600)
            let rounded = Date(timeIntervalSince1970: (base.timeIntervalSince1970 / 900).rounded(.up) * 900)
            start = rounded; end = rounded.addingTimeInterval(1800)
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

/// Existing and proposed plans side by side, zoomed to the hours around the proposal.
struct CompareColumns: View {
    let existing: [LaneItem]
    let proposed: [LaneItem]
    let focus: TimeSpan
    let ctx: TimeContext

    private let axisWidth: CGFloat = 50

    var body: some View {
        let w = window
        let minutes = max(30, w.end.timeIntervalSince(w.start) / 60)
        let perMinute = min(4.2, max(2.0, 300 / minutes))
        let height = CGFloat(minutes) * perMinute
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                Color.clear.frame(width: axisWidth, height: 1)
                Text("Existing").frame(maxWidth: .infinity)
                Text("Proposed").frame(maxWidth: .infinity)
            }
            .font(.subheadline.weight(.semibold)).foregroundStyle(Palette.secondary)
            GeometryReader { geo in
                let colW = (geo.size.width - axisWidth - 16) / 2
                ZStack(alignment: .topLeading) {
                    ForEach(ticks(w), id: \.self) { t in
                        let y = y(t, w, perMinute)
                        Text(ctx.hhmm(t)).font(.caption).monospacedDigit().foregroundStyle(Palette.secondary)
                            .frame(width: axisWidth, alignment: .leading)
                            .offset(y: y - 8)
                        Rectangle().fill(Palette.separator).frame(width: geo.size.width - axisWidth, height: 1)
                            .offset(x: axisWidth, y: y)
                    }
                    column(existingItems(w), w, perMinute, width: colW).offset(x: axisWidth + 8)
                    column(proposedItems(w), w, perMinute, width: colW).offset(x: axisWidth + 16 + colW)
                }
            }
            .frame(height: height)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilitySummary)
    }

    private func column(_ items: [LaneItem], _ w: TimeSpan, _ perMinute: Double, width: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                let top = y(item.span.start, w, perMinute)
                let h = max(6, y(item.span.end, w, perMinute) - top - 2)
                block(item, height: h)
                    .frame(width: width, height: h)
                    .offset(y: top + 1)
            }
        }
        .frame(width: width, alignment: .topLeading)
    }

    @ViewBuilder private func block(_ item: LaneItem, height: CGFloat) -> some View {
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        ZStack(alignment: item.kind == .buffer ? .bottomLeading : .topLeading) {
            shape.fill(fill(item.kind))
            if height >= 22 {
                if item.kind == .conflict {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("\(item.span.minutes) min").font(.subheadline.weight(.bold))
                        if height >= 40 { Text("conflict").font(.caption) }
                    }
                    .foregroundStyle(Palette.onCreative).padding(8)
                } else {
                    Text(item.title).font(.subheadline.weight(.semibold)).foregroundStyle(text(item.kind))
                        .lineLimit(height >= 44 ? 2 : 1).minimumScaleFactor(0.8).padding(8)
                }
            }
        }
    }

    /// The hours that matter: the proposal plus whatever touches it, padded, capped at four hours.
    private var window: TimeSpan {
        let reach = TimeSpan(start: focus.start.addingTimeInterval(-45 * 60), end: focus.end.addingTimeInterval(45 * 60))
        let touching = (existing + proposed).filter { $0.span.intersection(reach) != nil }.map(\.span)
        var lo = (touching.map(\.start) + [focus.start]).min()!
        var hi = (touching.map(\.end) + [focus.end]).max()!
        lo = max(lo, reach.start); hi = min(hi, reach.end.addingTimeInterval(30 * 60))
        lo = floorQuarter(lo.addingTimeInterval(-10 * 60)); hi = ceilQuarter(hi.addingTimeInterval(5 * 60))
        if hi.timeIntervalSince(lo) > 4 * 3600 { hi = lo.addingTimeInterval(4 * 3600) }
        return TimeSpan(start: lo, end: hi)
    }

    private func existingItems(_ w: TimeSpan) -> [LaneItem] { clip(existing, w) }

    private func proposedItems(_ w: TimeSpan) -> [LaneItem] {
        // The proposed plan is the existing plan plus the proposal, with the conflict drawn on top.
        let base = existing
        let mine = proposed.filter { $0.kind == .proposed }
        let conflict = proposed.filter { $0.kind == .conflict }
        return clip(base + mine + conflict, w)
    }

    private func clip(_ items: [LaneItem], _ w: TimeSpan) -> [LaneItem] {
        items.compactMap { i in
            guard let s = i.span.intersection(w) else { return nil }
            var c = i; c.span = s; return c
        }
    }

    private func ticks(_ w: TimeSpan) -> [Date] {
        let minutes = w.end.timeIntervalSince(w.start) / 60
        let step: Double = minutes <= 100 ? 15 : (minutes <= 200 ? 30 : 60)
        var out: [Date] = []
        var t = ceil(w.start.timeIntervalSince1970 / (step * 60)) * step * 60
        while t <= w.end.timeIntervalSince1970 { out.append(Date(timeIntervalSince1970: t)); t += step * 60 }
        return out
    }

    private func y(_ d: Date, _ w: TimeSpan, _ perMinute: Double) -> CGFloat {
        CGFloat(d.timeIntervalSince(w.start) / 60 * perMinute)
    }

    private func floorQuarter(_ d: Date) -> Date { Date(timeIntervalSince1970: (d.timeIntervalSince1970 / 900).rounded(.down) * 900) }
    private func ceilQuarter(_ d: Date) -> Date { Date(timeIntervalSince1970: (d.timeIntervalSince1970 / 900).rounded(.up) * 900) }

    private var accessibilitySummary: String {
        let now = existing.map { "\($0.title) \(ctx.hhmm($0.span.start)) to \(ctx.hhmm($0.span.end))" }.joined(separator: ", ")
        let next = proposed.map { "\($0.title) \(ctx.hhmm($0.span.start)) to \(ctx.hhmm($0.span.end))" }.joined(separator: ", ")
        return "Existing: \(now.isEmpty ? "nothing" : now). Proposed adds: \(next)."
    }

    private func fill(_ k: LaneItem.Kind) -> Color {
        switch k {
        case .event: Palette.surfaceMuted
        case .proposed: Palette.learning
        case .buffer: Palette.progressSoft
        case .conflict: Palette.creative
        case .training: Palette.appointment
        }
    }
    private func text(_ k: LaneItem.Kind) -> Color {
        switch k {
        case .event: Palette.text
        case .proposed: Palette.onLearning
        case .buffer: Palette.progressText
        case .conflict: Palette.onCreative
        case .training: Palette.onAppointment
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
