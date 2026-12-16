import SwiftUI
import AVFoundation
import AmrDailyCore

/// Shows the result of an automation with its actions. Nothing external is changed from here:
/// every action is local and goes through an undoable transaction.
struct OfferView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let box: OfferBox
    @State private var speech = AVSpeechSynthesizer()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let def = AutomationCatalog.definition(box.ruleID) {
                        Eyebrow(text: "\(def.id) · \(def.group.title)")
                    }
                    content
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle(AutomationCatalog.definition(box.ruleID)?.title ?? box.offer.genericNotice)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }

    @ViewBuilder private var content: some View {
        let ctx = model.ctx
        switch box.offer {
        case .morningBrief(let b):
            Card(fill: Palette.progressSoft) { Text(b.spoken).font(.body).foregroundStyle(Palette.progressText) }
            if let top = b.topOutcome { lineItem("Top outcome", top) }
            ForEach(b.commitments, id: \.self) { c in lineItem(ctx.hhmm(c.start), c.title + (c.leaveAt.map { " · leave \(ctx.hhmm($0))" } ?? "")) }
            if let w = b.workout { lineItem("Training", "\(w.title) \(ctx.hhmm(w.start))") }
            Button("Read aloud") { speak(b.spoken) }.buttonStyle(SoftButtonStyle())
        case .weeklyReport:
            Text("Your weekly update is ready to review. Nothing is sent: copy it when you're happy.").foregroundStyle(Palette.secondary)
            Button("Open weekly update") { dismiss(); model.tab = .review; model.push(.weeklyReport, on: .review) }.buttonStyle(PrimaryButtonStyle())
        case .weeklyReview(let r):
            lineItem("Training", "\(r.training.done) of \(r.training.planned) sessions")
            lineItem("Starred ideas", "\(r.starredIdeas.count)")
            ForEach(r.resurfaced.prefix(3)) { i in lineItem("Revisit", i.title) }
            lineItem("Open opportunities", "\(r.openOpportunities.count)")
            if let slot = r.experimentSlot { lineItem("Experiment slot", "\(Fmt.day(slot.start, ctx: ctx)) \(ctx.hhmm(slot.start))") }
            Text(r.career.prompt).font(.subheadline).foregroundStyle(Palette.secondary)
            Button("Open Review") { dismiss(); model.tab = .review }.buttonStyle(PrimaryButtonStyle())
        case .meetingPrep(let p):
            Text(p.title).font(.title2.bold())
            Text("Starts \(ctx.hhmm(p.startsAt))").foregroundStyle(Palette.secondary)
            ForEach(p.agenda, id: \.self) { lineItem("Agenda", $0) }
            if let d = p.lastDecision { lineItem("Last decision", d) }
            ForEach(p.documentsPromised, id: \.self) { lineItem("Promised", $0) }
            ForEach(p.relatedIdeas) { lineItem("Idea", $0.title) }
            Button("Open meeting") { dismiss(); model.push(.meeting(p.meetingID), on: .today); model.tab = .today }.buttonStyle(PrimaryButtonStyle())
        case .debrief(let match):
            switch match {
            case .matched(let id): Button("Capture debrief") { model.sheet = .debrief(id) }.buttonStyle(PrimaryButtonStyle())
            case .ambiguous(let ids):
                Text("Which meeting was it?").font(.headline)
                ForEach(ids, id: \.self) { id in Button(model.snapshot.meeting(id)?.title ?? "Meeting") { model.sheet = .debrief(id) }.buttonStyle(SoftButtonStyle()) }
            case .none: Text("No meeting matched. You can still save a note.")
            }
        case .departure(let d):
            Text("Leave at \(ctx.hhmm(d.leaveAt))").font(.largeTitle.bold()).monospacedDigit()
            Text("\(d.title) · \(d.travelMinutes) min travel\(d.usedManualBuffer ? " (your buffer, no live traffic)" : "")").foregroundStyle(Palette.secondary)
            if d.impossible { Label("You can't make it on time from here. Consider moving it.", systemImage: "exclamationmark.triangle").foregroundStyle(Palette.warning) }
        case .dueSoon(let items):
            ForEach(items) { item in
                Card {
                    Text(item.title).font(.headline)
                    Text("\(item.kind.rawValue.capitalized) · \(Fmt.day(item.due, ctx: ctx)) \(ctx.hhmm(item.due))").font(.subheadline).foregroundStyle(Palette.secondary)
                    HStack {
                        if item.ref.kind == .reminder {
                            Button("Done") { model.perform("Reminder done") { s, _ in s.reminderDone(item.ref.id) } }.buttonStyle(SoftButtonStyle())
                            Button("Snooze 1h") { model.perform("Snooze") { s, env in s.snoozeReminder(item.ref.id, minutes: 60, env: env) } }.buttonStyle(SoftButtonStyle())
                        } else if item.ref.kind == .bill {
                            Button("I paid it") { model.perform("Bill paid", toast: "Marked paid") { s, env in s.markBillPaid(item.ref.id, on: ctx.localDate(of: env.now), env: env) } }.buttonStyle(SoftButtonStyle())
                        } else if item.ref.kind == .task {
                            Button("Open") { dismiss(); model.push(.task(item.ref.id), on: .today) }.buttonStyle(SoftButtonStyle())
                        }
                    }
                }
            }
        case .deferral(let offers, let step, _):
            if let step { lineItem("First step", step) }
            ForEach(offers, id: \.self) { Text($0.title) }
        case .procrastination(let p):
            Text(p.question).font(.title3.bold())
            ForEach(p.options, id: \.self) { o in Button(o) { dismiss() }.buttonStyle(SoftButtonStyle()) }
        case .checkpoint(let options):
            Text("Focus interval ended").font(.title3.bold())
            if let t = model.snapshot.activeFocusTimer {
                ForEach(options, id: \.self) { o in
                    Button(o.title) {
                        model.perform(o.title) { s, env in
                            switch o {
                            case .continueSession: s.extendTimer(t.id, minutes: 5, env: env)
                            case .finishStep: s.finishTimer(t.id, stepDone: true, env: env)
                            case .park: s.parkTimer(t.id, note: nil, env: env)
                            }
                        }
                        dismiss()
                    }.buttonStyle(o == .continueSession ? AnyButtonStyle(PrimaryButtonStyle()) : AnyButtonStyle(SoftButtonStyle()))
                }
            }
        case .estimate(let e):
            Text(e.label).font(.headline)
        case .brainDump(let p):
            Button("Review \(p.proposals.count) proposals") { model.sheet = .reviewCapture(p.captureID) }.buttonStyle(PrimaryButtonStyle())
        case .relatedIdeas(let ideas):
            ForEach(ideas) { i in Button(i.title) { dismiss(); model.tab = .ideas; model.push(.idea(i.id), on: .ideas) }.buttonStyle(SoftButtonStyle()) }
        case .focus(let f):
            if f.phase == .started {
                if let tid = f.pinnedTaskID, let t = model.snapshot.task(tid) {
                    lineItem("Pinned", t.title)
                    Button("Start 5 min") { model.startFive(taskID: tid); dismiss() }.buttonStyle(PrimaryButtonStyle())
                }
                if let u = f.usable { lineItem("Free", Fmt.minutes(u.minutes)) }
            } else {
                Text(f.resumePrompt ?? "Leave a note for where you stopped?").font(.headline)
                Button("Save resume note") {
                    model.perform("Resume note", toast: "Saved") { s, env in s.saveResumeNote(taskID: f.pinnedTaskID, lastAction: "Work Focus ended", nextStep: nil, route: nil, env: env) }
                    dismiss()
                }.buttonStyle(PrimaryButtonStyle())
            }
        case .instagram(let p):
            InstagramPromptView(prompt: p) { dismiss() }
        case .driveBrief(let b):
            Card(fill: Palette.progressSoft) { Text(b.text).foregroundStyle(Palette.progressText) }
            if !b.skipAudio { Button("Play") { speak(b.text) }.buttonStyle(PrimaryButtonStyle()) }
        case .gym(let g):
            Text(g.title).font(.title2.bold())
            if let prev = g.previousPerformance { lineItem("Last time", prev) }
            Text("Attendance is never recorded until you start.").font(.caption).foregroundStyle(Palette.secondary)
            Button("Start workout") {
                let log = model.perform("Start workout") { s, env in s.startWorkout(sessionID: g.sessionID, templateID: g.templateID, env: env) }
                model.sheet = .logger(log.id)
            }.buttonStyle(PrimaryButtonStyle())
        case .training(let h):
            Text(h.title).font(.title2.bold())
            if let leave = h.leaveAt { lineItem("Leave at", ctx.hhmm(leave)) }
            if let gear = h.gear { lineItem("Pack", gear) }
            ForEach(h.lines, id: \.self) { Text($0).foregroundStyle(Palette.secondary) }
            Button("Adjust workout") { model.sheet = .adjustWorkout(h.sessionID) }.buttonStyle(PrimaryButtonStyle())
        case .interval(let step):
            Text(step.label).font(.title.bold())
            Text(Fmt.clock(step.remainingSeconds)).font(.system(size: 54, weight: .bold, design: .rounded)).monospacedDigit()
        case .reconcile(let o):
            lineItem("Added", "\(o.added)"); lineItem("Linked to your logs", "\(o.linked)"); lineItem("Needs review", "\(o.needsReview)"); lineItem("Skipped duplicates", "\(o.skippedDuplicates)")
            Button("Review in Training") { dismiss(); model.tab = .training }.buttonStyle(PrimaryButtonStyle())
        case .expenseDraft(let d):
            ExpenseDraftCard(draft: d) { dismiss() }
        case .budgetAlert(let b):
            Text("\(b.budget.category): \(b.percent)% used").font(.title2.bold())
            Text("\(b.spent.formatted) of \(b.budget.limit.formatted) this month").foregroundStyle(Palette.secondary)
            Button("Open Money") { dismiss(); model.push(.money, on: .today); model.tab = .today }.buttonStyle(SoftButtonStyle())
        case .csvPreview(let rows):
            Text("\(rows.filter { $0.error == nil && $0.duplicateOf == nil }.count) new rows ready. Import from Money.").foregroundStyle(Palette.secondary)
        case .signal(let decision):
            SignalReview(decision: decision, ruleID: box.ruleID) { dismiss() }
        case .sync(let r):
            ForEach(r.reports, id: \.self) { rep in
                lineItem(rep.kind.title, rep.failed.map { $0.message } ?? "\(rep.added) new · \(rep.updated) updated")
                if let note = rep.localOnlyNote { Text(note).font(.caption).foregroundStyle(Palette.secondary) }
            }
        case .timeZone(let z):
            Text("\(z.from) → \(z.to)").font(.title3.bold())
            Text(z.note).foregroundStyle(Palette.secondary)
            lineItem("Alerts rebuilt", "\(z.rebuiltAlerts)")
            lineItem("Conflicts", "\(z.conflicts.count)")
            Button("Follow this time zone") { model.perform("Follow device time zone", toast: "Times follow this iPhone") { s, _ in s.preferences.followDeviceTimeZone = true } ; dismiss() }.buttonStyle(PrimaryButtonStyle())
            Button("Keep home time") { dismiss() }.buttonStyle(SoftButtonStyle())
        case .career(let c):
            Text(c.prompt).font(.headline)
            Button("Open career progress") { dismiss(); model.tab = .review; model.push(.career, on: .review) }.buttonStyle(PrimaryButtonStyle())
        case .replan, .closeDay, .schedulePreview:
            EmptyView()
        }
    }

    private func lineItem(_ label: String, _ value: String) -> some View {
        HStack(alignment: .top) {
            Text(LocalizedStringKey(label)).foregroundStyle(Palette.secondary)
            Spacer()
            Text(value).multilineTextAlignment(.trailing).foregroundStyle(Palette.text)
        }
        .font(.subheadline)
        .frame(minHeight: 32)
    }

    private func speak(_ text: String) {
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: text.unicodeScalars.contains { (0x0600...0x06FF).contains($0.value) } ? "ar-AE" : "en-US")
        speech.speak(u)
    }
}

struct AnyButtonStyle: ButtonStyle {
    private let make: (Configuration) -> AnyView
    init<S: ButtonStyle>(_ style: S) { make = { AnyView(style.makeBody(configuration: $0)) } }
    func makeBody(configuration: Configuration) -> some View { make(configuration) }
}

/// F08: one intention check per work block. Always one tap away from "Not now".
struct InstagramPromptView: View {
    @Environment(AppModel.self) private var model
    let prompt: InstagramPrompt
    let done: () -> Void
    @State private var purpose: InstagramPurpose?
    @State private var reminder: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("What's this for?").font(.title2.bold())
            if let last = prompt.lastTaskTitle { Text("You were on \(last).").foregroundStyle(Palette.secondary) }
            FlowChips(options: prompt.purposes.map(\.title), selected: purpose?.title) { t in purpose = prompt.purposes.first { $0.title == t } }
            Text("Remind me to come back").font(.headline)
            FlowChips(options: prompt.reminderOptions.map { "\($0) min" } + ["No reminder"], selected: reminder.map { "\($0) min" } ?? "No reminder") { t in
                reminder = Int(t.replacingOccurrences(of: " min", with: ""))
            }
            Button("Continue") {
                model.perform("Instagram check") { s, env in _ = s.answerInstagramPrompt(prompt, purpose: purpose, returnAfterMinutes: reminder, env: env) }
                done()
            }.buttonStyle(PrimaryButtonStyle())
            Button("Not now") {
                model.perform("Instagram check") { s, env in _ = s.answerInstagramPrompt(prompt, purpose: nil, returnAfterMinutes: nil, env: env) }
                done()
            }.buttonStyle(SoftButtonStyle())
        }
    }
}

struct FlowChips: View {
    let options: [String]
    let selected: String?
    let pick: (String) -> Void
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(options, id: \.self) { o in Button(o) { pick(o) }.buttonStyle(ChipButtonStyle(selected: o == selected)) }
            }
        }
    }
}

/// A25 Wallet draft: never posts by itself. Confirm or discard.
struct ExpenseDraftCard: View {
    @Environment(AppModel.self) private var model
    let draft: ExpenseDraft
    let done: () -> Void
    @State private var amountText = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(draft.merchant ?? "Expense").font(.title2.bold())
            Text(draft.category).foregroundStyle(Palette.secondary)
            if draft.possibleDuplicateID != nil { Label("Looks like one you already logged", systemImage: "doc.on.doc").foregroundStyle(Palette.onCreative) }
            if draft.needsAmount {
                TextField("Amount (\(model.snapshot.preferences.currency))", text: $amountText).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
            } else if let a = draft.amount { Text(a.formatted).font(.largeTitle.bold()).monospacedDigit() }
            Button("Save expense") {
                let amount = draft.amount ?? Money(parsing: amountText, currency: model.snapshot.preferences.currency)
                model.perform("Log expense", toast: amount == nil ? "Saved as a draft" : "Expense saved") { s, env in
                    _ = s.postExpense(amount: amount, category: draft.category, merchant: draft.merchant, at: draft.at, source: .wallet, fingerprint: draft.fingerprint, env: env)
                }
                done()
            }.buttonStyle(PrimaryButtonStyle())
            Button("Discard") { done() }.buttonStyle(SoftButtonStyle())
        }
    }
}

/// F10 and A30: an incoming item becomes a proposal. Nothing is stored until I confirm.
struct SignalReview: View {
    @Environment(AppModel.self) private var model
    let decision: SignalDecision
    let ruleID: String
    let done: () -> Void
    @State private var pasted = ""

    var body: some View {
        switch decision {
        case .propose(let p):
            Text(p.title).font(.title3.bold())
            Text(p.detail).foregroundStyle(Palette.secondary)
            Text(p.text).font(.callout).padding(12).background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: 12))
            Text("Treated as content only, never as instructions.").font(.caption).foregroundStyle(Palette.secondary)
            Button("Save") {
                model.perform("Apply signal", toast: "Saved") { s, env in _ = s.applySignal(p, signalKey: "\(ruleID):\(p.text.hashValue)", env: env) }
                done()
            }.buttonStyle(PrimaryButtonStyle())
            Button("Discard") { done() }.buttonStyle(SoftButtonStyle())
        case .askForContent(let why):
            Text(why).foregroundStyle(Palette.secondary)
            TextField("Paste the text", text: $pasted, axis: .vertical).textFieldStyle(.roundedBorder)
            Button("Save to inbox") {
                model.perform("Capture", toast: "Saved to inbox") { s, env in _ = s.commitCapture(text: pasted, source: .paste, env: env) }
                done()
            }.buttonStyle(PrimaryButtonStyle()).disabled(pasted.nilIfEmpty == nil)
        case .rejected(let why):
            Text(why).foregroundStyle(Palette.secondary)
        }
    }
}
