import XCTest
@testable import AmrDailyCore

/// One positive fixture and one paused, duplicate, unavailable or denied fixture for every rule A01–A32.
final class AutomationRuleTests: XCTestCase {

    func testCatalogCompleteAndStates() {
        XCTAssertEqual(AutomationCatalog.rules.map(\.id), (1...32).map { String(format: "A%02d", $0) })
        let fx = Fx()
        XCTAssertEqual(AutomationEngine.status(of: "A01", in: fx.s), .off)
        fx.enable("A01", "A19", "A27")
        XCTAssertEqual(AutomationEngine.status(of: "A01", in: fx.s), .readyToTest)
        XCTAssertEqual(AutomationEngine.status(of: "A19", in: fx.s), .needsSetup)
        XCTAssertEqual(AutomationEngine.status(of: "A27", in: fx.s, osMajorVersion: 26), .unavailable)
        _ = fx.run("A01", origin: .simulated)
        XCTAssertEqual(AutomationEngine.status(of: "A01", in: fx.s), .readyToTest, "a simulation never verifies on device")
        XCTAssertTrue(fx.s.runHistory.last!.simulated)
        _ = fx.run("A19", origin: .shortcut, occurrence: "drive-1")
        XCTAssertEqual(AutomationEngine.status(of: "A19", in: fx.s), .verifiedOnDevice)
        var demo = fx.s
        demo.profileKind = .demo
        XCTAssertNotEqual(AutomationEngine.status(of: "A19", in: demo), .verifiedOnDevice, "demo runs never count as verified")
        fx.s.updateRule("A01") { $0.paused = true }
        XCTAssertEqual(AutomationEngine.status(of: "A01", in: fx.s), .paused)
        XCTAssertTrue(fx.s.runHistory.allSatisfy { !$0.reason.contains("Consultant") }, "run history is redacted")
    }

    func testQuietHoursHoldAlertsAndCooldown() {
        let fx = Fx(23, 30)
        fx.enable("A01")
        let r = fx.run("A01")
        XCTAssertTrue(r.isOffered); XCTAssertFalse(r.alerts)
        let fx2 = Fx(9, 0)
        fx2.enable("A09"); fx2.s.updateRule("A09") { $0.cooldownMinutes = 60 }
        _ = fx2.s.addReminder("Pay rent", at: fx2.at(12), kind: .bill, env: fx2.env)
        XCTAssertTrue(fx2.run("A09", occurrence: "1").isOffered)
        fx2.set(9, 30)
        XCTAssertEqual(fx2.run("A09", occurrence: "2").suppressionReason, "Cooldown")
    }

    func testA01MorningBrief() {
        let fx = Fx(7, 0); fx.enable("A01")
        fx.block("Consultant call", fx.at(9, 45), fx.at(10, 15), buffers: BufferSpec(prep: 10))
        fx.session("Gym", fx.at(19))
        guard case .offered(.morningBrief(let b), _) = fx.run("A01") else { return XCTFail() }
        XCTAssertEqual(b.commitments.count, 2)
        XCTAssertEqual(fx.ctx.hhmm(b.leaveTimes.first!.at), "18:25")
        XCTAssertEqual(fx.run("A01").suppressionReason, "Duplicate", "first open and 07:00 are one occurrence")
    }

    func testA02Replan() {
        let fx = Fx(12, 30); fx.enable("A02")
        let t = fx.task("Draft")
        var missed = fx.block("Draft", fx.at(10), fx.at(11), kind: .flexible, category: .task); missed.taskID = t.id; fx.s.upsert(\.blocks, missed)
        guard case .offered(.replan(let p), _) = fx.run("A02") else { return XCTFail() }
        XCTAssertEqual(p.moves.first?.to.start, fx.at(12, 30))
        XCTAssertEqual(fx.s.block(missed.id)?.start, fx.at(10), "dismissing keeps the day")
        fx.s.applyReplan(p.moves, env: fx.env)
        XCTAssertEqual(fx.s.block(missed.id)?.start, fx.at(12, 30))
        let empty = Fx(12, 30); empty.enable("A02")
        XCTAssertFalse(empty.run("A02").isOffered)
    }

    func testA03CloseDay() {
        let fx = Fx(22, 30); fx.enable("A03")
        var t = fx.task("Specs"); t.plannedStart = fx.at(15); fx.s.upsert(\.tasks, t)
        guard case .offered(.closeDay(let summary), _) = fx.run("A03") else { return XCTFail() }
        XCTAssertEqual(summary.open.map(\.taskID), [t.id])
        fx.s.closeDay(fx.today, choices: [:], firstStepTomorrow: nil, skipped: true, env: fx.env)
        XCTAssertEqual(fx.s.task(t.id)?.plannedStart, fx.at(15), "skipping never bulk-rolls tasks")
        fx.s.closeDay(fx.today, choices: [t.id: .move], firstStepTomorrow: "Open the specs file", env: fx.env)
        XCTAssertNil(fx.s.task(t.id)?.plannedStart)
        fx.s.updateRule("A03") { $0.paused = true }
        XCTAssertEqual(fx.run("A03", occurrence: "x").suppressionReason, "Paused")
    }

    func testA04WeeklyReportTablesOfFourAndCutoff() {
        let fx = Fx(19, 0, kind: .real)
        fx.set(19, 0, day: 1) // Thursday 17 Dec 19:00
        fx.enable("A04")
        var accounts: [Account] = []
        for (i, n) in ["Atlas", "Brightline", "Cedar", "Delta", "Eastgate"].enumerated() {
            let a = Account(id: fx.ids.next(), name: n, classification: i == 2 ? nil : "Known")
            accounts.append(a); fx.s.accounts.append(a)
            fx.s.logWorkEvent(kind: .submission, summary: "Submitted \(n) data", at: fx.at(10, day: -1), accountID: a.id, projectID: nil, env: fx.env)
        }
        fx.s.logWorkEvent(kind: .documentSent, summary: "After cutoff", at: fx.at(20, day: 1), accountID: accounts[0].id, projectID: nil, env: fx.env)
        fx.s.logWorkEvent(kind: .request, summary: "Old request", at: fx.at(10, day: -10), accountID: accounts[1].id, projectID: nil, nextAction: "Chase", env: fx.env)
        guard case .offered(.weeklyReport(let r, _), _) = fx.run("A04") else { return XCTFail() }
        XCTAssertEqual(r.tables.count, 2)
        XCTAssertEqual(r.tables[0].accounts.count, 4)
        XCTAssertTrue(r.tables[1].isPartial)
        XCTAssertFalse(r.tables.flatMap(\.rows).contains { $0.actionCompleted == "After cutoff" })
        XCTAssertEqual(r.outstanding.map(\.summary), ["Old request"])
        XCTAssertTrue(r.unknowns.contains { $0.contains("classification unknown") })
        XCTAssertTrue(r.tables[0].copyText.hasPrefix("Account\tProject\tAction Completed\tAction"))
        XCTAssertTrue(r.cutoffLabel.contains("19:00"))
        XCTAssertEqual(fx.run("A04").suppressionReason, "Duplicate")
    }

    func testA04BusyOffersAfterBlock() {
        let fx = Fx(9, 0); fx.set(9, 0, day: 1)
        fx.block("Training", fx.at(18, 30, day: 1), fx.at(20, day: 1))
        XCTAssertEqual(WeeklyReportGenerator.reviewTime(fx.s, now: fx.now).offerAfter, fx.at(20, day: 1))
    }

    func testA05WeeklyReview() {
        let fx = Fx(17, 0); fx.enable("A05")
        var idea = Idea(id: fx.ids.next(), title: "Starred", createdAt: fx.now); idea.starred = true; fx.s.ideas.append(idea)
        guard case .offered(.weeklyReview(let w), _) = fx.run("A05") else { return XCTFail() }
        XCTAssertEqual(w.starredIdeas.map(\.id), [idea.id])
        XCTAssertNotNil(w.experimentSlot)
        let off = Fx(17, 0)
        XCTAssertEqual(off.run("A05").suppressionReason, "Off")
    }

    func testA06MeetingPrepAndDedupe() {
        let fx = Fx(9, 32); fx.enable("A06")
        let project = Project(id: fx.ids.next(), name: "Ceresit"); fx.s.projects.append(project)
        var m = Meeting(id: fx.ids.next(), title: "Consultant call", start: fx.at(9, 45), end: fx.at(10, 15), projectID: project.id)
        m.agenda = ["Calculator"]; m.promisedDocuments = ["Test reports"]; fx.s.meetings.append(m)
        fx.s.decisions.append(Decision(id: fx.ids.next(), text: "Use the QR pilot", at: fx.at(10, day: -2), projectID: project.id))
        guard case .offered(.meetingPrep(let p), _) = fx.run("A06") else { return XCTFail() }
        XCTAssertEqual(p.lastDecision, "Use the QR pilot")
        XCTAssertEqual(p.documentsPromised, ["Test reports"])
        let fx2 = Fx(9, 32); fx2.enable("A06")
        fx2.s.meetings.append(Meeting(id: fx2.ids.next(), title: "Consultant call", start: fx2.at(9, 45), end: fx2.at(10, 15)))
        var r = fx2.s.addReminder("Consultant call", at: fx2.at(9, 45), kind: .task, env: fx2.env); r.alertOwnedByAppleReminders = true
        fx2.s.upsert(\.reminders, r)
        XCTAssertEqual(fx2.run("A06").suppressionReason, "Covered by an existing reminder")
    }

    func testA07DebriefMatchAmbiguityAndDuplicate() {
        let fx = Fx(10, 20); fx.enable("A07")
        var m = Meeting(id: fx.ids.next(), title: "Consultant call", start: fx.at(9, 45), end: fx.at(10, 15)); m.location = "Office"
        fx.s.meetings.append(m)
        guard case .offered(.debrief(.matched(let id)), _) = fx.run("A07", origin: .schedule, occurrence: "end") else { return XCTFail() }
        XCTAssertEqual(id, m.id)
        XCTAssertEqual(fx.run("A07", origin: .shortcut, occurrence: "left-office", fields: ["location": "Office"]).suppressionReason, "Duplicate")
        fx.s.saveDebrief(meetingID: m.id, text: "Agreed pilot", promised: ["Send reports"], owedToMe: ["Approval"], followUp: LocalDate(year: 2026, month: 12, day: 18), decisions: ["Pilot in Jan"], env: fx.env)
        XCTAssertEqual(fx.s.tasks.filter { $0.commitment == .iOwe }.count, 1)
        XCTAssertEqual(fx.s.tasks.filter { $0.commitment == .waitingFor }.count, 1)
        let fx2 = Fx(10, 20); fx2.enable("A07")
        fx2.s.meetings.append(Meeting(id: fx2.ids.next(), title: "A", start: fx2.at(9), end: fx2.at(10, 10)))
        fx2.s.meetings.append(Meeting(id: fx2.ids.next(), title: "B", start: fx2.at(9, 30), end: fx2.at(10, 15)))
        guard case .offered(.debrief(.ambiguous(let ids)), _) = fx2.run("A07") else { return XCTFail() }
        XCTAssertEqual(ids.count, 2)
    }

    func testA08DepartureRecomputeAndImpossible() {
        let fx = Fx(17, 0); fx.enable("A08")
        let s = fx.session("Gym", fx.at(19), buffers: BufferSpec(travelBefore: 25, change: 10))
        guard case .offered(.departure(let d), _) = fx.run("A08", occurrence: "1") else { return XCTFail() }
        XCTAssertEqual(fx.ctx.hhmm(d.leaveAt), "18:25"); XCTAssertTrue(d.usedManualBuffer)
        XCTAssertEqual(fx.run("A08", occurrence: "2").suppressionReason, "Alert already scheduled for this leave time")
        guard case .offered(.departure(let d2), _) = fx.run("A08", occurrence: "3", inputs: AutomationInputs(liveTravelMinutes: [s.id: 40])) else { return XCTFail() }
        XCTAssertEqual(fx.ctx.hhmm(d2.leaveAt), "18:10")
        fx.set(18, 40)
        guard case .offered(.departure(let d3), _) = fx.run("A08", occurrence: "4") else { return XCTFail() }
        XCTAssertTrue(d3.impossible)
    }

    func testA09DueSoonNoDuplicateNativeAlertNoAutoPaid() {
        let fx = Fx(9, 0); fx.enable("A09")
        var native = fx.s.addReminder("Native", at: fx.at(11), kind: .task, env: fx.env); native.alertOwnedByAppleReminders = true; fx.s.upsert(\.reminders, native)
        XCTAssertFalse(fx.run("A09", occurrence: "a").isOffered)
        let bill = Bill(id: fx.ids.next(), name: "Phone", amount: Money(major: 150), nextDue: LocalDate(year: 2026, month: 12, day: 17), leadDays: 2)
        fx.s.bills.append(bill)
        guard case .offered(.dueSoon(let items), _) = fx.run("A09", occurrence: "b") else { return XCTFail() }
        XCTAssertEqual(items.map(\.title), ["Phone"])
        fx.set(10, 0, day: 3)
        XCTAssertNil(fx.s.bills[0].lastMarkedPaid, "never marked paid from a due date")
    }

    func testA10PreviewBeforeChange() {
        let fx = Fx(12, 0); fx.enable("A10")
        fx.session("Gym", fx.at(19), buffers: BufferSpec(travelBefore: 25, change: 10))
        let before = fx.s.sessions
        let r = fx.run("A10", fields: ["title": "Call", "start": "\(fx.at(18).timeIntervalSince1970)", "end": "\(fx.at(18, 45).timeIntervalSince1970)"])
        guard case .offered(.schedulePreview(let p), let alert) = r else { return XCTFail() }
        XCTAssertEqual(p.totalOverlapMinutes, 20); XCTAssertFalse(alert)
        XCTAssertEqual(fx.s.sessions, before)
        XCTAssertFalse(fx.run("A10", occurrence: "none").isOffered)
    }

    func testA11SecondDeferralOnly() {
        let fx = Fx(9, 0); fx.enable("A11")
        let t = fx.task("Prepare technical submission")
        _ = fx.s.deferTask(t.id, to: nil, reason: .deliberate, env: fx.env)
        XCTAssertFalse(fx.run("A11", occurrence: "1", fields: ["taskID": t.id.uuidString]).isOffered)
        _ = fx.s.deferTask(t.id, to: nil, reason: .travel, env: fx.env)
        XCTAssertFalse(fx.run("A11", occurrence: "2", fields: ["taskID": t.id.uuidString]).isOffered, "travel ignored")
        _ = fx.s.deferTask(t.id, to: nil, reason: .deliberate, env: fx.env)
        XCTAssertTrue(fx.run("A11", occurrence: "3", fields: ["taskID": t.id.uuidString]).isOffered)
    }

    func testA12OncePerBlock() {
        let fx = Fx(10, 0); fx.enable("A12")
        let main = fx.task("Main"); fx.s.pinTask(main.id, finishCriteria: nil, env: fx.env)
        var b = fx.block("Main", fx.at(10), fx.at(12), kind: .flexible, category: .task); b.taskID = main.id; fx.s.upsert(\.blocks, b)
        for i in 0..<3 { fx.set(10, 5 + i); fx.s.completeTask(fx.task("t\(i)").id, env: fx.env) }
        XCTAssertTrue(fx.run("A12", occurrence: "1").isOffered)
        XCTAssertFalse(fx.run("A12", occurrence: "2").isOffered)
    }

    func testA13CheckpointNeverCompletes() {
        let fx = Fx(9, 0); fx.enable("A13")
        let t = fx.task("Draft")
        let timer = fx.s.startFocus(taskID: t.id, minutes: 5, env: fx.env)
        XCTAssertFalse(fx.run("A13", occurrence: "early", fields: ["timerID": timer.id.uuidString]).isOffered)
        fx.set(9, 5)
        XCTAssertTrue(fx.run("A13", occurrence: "end", fields: ["timerID": timer.id.uuidString]).isOffered)
        XCTAssertEqual(fx.s.task(t.id)?.status, .inProgress)
    }

    func testA14EstimateOnlyWithFiveSamples() {
        let fx = Fx(9, 0); fx.enable("A14")
        var last: TaskItem?
        for (i, m) in [22, 25, 28, 32].enumerated() {
            fx.set(9 + i, 0)
            let t = fx.task("Submission \(i)", activity: .technicalSubmission)
            let timer = fx.s.startFocus(taskID: t.id, minutes: m, env: fx.env)
            fx.clock.advance(minutes: Double(m)); fx.s.finishTimer(timer.id, stepDone: true, env: fx.env); fx.s.completeTask(t.id, env: fx.env)
            last = t
        }
        XCTAssertFalse(fx.run("A14", occurrence: "4", fields: ["taskID": last!.id.uuidString]).isOffered)
        fx.set(14, 0)
        let t = fx.task("Submission 5", activity: .technicalSubmission)
        let timer = fx.s.startFocus(taskID: t.id, minutes: 50, env: fx.env)
        fx.clock.advance(minutes: 50); fx.s.finishTimer(timer.id, stepDone: true, env: fx.env); fx.s.completeTask(t.id, env: fx.env)
        guard case .offered(.estimate(let e), _) = fx.run("A14", occurrence: "5", fields: ["taskID": t.id.uuidString]) else { return XCTFail() }
        XCTAssertEqual(e.median, 28)
    }

    func testA15CaptureFirstThenPropose() {
        let fx = Fx(9, 0); fx.enable("A15")
        let intake = fx.ids.next()
        guard case .offered(.brainDump(let p), _) = fx.run("A15", origin: .shortcut, occurrence: intake.uuidString, fields: ["text": "Parking 12 AED", "intakeID": intake.uuidString]) else { return XCTFail() }
        XCTAssertEqual(fx.s.captures.count, 1, "capture committed before analysis")
        XCTAssertEqual(p.proposals.first?.kind, .expense)
        XCTAssertEqual(fx.run("A15", origin: .shortcut, occurrence: intake.uuidString, fields: ["text": "Parking 12 AED"]).suppressionReason, "Duplicate")
        XCTAssertEqual(fx.s.captures.count, 1)
    }

    func testA16RelatedIdeasNoCommitments() {
        let fx = Fx(9, 0); fx.enable("A16")
        let p = Project(id: fx.ids.next(), name: "Ceresit"); fx.s.projects.append(p)
        fx.s.ideas.append(Idea(id: fx.ids.next(), title: "QR", createdAt: fx.now, projectID: p.id))
        let m = Meeting(id: fx.ids.next(), title: "Review", start: fx.at(11), end: fx.at(12), projectID: p.id); fx.s.meetings.append(m)
        XCTAssertTrue(fx.run("A16", occurrence: "m", fields: ["meetingID": m.id.uuidString]).isOffered)
        XCTAssertTrue(fx.s.tasks.isEmpty && fx.s.reminders.isEmpty)
        let other = Meeting(id: fx.ids.next(), title: "Other", start: fx.at(13), end: fx.at(14)); fx.s.meetings.append(other)
        XCTAssertFalse(fx.run("A16", occurrence: "o", fields: ["meetingID": other.id.uuidString]).isOffered, "similarity alone links nothing")
    }

    func testA17FocusStartEndAndPaused() {
        let fx = Fx(9, 0); fx.enable("A17")
        let t = fx.task("Pinned"); fx.s.pinTask(t.id, finishCriteria: nil, env: fx.env)
        guard case .offered(.focus(let o), _) = fx.run("A17", origin: .shortcut, occurrence: "on", fields: ["phase": "started"]) else { return XCTFail() }
        XCTAssertEqual(o.pinnedTaskID, t.id)
        guard case .offered(.focus(let e), _) = fx.run("A17", origin: .shortcut, occurrence: "off", fields: ["phase": "ended"]) else { return XCTFail() }
        XCTAssertNotNil(e.resumePrompt)
        fx.s.updateRule("A17") { $0.paused = true }
        XCTAssertEqual(fx.run("A17", origin: .shortcut, occurrence: "on2").suppressionReason, "Paused", "paused safely ignores later invocations")
    }

    func testA18InstagramUnavailableKeepsManual() {
        let fx = Fx(10, 0)
        XCTAssertEqual(fx.run("A18", origin: .shortcut).suppressionReason, "Off")
        fx.block("Focus", fx.at(10), fx.at(11), kind: .flexible, category: .focus)
        XCTAssertTrue(fx.run("A18", origin: .manual).isOffered, "the manual shortcut works even when the automation is off")
    }

    func testA19DriveBriefAudioToggle() {
        let fx = Fx(8, 0); fx.enable("A19")
        guard case .offered(.driveBrief(let b), _) = fx.run("A19", origin: .shortcut, occurrence: "1", fields: ["audio": "0"]) else { return XCTFail() }
        XCTAssertTrue(b.skipAudio)
        XCTAssertEqual(fx.run("A19", origin: .shortcut, occurrence: "2", inputs: AutomationInputs(unavailable: [.carPlay])).suppressionReason, "Unavailable: carPlay")
    }

    func testA20A21ManualStartOnlyAndNFCFallback() {
        let fx = Fx(18, 0); fx.enable("A21")
        let tmpl = fx.gymTemplate()
        guard case .offered(.gym(let g), _) = fx.run("A21", origin: .shortcut, occurrence: "tag", fields: ["templateID": tmpl.id.uuidString]) else { return XCTFail() }
        XCTAssertEqual(g.templateID, tmpl.id)
        XCTAssertTrue(fx.s.workoutLogs.isEmpty)
        _ = fx.s.startWorkout(sessionID: g.sessionID, templateID: g.templateID, env: fx.env)
        XCTAssertEqual(fx.s.workoutLogs.count, 1)
        let off = Fx(18, 0)
        XCTAssertEqual(off.run("A20", origin: .shortcut).suppressionReason, "Off")
    }

    func testA22TrainingApproaches() {
        let fx = Fx(17, 30); fx.enable("A22")
        let tmpl = fx.gymTemplate()
        fx.session("Strength A", fx.at(19), templateID: tmpl.id)
        guard case .offered(.training(let h), _) = fx.run("A22") else { return XCTFail() }
        XCTAssertTrue(h.lines.contains("Leave by 18:25"))
        XCTAssertNotNil(h.fit)
        let none = Fx(17, 30); none.enable("A22")
        XCTAssertFalse(none.run("A22").isOffered)
    }

    func testA23IntervalsPausedAndOnlyInputRecords() {
        let fx = Fx(19, 0); fx.enable("A23")
        let t = WorkoutTemplate(id: fx.ids.next(), name: "MT", type: .muayThai, rounds: [RoundTemplate(id: fx.ids.next(), kind: .pads, rounds: 3, roundSeconds: 180, restSeconds: 60)])
        fx.s.templates.append(t)
        let log = fx.s.startWorkout(sessionID: nil, templateID: t.id, env: fx.env)
        guard case .offered(.interval(let step), _) = fx.run("A23", occurrence: "1", fields: ["logID": log.id.uuidString, "elapsed": "200"]) else { return XCTFail() }
        XCTAssertEqual(step.phase, .rest); XCTAssertEqual(step.remainingSeconds, 40)
        XCTAssertEqual(IntervalProgram.step(rounds: log.rounds, elapsed: 245).label, "Pad work · Round 2")
        XCTAssertTrue(fx.s.log(log.id)!.rounds.allSatisfy { !$0.done }, "timer expiry records nothing")
        fx.s.pauseWorkout(logID: log.id, env: fx.env)
        fx.set(19, 10)
        fx.s.resumeWorkout(logID: log.id, env: fx.env)
        XCTAssertEqual(fx.s.log(log.id)!.pauses.first?.minutes, 10, "pause preserved")
        XCTAssertFalse(fx.run("A23", occurrence: "2", fields: ["logID": UUID().uuidString]).isOffered)
    }

    func testA24ReconcileAndDenied() {
        let fx = Fx(21, 0); fx.enable("A24")
        var hk = WorkoutLog(id: fx.ids.next(), type: .cardio, title: "Run", startedAt: fx.at(6), source: .healthKit)
        hk.endedAt = fx.at(6, 40); hk.external = ExternalSource(provider: .healthKit, externalID: "r1")
        guard case .offered(.reconcile(let o), _) = fx.run("A24", origin: .system, occurrence: "batch1", inputs: AutomationInputs(importedWorkouts: [hk])) else { return XCTFail() }
        XCTAssertEqual(o.added, 1)
        XCTAssertEqual(fx.run("A24", origin: .system, occurrence: "batch2", inputs: AutomationInputs(unavailable: [.health], importedWorkouts: [hk])).suppressionReason, "Unavailable: health")
    }

    func testA25WalletDraftAndDuplicate() {
        let fx = Fx(13, 0); fx.enable("A25")
        _ = fx.s.postExpense(amount: Money(major: 38), category: "Food", merchant: "Cafe", at: fx.at(12, 50), env: fx.env)
        guard case .offered(.expenseDraft(let d), _) = fx.run("A25", origin: .shortcut, occurrence: "tap1", fields: ["merchant": "Cafe", "amount": "38"]) else { return XCTFail() }
        XCTAssertNotNil(d.possibleDuplicateID)
        XCTAssertEqual(fx.s.expenses.count, 1, "asks before posting")
        XCTAssertEqual(fx.run("A25", origin: .shortcut, occurrence: "tap1", fields: ["merchant": "Cafe"]).suppressionReason, "Duplicate")
    }

    func testA26CSVPreviewBudgetOnceRefund() {
        let fx = Fx(12, 0); fx.enable("A26")
        let csv = "date,amount,description\n2026-12-15,45.50,Groceries\n2026-12-15,45.50,Groceries\n2026-12-14,-20,Refund shoes\nbad,1,x\n"
        guard case .offered(.csvPreview(let rows), _) = fx.run("A26", occurrence: "csv", fields: ["csv": csv]) else { return XCTFail() }
        XCTAssertEqual(rows.count, 4)
        XCTAssertNil(rows[0].error); XCTAssertEqual(rows[1].error, "Repeated row in file"); XCTAssertTrue(rows[2].isRefund); XCTAssertEqual(rows[3].error, "Unreadable date")
        XCTAssertTrue(fx.s.expenses.isEmpty, "preview writes nothing")
        let created = fx.s.importCSV(rows, selected: [2, 3, 4, 5], env: fx.env)
        XCTAssertEqual(created.count, 2)
        XCTAssertTrue(fx.s.importCSV(rows, selected: [2], env: fx.env).isEmpty, "re-import skipped")
        fx.s.budgets.append(Budget(id: fx.ids.next(), category: "Food", limit: Money(major: 100), alertThresholdPercent: 80))
        _ = fx.s.postExpense(amount: Money(major: 90), category: "Food", merchant: "Dinner", at: fx.now, env: fx.env)
        XCTAssertTrue(fx.run("A26", occurrence: "b1").isOffered)
        XCTAssertFalse(fx.run("A26", occurrence: "b2").isOffered, "one alert per budget period")
        let e = fx.s.expenses.last!
        _ = fx.s.refundExpense(e.id, env: fx.env)
        XCTAssertEqual(Ledger.totals(fx.s, in: fx.ctx.dayInterval(fx.today), category: "Food")["AED"], Money(major: 0))
    }

    func testA27A28SignalsGatedByOS() {
        let fx = Fx(12, 0); fx.enable("A27", "A28")
        XCTAssertEqual(fx.run("A27", origin: .shortcut, occurrence: "s1", inputs: AutomationInputs(osMajorVersion: 26)).suppressionReason, "Unavailable on this iOS version")
        guard case .offered(.signal(.askForContent), _) = fx.run("A27", origin: .shortcut, occurrence: "s2", inputs: AutomationInputs(osMajorVersion: 27)) else { return XCTFail() }
        let filter = SignalFilter(allowedApps: ["ClassPass"], keywords: ["booked"])
        XCTAssertEqual(fx.run("A28", origin: .shortcut, occurrence: "n1", fields: ["app": "Bank", "body": "OTP 1234 code"], inputs: AutomationInputs(osMajorVersion: 27, signalFilter: filter)).suppressionReason, "Sensitive content is excluded")
        XCTAssertEqual(fx.run("A28", origin: .shortcut, occurrence: "n2", fields: ["app": "Other", "body": "hello"], inputs: AutomationInputs(osMajorVersion: 27, signalFilter: filter)).suppressionReason, "App not selected")
    }

    func testA29RefreshPartialSuccess() {
        let fx = Fx(9, 0); fx.enable("A29")
        fx.s.enableSource(.calendar, status: .connected); fx.s.enableSource(.reminders, status: .connected)
        let batch = ProviderBatch(kind: .calendar, events: [ExternalEvent(externalID: "1", title: "Review", start: fx.at(11), end: fx.at(12))])
        guard case .offered(.sync(let r), _) = fx.run("A29", origin: .system, occurrence: "r1", inputs: AutomationInputs(providerBatches: [batch], providerFailures: [.reminders: .network("offline")])) else { return XCTFail() }
        XCTAssertTrue(r.partial)
        XCTAssertNotNil(fx.s.connection(.calendar).lastSuccessfulRefresh)
        XCTAssertEqual(fx.s.connection(.reminders).status, .error)
        fx.s.disconnectSource(.calendar, removeImported: false, env: fx.env)
        let r2 = RefreshAll.apply([(.calendar, .success(batch))], to: &fx.s, env: fx.env)
        XCTAssertTrue(r2.reports.isEmpty, "disconnected source processing cancelled")
    }

    func testA30EmailFollowUpProposalAndRestricted() {
        let fx = Fx(9, 0); fx.enable("A30")
        guard case .offered(.signal(.propose(let p)), _) = fx.run("A30", origin: .system, occurrence: "m1", fields: ["subject": "Approval needed", "link": "message://1"]) else { return XCTFail() }
        XCTAssertEqual(p.action, .followUpTask)
        XCTAssertTrue(fx.s.tasks.isEmpty, "proposal only")
        XCTAssertNotNil(fx.s.applySignal(p, signalKey: "m1", env: fx.env))
        XCTAssertEqual(fx.s.tasks.first?.sourceLink, "message://1")
        XCTAssertTrue(fx.run("A30", origin: .system, occurrence: "m2", fields: ["restricted": "1"]).suppressionReason!.contains("share"))
    }

    func testA31TimeZoneChange() {
        let fx = Fx(9, 0); fx.enable("A31")
        fx.block("Call", fx.at(15), fx.at(16))
        guard case .offered(.timeZone(let c), _) = fx.run("A31", origin: .system, occurrence: "tz1", fields: ["from": "Asia/Dubai", "to": "Europe/Berlin"]) else { return XCTFail() }
        XCTAssertEqual(c.to, "Europe/Berlin")
        XCTAssertFalse(fx.run("A31", origin: .system, occurrence: "tz2", fields: ["from": "Asia/Dubai", "to": "Asia/Dubai"]).isOffered)
    }

    func testA32CareerNoInventedValue() {
        let fx = Fx(18, 0); fx.enable("A32")
        fx.s.opportunities.append(Opportunity(id: fx.ids.next(), title: "Pilot", createdAt: fx.now, stage: .request))
        guard case .offered(.career(let c), _) = fx.run("A32") else { return XCTFail() }
        XCTAssertEqual(c.missingNextAction.count, 1)
        XCTAssertTrue(c.confirmedWins.isEmpty)
        fx.s.updateRule("A32") { $0.paused = true }
        XCTAssertEqual(fx.run("A32", occurrence: "again").suppressionReason, "Paused")
    }

    func testNotificationPlanCollapseDeadlineAndPrivacy() {
        let fx = Fx(9, 0, kind: .real)
        fx.set(9, 0, day: 1) // Thursday
        fx.enable("A04", "A22")
        fx.session("Gym", fx.at(19, 55, day: 1), buffers: BufferSpec(travelBefore: 25, change: 10)) // heads-up 18:50
        fx.s.preferences.reportTime = LocalTime(hour: 18, minute: 55)
        var t = fx.task("Bid deadline"); t.hardDeadline = fx.at(19, 55, day: 1); fx.s.upsert(\.tasks, t)
        let plan = NotificationPlanner.plan(fx.s, ctx: fx.ctx, now: fx.now, horizonDays: 0)
        XCTAssertTrue(plan.contains { $0.thread == "combined" }, "training and Thursday review collapse")
        XCTAssertTrue(plan.contains { $0.isHardDeadline && $0.ruleID == "deadline" }, "hard deadline never merged away")
        XCTAssertFalse(plan.contains { $0.title.contains("Bid") }, "private display uses generic text")
    }

    func testIntakeReplayProtection() {
        let fx = Fx(9, 0)
        let item = IntakeItem(id: fx.ids.next(), createdAt: fx.now, origin: "share", payload: .capture(text: "Shared link", source: .share, attachments: [], projectHint: nil))
        guard case .captured = fx.s.processIntake(item, env: fx.env) else { return XCTFail() }
        guard case .duplicate = fx.s.processIntake(item, env: fx.env) else { return XCTFail() }
        XCTAssertEqual(fx.s.captures.count, 1)
        let stale = IntakeItem(id: fx.ids.next(), createdAt: fx.now, origin: "widget", payload: .action(.pauseTimer(timerID: UUID())))
        guard case .ignored = fx.s.processIntake(stale, env: fx.env) else { return XCTFail() }
    }
}
