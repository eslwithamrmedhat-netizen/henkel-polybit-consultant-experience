import SwiftUI
import Charts
import UIKit
import AmrDailyCore

struct ReviewView: View {
    @Environment(AppModel.self) private var model
    @State private var period: ReviewMetrics.Period = .week

    var body: some View {
        let m = ReviewAggregator.metrics(model.snapshot, period: period, ctx: model.ctx, reference: model.now)
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .top) {
                    ScreenTitle(title: "Review", subtitle: rangeLabel(m.span))
                    Spacer()
                    CircleIconButton(symbol: "sparkles", label: "Ask my day") { model.sheet = .askMyDay }
                }
                Picker("Period", selection: $period) {
                    Text("Day").tag(ReviewMetrics.Period.day)
                    Text("Week").tag(ReviewMetrics.Period.week)
                    Text("Month").tag(ReviewMetrics.Period.month)
                }
                .pickerStyle(.segmented)
                loggedPanel(m)
                StatTriplet(items: [("\(m.tasksDone)", "Tasks done"), ("\(m.experiments)", "Ideas tested"), ("\(m.trainingDone) / \(m.trainingPlanned)", "Workouts")])
                if m.perDay.count > 1 {
                    Card {
                        Text("Planned vs focused").font(.headline)
                        Chart {
                            ForEach(Array(m.perDay.enumerated()), id: \.offset) { _, d in
                                BarMark(x: .value("Day", "\(d.date.day)"), y: .value("Minutes", d.planned)).foregroundStyle(Palette.separator).position(by: .value("Kind", "Planned"))
                                BarMark(x: .value("Day", "\(d.date.day)"), y: .value("Minutes", d.actual)).foregroundStyle(Palette.primary).position(by: .value("Kind", "Focused"))
                            }
                        }
                        .chartLegend(.hidden)
                        .frame(height: 160)
                        .accessibilityLabel("Planned \(Fmt.minutes(m.plannedMinutes)), focused \(Fmt.minutes(m.actualMinutes))")
                        HStack {
                            Label("Planned \(Fmt.minutes(m.plannedMinutes))", systemImage: "square.fill").foregroundStyle(Palette.secondary)
                            Spacer()
                            Label("Focused \(Fmt.minutes(m.actualMinutes))", systemImage: "square.fill").foregroundStyle(Palette.primary)
                        }.font(.caption)
                    }
                } else {
                    Card {
                        row("Planned", Fmt.minutes(m.plannedMinutes))
                        row("Focused", Fmt.minutes(m.actualMinutes))
                    }
                }
                Card {
                    row("I owe", "\(m.iOweOpen) open")
                    row("Waiting for", "\(m.waitingOpen) open")
                    row("Experiments", "\(m.experiments)")
                    ForEach(m.categoryTotals.prefix(4), id: \.category) { c in row(c.category.capitalized, c.total.formatted) }
                }
                ForEach(m.coverage, id: \.self) { Text($0).font(.caption).foregroundStyle(Palette.secondary) }
                thisWeek
                SectionHeader("Rhythm")
                navRow("Weekly review", "calendar.badge.clock", "Starred ideas, training, money and next week") {
                    model.runAutomation("A05", origin: .manual, occurrence: "A05:manual:\(Int(model.now.timeIntervalSince1970 / 60))")
                }
                navRow("Close the day", "moon", "Keep, move, wait or drop what's open") { model.sheet = .closeDay }
                Text("All totals link to the original records.").font(.footnote).foregroundStyle(Palette.secondary).padding(.bottom, 12)
            }
            .padding(.horizontal, Metrics.margin)
            .padding(.top, 8)
        }
        .background(Palette.canvas)
        .toolbar(.hidden, for: .navigationBar)
    }

    private func loggedPanel(_ m: ReviewMetrics) -> some View {
        let fraction = m.plannedMinutes > 0 ? min(1, Double(m.actualMinutes) / Double(m.plannedMinutes)) : 0
        return VStack(alignment: .leading, spacing: 12) {
            Eyebrow(text: "Planned and logged", color: Palette.mint)
            HStack(alignment: .firstTextBaseline) {
                Text(Fmt.minutes(m.actualMinutes)).font(.system(size: 40, weight: .bold)).monospacedDigit().foregroundStyle(Palette.nowText)
                Spacer()
                Text("of \(Fmt.minutes(m.plannedMinutes)) planned").font(.subheadline).foregroundStyle(Palette.nowSecondary)
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(Palette.nowPanelRaised)
                    Capsule().fill(Palette.mint).frame(width: max(8, g.size.width * fraction))
                }
            }
            .frame(height: 10)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Work and study · Time logged").font(.headline).foregroundStyle(Palette.nowText)
                Text(m.actualMinutes == 0 ? "Nothing logged yet. Timers, logged blocks and workouts count."
                                          : "Open entries to check missing sessions.")
                    .font(.subheadline).foregroundStyle(Palette.nowSecondary)
            }
        }
        .padding(Metrics.panelPadding + 4)
        .background(Palette.nowPanel, in: RoundedRectangle(cornerRadius: Metrics.nowRadius, style: .continuous))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("loggedPanel")
    }

    @ViewBuilder private var thisWeek: some View {
        let s = model.snapshot
        let starred = s.ideas.filter { $0.starred && $0.stage != .archived }.count
        let planned = s.experiments.filter { $0.status == .draft || $0.status == .scheduled || $0.status == .running }.count
        let courses = s.lifeItems.filter { ($0.kind == .course || $0.kind == .studyLog) && !$0.archived }
        let report = WeeklyReportGenerator.generate(s, now: model.now, refresh: false)
        let accounts = report.tables.reduce(0) { $0 + $1.accounts.count }
        SectionHeader("This week")
        VStack(spacing: 0) {
            navRow("Career progress", "briefcase", "Technical, business development and strategy time") { model.push(.career) }
            Button { model.tab = .ideas } label: {
                ListRow(style: .init(symbol: "lightbulb", fill: Palette.creative, tint: Palette.onCreative), title: "Ideas worth testing",
                        subtitle: "\(starred) starred · \(planned) experiment\(planned == 1 ? "" : "s") planned")
            }.buttonStyle(.plain)
            if !courses.isEmpty {
                Button { if let c = courses.first { model.push(.lifeItem(c.id)) } } label: {
                    ListRow(style: .init(symbol: "book", fill: Palette.learning, tint: Palette.onLearning), title: "Study and courses",
                            subtitle: courses.prefix(3).map(\.title).joined(separator: " · "))
                }.buttonStyle(.plain)
            }
            Button { model.push(.weeklyReport) } label: {
                ListRow(style: .init(symbol: "list.bullet", fill: Palette.appointment, tint: Palette.onAppointment), title: "Weekly specs update",
                        subtitle: "\(accounts) account\(accounts == 1 ? "" : "s") updated · Draft ready")
            }.buttonStyle(.plain)
            .accessibilityIdentifier("weeklySpecsRow")
        }
    }

    private func rangeLabel(_ span: TimeSpan) -> String {
        let ctx = model.ctx
        let end = span.end.addingTimeInterval(-1)
        return ctx.localDate(of: span.start) == ctx.localDate(of: end) ? Fmt.day(span.start, ctx: ctx) : "\(Fmt.day(span.start, ctx: ctx)) – \(Fmt.day(end, ctx: ctx))"
    }

    private func row(_ l: String, _ v: String) -> some View {
        HStack { Text(LocalizedStringKey(l)).foregroundStyle(Palette.secondary); Spacer(); Text(v).bold().monospacedDigit() }.frame(minHeight: 34)
    }

    private func navRow(_ title: String, _ symbol: String, _ subtitle: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            ListRow(leading: nil, style: .init(symbol: symbol, fill: Palette.progressSoft, tint: Palette.primary), title: title, subtitle: subtitle)
        }.buttonStyle(.plain)
    }
}

/// A04: weekly specs update, four accounts per table. Never sent automatically: copy it yourself.
struct WeeklyReportView: View {
    @Environment(AppModel.self) private var model
    @State private var refresh = false

    var body: some View {
        let report = WeeklyReportGenerator.generate(model.snapshot, now: model.now, refresh: refresh)
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(report.cutoffLabel).font(.subheadline).foregroundStyle(Palette.secondary)
                Toggle("Include everything up to now", isOn: $refresh)
                ForEach(Array(report.tables.enumerated()), id: \.offset) { i, table in
                    Card {
                        HStack {
                            Text("Table \(i + 1) · \(table.accounts.count) accounts").font(.headline)
                            Spacer()
                            if table.isPartial { Pill(text: "Partial", fill: Palette.creative, tint: Palette.onCreative) }
                        }
                        ForEach(Array(table.rows.enumerated()), id: \.offset) { _, row in
                            VStack(alignment: .leading, spacing: 3) {
                                HStack { Text(row.account).font(.subheadline.weight(.bold)); Text(row.project).font(.subheadline).foregroundStyle(Palette.secondary) }
                                Text(row.actionCompleted).font(.subheadline)
                                if !row.action.isEmpty { Text("Next: \(row.action)").font(.caption).foregroundStyle(Palette.primary) }
                                ForEach(row.flags, id: \.self) { Label($0, systemImage: "exclamationmark.circle").font(.caption).foregroundStyle(Palette.onCreative) }
                            }
                            .padding(.vertical, 6)
                            Divider().overlay(Palette.separator)
                        }
                        Button {
                            UIPasteboard.general.string = table.copyText
                            model.show("Table copied. Paste it into your email or sheet.")
                        } label: { Label("Copy table", systemImage: "doc.on.doc") }
                        .buttonStyle(PrimaryButtonStyle())
                        .accessibilityIdentifier("copyTable\(i)")
                    }
                }
                if report.tables.isEmpty { EmptyHint(text: "No completed actions with evidence this week yet.") }
                if !report.outstanding.isEmpty {
                    SectionHeader("Still open from earlier")
                    ForEach(Array(report.outstanding.enumerated()), id: \.offset) { _, o in
                        VStack(alignment: .leading) {
                            Text("\(o.account) · \(o.project)").font(.subheadline.weight(.bold))
                            Text(o.summary).font(.subheadline)
                            Text("Since \(Fmt.day(o.since, ctx: model.ctx))").font(.caption).foregroundStyle(Palette.secondary)
                        }
                    }
                }
                ForEach(report.unknowns, id: \.self) { Label($0, systemImage: "questionmark.circle").font(.footnote).foregroundStyle(Palette.secondary) }
            }
            .padding(Metrics.margin)
        }
        .background(Palette.canvas)
        .navigationTitle("Specs update")
    }
}

/// F07: time from timers and logged blocks (never double counted), outcomes and evidence-backed wins.
struct CareerView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let summary = CareerEngine.summary(model.snapshot, week: model.ctx.weekInterval(containing: model.now))
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(summary.prompt).font(.headline)
                Card {
                    ForEach(summary.byCategory, id: \.category) { c in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(c.category.title).font(.subheadline.weight(.semibold))
                                Spacer()
                                Text("\(Fmt.minutes(c.minutes))\(c.targetMinutes.map { " of \(Fmt.minutes($0))" } ?? "")").font(.subheadline).monospacedDigit().foregroundStyle(Palette.secondary)
                            }
                            ProgressView(value: Double(c.minutes), total: Double(max(c.targetMinutes ?? max(c.minutes, 1), 1))).tint(Palette.primary)
                            if c.outcomes > 0 { Text("\(c.outcomes) outcome\(c.outcomes == 1 ? "" : "s")").font(.caption).foregroundStyle(Palette.primary) }
                        }
                    }
                }
                if !summary.confirmedWins.isEmpty {
                    SectionHeader("Confirmed wins")
                    ForEach(summary.confirmedWins) { o in ListRow(leading: nil, style: .init(symbol: "trophy", fill: Palette.creative, tint: Palette.onCreative), title: o.title, subtitle: o.evidence.map(\.label).joined(separator: " · "), chevron: false) }
                }
                if !summary.missingNextAction.isEmpty {
                    SectionHeader("Needs a next action")
                    ForEach(summary.missingNextAction) { o in ListRow(leading: nil, style: .init(symbol: "arrow.right.circle", fill: Palette.appointment, tint: Palette.onAppointment), title: o.title, subtitle: o.stage.rawValue, chevron: false) }
                }
                if !summary.missingFollowUps.isEmpty {
                    SectionHeader("Follow-ups to set")
                    ForEach(summary.missingFollowUps) { e in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(e.summary).font(.subheadline.weight(.semibold))
                            Button("Draft an achievement") {
                                guard let d = CareerEngine.draftAchievement(from: e.id, in: model.snapshot, contribution: nil) else { return }
                                model.perform("Save achievement", toast: "Achievement saved with evidence") { s, env in
                                    _ = s.saveAchievement(title: d.title, contribution: d.contribution, evidence: d.evidence, outcome: d.outcome, questions: d.questions, category: d.category, eventIDs: [e.id], env: env)
                                }
                            }.font(.subheadline)
                        }
                    }
                }
                if !model.snapshot.achievements.isEmpty {
                    SectionHeader("Achievements")
                    ForEach(model.snapshot.achievements) { a in
                        Card {
                            Text(a.title).font(.headline)
                            Text(a.contribution).font(.subheadline)
                            Text(a.evidence.map(\.label).joined(separator: " · ")).font(.caption).foregroundStyle(Palette.secondary)
                            ForEach(a.unresolvedQuestions, id: \.self) { Text("? \($0)").font(.caption).foregroundStyle(Palette.onCreative) }
                        }
                    }
                }
                Text(summary.coverageNote).font(.caption).foregroundStyle(Palette.secondary)
            }
            .padding(Metrics.margin)
        }
        .background(Palette.canvas)
        .navigationTitle("Career progress")
    }
}
