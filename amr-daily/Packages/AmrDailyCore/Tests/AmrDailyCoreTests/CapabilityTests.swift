import XCTest
@testable import AmrDailyCore

/// F01–F10 required results plus at least one failure or cancellation case each.
final class CapabilityTests: XCTestCase {

    // MARK: F01

    func testF01FourProposalsLeaveTimeReapplyAndUndo() throws {
        let fx = Fx(9, 12)
        let gym = fx.session("Gym", fx.at(19), buffers: BufferSpec(travelBefore: 25, change: 10, shower: 15))
        let dir = fx.tempDir()
        let store = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        store.replace(with: fx.s)
        let text = "انقل التمرين للساعة تمانية بالليل، وفكرني أبعت الـ test reports بكرة الساعة عشرة الصبح. Parking was 12 dirhams. فكرة نعمل فيديو قصير للحاسبة."
        let (captureResult, _) = store.transaction("Capture") { $0.commitCapture(text: text, source: .dictation, env: fx.env) }
        guard case .saved(let capture) = captureResult else { return XCTFail() }
        let preview = try XCTUnwrap(BrainDumpPlanner(snapshot: store.snapshot, env: fx.env).preview(captureID: capture.id))
        XCTAssertEqual(preview.proposals.count, 4)
        let move = preview.proposals[0]
        XCTAssertEqual(move.kind, .moveTraining)
        XCTAssertEqual(move.time, LocalTime(hour: 20))
        XCTAssertEqual(fx.ctx.hhmm(move.newLeaveAt!), "19:25")
        XCTAssertEqual(gym.buffers.departureLeadMinutes, 35)
        let reminder = preview.proposals[1]
        XCTAssertEqual(fx.ctx.instant(on: reminder.date!, at: reminder.time!), fx.ctx.date(2026, 12, 17, 10, 0))

        let (_, batch) = store.transaction("Apply") { $0.applyProposals(preview.proposals, captureID: capture.id, env: fx.env) }
        let (again, _) = store.transaction("Apply again") { $0.applyProposals(preview.proposals, captureID: capture.id, env: fx.env) }
        XCTAssertEqual(again.skippedAsAlreadyApplied, 4)
        XCTAssertEqual(store.snapshot.session(gym.id)?.start, fx.at(20))
        XCTAssertEqual(store.snapshot.expenses.count, 1)
        XCTAssertEqual(store.snapshot.reminders.count, 1)

        _ = store.undo(try XCTUnwrap(batch).id)
        XCTAssertEqual(store.snapshot.session(gym.id)?.start, fx.at(19), "old plan restored")
        XCTAssertTrue(store.snapshot.expenses.isEmpty, "ledger restored")
        XCTAssertTrue(store.snapshot.reminders.isEmpty)
        XCTAssertEqual(store.snapshot.capture(capture.id)?.rawText, text, "capture retained")
    }

    func testF01AmbiguousTimeNeverGuessedAndKeepNote() throws {
        let fx = Fx(9, 12)
        fx.session("Gym", fx.at(19))
        guard case .saved(let c) = fx.s.commitCapture(text: "انقل التمرين لتمانية", source: .dictation, env: fx.env) else { return XCTFail() }
        let preview = try XCTUnwrap(BrainDumpPlanner(snapshot: fx.s, env: fx.env).preview(captureID: c.id))
        XCTAssertEqual(preview.proposals[0].section, .needsClarification)
        let result = fx.s.applyProposals(preview.proposals, captureID: c.id, env: fx.env)
        XCTAssertTrue(result.created.isEmpty && result.updated.isEmpty, "nothing applied while unclear")
        fx.s.keepCaptureAsNote(c.id, env: fx.env)
        XCTAssertEqual(fx.s.capture(c.id)?.state, .keptAsNote)
    }

    // MARK: F02

    private func f02Fixture() -> (Fx, TaskItem, TimeBlock) {
        let fx = Fx(10, 0)
        let main = fx.task("Ceresit review")
        fx.s.pinTask(main.id, finishCriteria: "Decision sent", env: fx.env)
        var b = fx.block("Ceresit review", fx.at(10), fx.at(12), kind: .flexible, category: .task)
        b.taskID = main.id
        fx.s.upsert(\.blocks, b)
        return (fx, main, b)
    }

    private func completeUnrelated(_ fx: Fx, _ n: Int) {
        for i in 0..<n {
            fx.set(10, 10 + i * 5)
            let t = fx.task("Small thing \(i)")
            fx.s.completeTask(t.id, env: fx.env)
        }
        fx.set(10, 40)
    }

    func testF02ThreeCompletionsAskOnce() {
        let (fx, main, _) = f02Fixture()
        completeUnrelated(fx, 3)
        let prompt = ProcrastinationCheck.evaluate(fx.s, now: fx.now)
        XCTAssertEqual(prompt?.taskID, main.id)
        XCTAssertEqual(prompt?.question, "Three other tasks are done. Has Ceresit review moved forward?")
        fx.s.markPromptShown(prompt!.promptKey, at: fx.now)
        XCTAssertNil(ProcrastinationCheck.evaluate(fx.s, now: fx.now), "once per block")
    }

    func testF02SilentCases() {
        do { let (fx, _, _) = f02Fixture(); completeUnrelated(fx, 2); XCTAssertNil(ProcrastinationCheck.evaluate(fx.s, now: fx.now), "two") }
        do {
            let (fx, main, _) = f02Fixture()
            let dep = fx.task("Get lab data")
            fx.s.update(\.tasks, id: main.id) { $0.dependencyTaskID = dep.id }
            completeUnrelated(fx, 3)
            XCTAssertNil(ProcrastinationCheck.evaluate(fx.s, now: fx.now), "documented dependency")
        }
        do {
            let (fx, main, _) = f02Fixture()
            fx.set(10, 5); fx.s.changePriority(main.id, to: 3, env: fx.env)
            completeUnrelated(fx, 3)
            XCTAssertNil(ProcrastinationCheck.evaluate(fx.s, now: fx.now), "priority switch")
        }
        do {
            let (fx, main, _) = f02Fixture()
            fx.set(10, 5); fx.s.recordProgress(main.id, note: "Outline", env: fx.env)
            completeUnrelated(fx, 3)
            XCTAssertNil(ProcrastinationCheck.evaluate(fx.s, now: fx.now), "recorded start")
        }
    }

    func testF02GoodEnoughPrompt() {
        let fx = Fx(10, 0)
        var t = fx.task("Specs update deck", estimate: 20)
        t.finishCriteria = "Four slides with sources"
        fx.s.upsert(\.tasks, t)
        _ = fx.s.startFocus(taskID: t.id, minutes: 45, env: fx.env)
        fx.set(10, 35)
        XCTAssertEqual(ProcrastinationCheck.goodEnough(fx.s, taskID: t.id, now: fx.now)?.finishCriteria, "Four slides with sources")
        XCTAssertNil(ProcrastinationCheck.goodEnough(fx.s, taskID: fx.task("No criteria").id, now: fx.now))
    }

    // MARK: F03

    func testF03TwentyMinuteOverlapAndCancelUnchanged() {
        let fx = Fx(12, 0)
        let training = fx.session("Gym", fx.at(19), buffers: BufferSpec(travelBefore: 25, change: 10))
        XCTAssertEqual(fx.ctx.hhmm(training.leaveAt!), "18:25")
        let before = fx.s
        let result = SchedulePreviewer(planner: fx.planner).preview(ProposedCommitment(title: "Call", start: fx.at(18), end: fx.at(18, 45)))
        XCTAssertEqual(result.totalOverlapMinutes, 20)
        XCTAssertEqual(result.headline, "You need to leave at 18:25")
        XCTAssertEqual(result.constraintSentence, "The proposed call ends at 18:45.")
        XCTAssertTrue(result.alternatives.contains { $0.title == "Finish by 18:25" })
        XCTAssertEqual(fx.s, before)
    }

    func testF03ImportedConflictIsOnlyFlagged() {
        let fx = Fx(8, 0)
        var a = fx.block("Imported A", fx.at(10), fx.at(11)); a.source = ExternalSource(provider: .eventKitCalendar, externalID: "a")
        var b = fx.block("Imported B", fx.at(10, 30), fx.at(11, 30)); b.source = ExternalSource(provider: .eventKitCalendar, externalID: "b")
        fx.s.upsert(\.blocks, a); fx.s.upsert(\.blocks, b)
        let r = SchedulePreviewer(planner: fx.planner).preview(ProposedCommitment(title: "Lunch", start: fx.at(13), end: fx.at(14)))
        XCTAssertTrue(r.isClear)
        XCTAssertEqual(r.importedConflicts.count, 1)
        XCTAssertFalse(fx.s.moveFlexibleBlock(a.id, to: fx.at(15), env: fx.env), "imported events are never moved")
    }

    // MARK: F04

    private func samples(_ minutes: [Int]) -> [DurationSample] {
        let base = TimeContext.dubai.date(2026, 12, 1, 9)
        return minutes.enumerated().map { i, m in DurationSample(group: DurationGroup(activity: .technicalSubmission), minutes: m, completedAt: base.addingTimeInterval(Double(i) * 86400)) }
    }

    func testF04MedianAndThresholds() {
        let g = DurationGroup(activity: .technicalSubmission)
        XCTAssertEqual(DurationEstimator.estimate(samples: samples([22, 25, 28, 32, 50]), group: g).median, 28)
        XCTAssertNil(DurationEstimator.estimate(samples: samples([22, 25, 28, 32]), group: g).median, "four never estimate")
        XCTAssertEqual(DurationEstimator.estimate(samples: samples([22, 25, 28, 32]), group: g).label, "Building history · 4 of 5")
        XCTAssertEqual(DurationEstimator.estimate(samples: samples([20, 22, 26, 30, 40, 60]), group: g).median, 28, "even sample")
        // Last ten only: the two oldest (huge) values are ignored.
        let twelve = samples([500, 500, 10, 10, 10, 10, 10, 20, 20, 20, 20, 20])
        let est = DurationEstimator.estimate(samples: twelve, group: g)
        XCTAssertEqual(est.used.count, 10)
        XCTAssertEqual(est.median, 15)
    }

    func testF04UnattendedTimerExcludedAndAcceptOnlyUpdatesPlan() {
        let fx = Fx(9, 0)
        let t = fx.task("Submission", estimate: 20, activity: .technicalSubmission)
        _ = fx.s.startFocus(taskID: t.id, minutes: 25, env: fx.env)
        fx.set(12, 0)
        fx.s.markUnattendedTimers(env: fx.env)
        fx.s.completeTask(t.id, env: fx.env)
        let s = DurationEstimator.samples(from: fx.s)
        XCTAssertEqual(s.first?.eligible, false)
        XCTAssertEqual(s.first?.exclusionReason, "Unattended timer")
        fx.s.acceptEstimate(t.id, minutes: 28, env: fx.env)
        XCTAssertEqual(fx.s.task(t.id)?.estimateMinutes, 28)
        XCTAssertEqual(fx.s.task(t.id)?.originalEstimateMinutes, 20)
    }

    // MARK: F05

    func testF05ExperimentFromThreeLinkedNotesAndDeleteKeepsOriginals() throws {
        let fx = Fx(10, 0)
        let project = Project(id: fx.ids.next(), name: "Ceresit", area: .work)
        fx.s.projects.append(project)
        let titles = [("QR label on a sample", "QR opens the calculator"), ("Tile calculator", "Adhesive per tile size"), ("Consultant demonstration", "Show the calculator")]
        var ids: [UUID] = []
        for (i, (t, b)) in titles.enumerated() {
            var idea = Idea(id: fx.ids.next(), title: t, body: b, createdAt: fx.at(9, i), tags: ["calculator"], projectID: project.id, area: .work)
            idea.sourceLabel = ["Site visit", "Desk", "Meeting"][i]
            fx.s.ideas.append(idea); ids.append(idea.id)
        }
        fx.s.ideas.append(Idea(id: fx.ids.next(), title: "Holiday packing list", createdAt: fx.now))
        let clusters = ExperimentBuilder.clusters(in: fx.s)
        XCTAssertEqual(clusters.count, 1)
        XCTAssertEqual(Set(clusters[0].ideaIDs), Set(ids))
        XCTAssertFalse(clusters[0].reasons.isEmpty)
        let d = ExperimentBuilder.draft(for: ids, in: fx.s)
        XCTAssertEqual(d.firstTest, "Can a consultant find the intended calculator from a sample?")
        let e = fx.s.createExperiment(title: d.title, ideaIDs: ids, audience: d.audience, problem: d.problem, output: d.output, firstTest: d.firstTest, signal: d.signal, env: fx.env)
        XCTAssertTrue(ids.allSatisfy { fx.s.idea($0)!.experimentIDs == [e.id] })
        XCTAssertTrue(fx.s.blocks.isEmpty, "no session unless I choose")
        fx.s.deleteExperiment(e.id, env: fx.env)
        XCTAssertTrue(fx.s.experiments.isEmpty)
        XCTAssertEqual(fx.s.ideas.count, 4)
        XCTAssertTrue(ids.allSatisfy { fx.s.idea($0)!.experimentIDs.isEmpty })
    }

    func testF05UnrelatedIdeasDoNotCluster() {
        let fx = Fx(10, 0)
        fx.s.ideas = [Idea(id: fx.ids.next(), title: "German verbs", createdAt: fx.now), Idea(id: fx.ids.next(), title: "Car service", createdAt: fx.now)]
        XCTAssertTrue(ExperimentBuilder.clusters(in: fx.s).isEmpty)
    }

    // MARK: F06

    func testF06SelectsFortyFiveAndKeepsPlan() throws {
        let fx = Fx(12, 0)
        let tmpl = fx.gymTemplate()
        let selected = WorkoutFitter.select(versions: tmpl.versions, available: 80, overhead: 35)
        XCTAssertEqual(selected?.durationMinutes, 45)
        var s = fx.session("Strength A", fx.at(18), buffers: BufferSpec(travelBefore: 15, change: 10, shower: 10), templateID: tmpl.id)
        s.versionID = tmpl.fullVersion?.id; s.baselineVersionID = s.versionID
        fx.s.upsert(\.sessions, s)
        let window = TimeSpan(start: fx.at(17, 45), minutes: 80)
        let fit = try XCTUnwrap(WorkoutFitter(snapshot: fx.s, ctx: fx.ctx, now: fx.now).fit(sessionID: s.id, window: window))
        XCTAssertEqual(fit.selectedVersionID, tmpl.versions[1].id)
        XCTAssertEqual(fit.plannedVersionID, tmpl.fullVersion?.id)
        fx.s.chooseWorkoutVersion(sessionID: s.id, versionID: fit.selectedVersionID!, env: fx.env)
        XCTAssertEqual(fx.s.session(s.id)?.durationMinutes, 45)
        XCTAssertEqual(fx.s.session(s.id)?.baselineVersionID, tmpl.fullVersion?.id, "planned version kept for comparison")
    }

    func testF06NoFitOffersSlotOrRestAndFixedClassPreserved() throws {
        let fx = Fx(12, 0)
        let tmpl = fx.gymTemplate()
        let s = fx.session("Strength A", fx.at(18), buffers: BufferSpec(travelBefore: 15, change: 10, shower: 10), templateID: tmpl.id)
        let fit = try XCTUnwrap(WorkoutFitter(snapshot: fx.s, ctx: fx.ctx, now: fx.now).fit(sessionID: s.id, window: TimeSpan(start: fx.at(17, 45), minutes: 40)))
        XCTAssertNil(fit.selectedVersionID)
        XCTAssertTrue(fit.options.contains { $0.kind == .otherSlot })
        XCTAssertTrue(fit.options.contains { $0.kind == .rest })

        let muay = fx.session("Muay Thai", type: .muayThai, fx.at(19, 30), fixed: true)
        let fixedFit = try XCTUnwrap(WorkoutFitter(snapshot: fx.s, ctx: fx.ctx, now: fx.now).fit(sessionID: muay.id))
        XCTAssertEqual(fixedFit.options.first?.kind, .keepFixedClass)
        XCTAssertFalse(fx.s.moveSession(muay.id, to: fx.at(20), env: fx.env), "fixed class keeps its published start")
    }

    // MARK: F07

    func testF07NoConfirmedWinsWithoutEvidenceAndMissingFollowUp() {
        let fx = Fx(18, 0, kind: .real)
        let acc = Account(id: fx.ids.next(), name: "Atlas Consultants")
        fx.s.accounts.append(acc)
        fx.s.logWorkEvent(kind: .submission, summary: "Submitted data sheet", at: fx.at(10, day: -1), accountID: acc.id, projectID: nil, nextAction: "Chase approval", env: fx.env)
        fx.s.logWorkEvent(kind: .meetingHeld, summary: "Consultant meeting", at: fx.at(11), accountID: acc.id, projectID: nil, env: fx.env)
        var opp = Opportunity(id: fx.ids.next(), title: "Pilot", createdAt: fx.now, accountID: acc.id, stage: .approval)
        opp.updatedAt = fx.now
        fx.s.opportunities.append(opp)
        XCTAssertFalse(fx.s.setOpportunityStage(opp.id, .confirmedWin, env: fx.env), "no win without evidence")
        let t = fx.task("Prepare submission", activity: .technicalSubmission)
        _ = fx.s.startFocus(taskID: t.id, minutes: 25, env: fx.env)
        fx.set(18, 25)
        fx.s.finishTimer(fx.s.timers[0].id, stepDone: true, env: fx.env)
        let summary = CareerEngine.summary(fx.s, week: fx.ctx.weekInterval(containing: fx.now))
        XCTAssertTrue(summary.confirmedWins.isEmpty)
        XCTAssertEqual(summary.byCategory.first { $0.category == .technicalDelivery }?.minutes, 25)
        XCTAssertFalse(summary.byCategory.first { $0.category == .technicalDelivery }!.entries.isEmpty)
        XCTAssertEqual(summary.missingFollowUps.count, 1)
        XCTAssertEqual(summary.missingNextAction.map(\.id), [opp.id])
        let draft = CareerEngine.draftAchievement(from: fx.s.workEvents[0].id, in: fx.s, contribution: nil)
        XCTAssertEqual(draft?.outcome, "Submission recorded; outcome not yet confirmed")
        XCTAssertTrue(draft!.questions.contains("What evidence documents this?"))
    }

    // MARK: F08

    func testF08OncePerBlockAndSilentOutsideOrPaused() {
        let fx = Fx(10, 0)
        fx.enable("A18")
        let t = fx.task("Specs")
        var b = fx.block("Focus: specs", fx.at(10), fx.at(11), kind: .flexible, category: .focus)
        b.taskID = t.id; fx.s.upsert(\.blocks, b)
        XCTAssertTrue(fx.run("A18", origin: .shortcut, occurrence: "open-1").isOffered)
        fx.set(10, 5)
        XCTAssertFalse(fx.run("A18", origin: .shortcut, occurrence: "open-2").isOffered, "same block")
        fx.set(12, 0)
        XCTAssertFalse(fx.run("A18", origin: .shortcut, occurrence: "open-3").isOffered, "outside block")
        let fx2 = Fx(10, 0)
        fx2.enable("A18"); fx2.s.updateRule("A18") { $0.paused = true }
        fx2.block("Focus", fx2.at(10), fx2.at(11), kind: .flexible, category: .focus)
        XCTAssertEqual(fx2.run("A18", origin: .shortcut).suppressionReason, "Paused")

        let prompt = InstagramPrompt(blockID: b.id, lastTaskID: t.id, lastTaskTitle: "Specs", purposes: InstagramPurpose.allCases, reminderOptions: [10])
        let r = fx.s.answerInstagramPrompt(prompt, purpose: .researching, returnAfterMinutes: 10, env: fx.env)
        XCTAssertEqual(r?.fireAt, fx.now.addingTimeInterval(600))
        XCTAssertNil(fx.s.answerInstagramPrompt(prompt, purpose: nil, returnAfterMinutes: nil, env: fx.env), "dismiss immediately")
    }

    // MARK: F09

    func testF09GymArrivalPlusNFCOneOfferNoAttendance() {
        let fx = Fx(18, 50)
        fx.enable("A20", "A21")
        let tmpl = fx.gymTemplate()
        let s = fx.session("Strength A", fx.at(19), templateID: tmpl.id)
        XCTAssertTrue(fx.run("A20", origin: .shortcut, occurrence: "arrive-1").isOffered)
        XCTAssertFalse(fx.run("A21", origin: .shortcut, occurrence: "tag-1").isOffered)
        XCTAssertEqual(fx.s.session(s.id)?.status, .planned)
        XCTAssertTrue(fx.s.workoutLogs.isEmpty, "arrival never records attendance")
    }

    func testF09WalletWithoutAmountStaysDraftAndPrivateDriveBrief() {
        let fx = Fx(8, 0)
        let draft = WalletDrafts.draft(from: WalletSignal(merchant: "Coffee Lab", amountText: nil, currency: nil, cardName: "Card", at: fx.now), snapshot: fx.s)
        XCTAssertTrue(draft.needsAmount)
        let e = fx.s.postExpense(amount: draft.amount, category: draft.category, merchant: draft.merchant, at: fx.now, source: .wallet, env: fx.env)
        XCTAssertEqual(e.status, .draft)
        XCTAssertTrue(Ledger.totals(fx.s, in: fx.ctx.dayInterval(fx.today)).isEmpty)

        var call = fx.block("Atlas Consultants pricing", fx.at(9, 30), fx.at(10), category: .meeting, buffers: BufferSpec(travelBefore: 20))
        call.location = "Office"; fx.s.upsert(\.blocks, call)
        var owe = fx.task("Send AED 4,500 quote to Atlas"); owe.commitment = .iOwe; fx.s.upsert(\.tasks, owe)
        let brief = DriveBrief.make(fx.s, ctx: fx.ctx, now: fx.now)
        XCTAssertFalse(brief.text.contains("Atlas"))
        XCTAssertFalse(brief.text.contains("4,500"))
        XCTAssertTrue(brief.text.contains("Leave by 09:10"))
    }

    // MARK: F10

    func testF10FilteredBookingOffersOneLink() {
        let fx = Fx(12, 0)
        let session = fx.session("Muay Thai", type: .muayThai, fx.at(19, 30), fixed: true)
        let filter = SignalFilter(allowedApps: ["ClassPass"], keywords: ["booked"])
        let signal = IncomingSignal(kind: .notification, appName: "ClassPass", title: "You're booked", body: "Muay Thai today 19:30", receivedAt: fx.now, osMajorVersion: 27)
        guard case .propose(let p) = SignalImporter.evaluate(signal, filter: filter, snapshot: fx.s, ctx: fx.ctx) else { return XCTFail() }
        XCTAssertEqual(p.action, .linkToSession(session.id))
        XCTAssertNotNil(fx.s.applySignal(p, signalKey: "n1", env: fx.env))
        XCTAssertNil(fx.s.applySignal(p, signalKey: "n1", env: fx.env), "single link")
    }

    func testF10UnsupportedSensitiveOrEmptyNeverCreates() {
        let fx = Fx(12, 0)
        let before = fx.s
        let old = IncomingSignal(kind: .screenshot, body: "text", receivedAt: fx.now, osMajorVersion: 26)
        guard case .rejected = SignalImporter.evaluate(old, filter: nil, snapshot: fx.s, ctx: fx.ctx) else { return XCTFail("unsupported") }
        let otp = IncomingSignal(kind: .notification, appName: "Bank", body: "Your verification code is 482913", receivedAt: fx.now, osMajorVersion: 27)
        guard case .rejected = SignalImporter.evaluate(otp, filter: SignalFilter(allowedApps: ["Bank"], keywords: []), snapshot: fx.s, ctx: fx.ctx) else { return XCTFail("sensitive") }
        let empty = IncomingSignal(kind: .screenshot, receivedAt: fx.now, osMajorVersion: 27)
        guard case .askForContent = SignalImporter.evaluate(empty, filter: nil, snapshot: fx.s, ctx: fx.ctx) else { return XCTFail("empty") }
        XCTAssertEqual(fx.s, before)
        // Manual share on iOS 26 works without a notification trigger.
        let share = IncomingSignal(kind: .share, body: "Tile size chart", receivedAt: fx.now, osMajorVersion: 26)
        guard case .propose(let p) = SignalImporter.evaluate(share, filter: nil, snapshot: fx.s, ctx: fx.ctx) else { return XCTFail("share") }
        XCTAssertEqual(p.action, .newCapture)
    }
}
