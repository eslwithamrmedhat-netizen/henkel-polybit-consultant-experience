import XCTest
@testable import AmrDailyCore

/// Section 8 acceptance tests 1–8 with the frozen clock.
final class AcceptanceTests: XCTestCase {

    // 1. 09:10 · 25 usable minutes, Start 5 min persists, checkpoint at 09:15, no auto completion.
    func testAcceptance1UsableTimeAndFiveMinuteStart() throws {
        let fx = Fx(9, 10)
        fx.block("Consultant call", fx.at(9, 45), fx.at(10, 15), category: .call, buffers: BufferSpec(prep: 10))
        let draft = fx.task("Open the Ceresit draft and write the decision needed", estimate: 15)
        let big = fx.task("Write the full method statement", estimate: 45)

        let usable = fx.planner.usableTime()
        XCTAssertEqual(usable.minutes, 25)
        XCTAssertEqual(usable.explanation, "Prep at 09:35")
        let fit = fx.planner.whatFitsNow()
        XCTAssertTrue(fit.fits.contains { $0.task.id == draft.id })
        XCTAssertTrue(fit.doesNotFit.contains { $0.task.id == big.id })

        // Persisted through the real store and reopened.
        let dir = fx.tempDir()
        let store = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        store.replace(with: fx.s)
        let (timer, _) = store.transaction("Start 5 min") { $0.startFocus(taskID: draft.id, minutes: 5, env: fx.env) }
        let reopened = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        XCTAssertEqual(reopened.snapshot.timer(timer.id)?.state, .running)
        XCTAssertEqual(reopened.snapshot.timer(timer.id)?.targetSeconds, 300)

        fx.s = reopened.snapshot
        fx.set(9, 15)
        let options = fx.s.checkpoint(timer.id, env: fx.env)
        XCTAssertEqual(options, [.continueSession, .finishStep, .park])
        XCTAssertTrue(fx.s.checkpoint(timer.id, env: fx.env).isEmpty, "offered once")
        fx.s.finishTimer(timer.id, stepDone: true, nextStep: "Send to manager", env: fx.env)
        XCTAssertNotEqual(fx.s.task(draft.id)?.status, .done, "no automatic completion")
    }

    // 2. Mixed dictation during a session: one capture, idea + one reminder Thu 17 Dec 15:00, session keeps running.
    func testAcceptance2DictationDuringSession() throws {
        let fx = Fx(9, 12)
        let t = fx.task("Ceresit draft", estimate: 25)
        let timer = fx.s.startFocus(taskID: t.id, minutes: 25, env: fx.env)
        let text = "فكرة لسيريسيت نعمل QR يفتح الحاسبة على طول. وفكرني بكرة الساعة ٣ العصر أكلم الاستشاري"
        guard case .saved(let capture) = fx.s.commitCapture(text: text, source: .dictation, env: fx.env) else { return XCTFail() }
        XCTAssertEqual(capture.rawText, text, "original kept")
        XCTAssertEqual(capture.context.timerID, timer.id)
        let preview = try XCTUnwrap(BrainDumpPlanner(snapshot: fx.s, env: fx.env).preview(captureID: capture.id))
        XCTAssertEqual(preview.proposals.map(\.kind), [.idea, .reminder])
        let reminder = preview.proposals[1]
        XCTAssertEqual(reminder.date, LocalDate(year: 2026, month: 12, day: 17))
        XCTAssertEqual(reminder.time, LocalTime(hour: 15))
        XCTAssertEqual(reminder.title, "Call the consultant")
        fx.s.applyProposals(preview.proposals, captureID: capture.id, env: fx.env)
        fx.s.applyProposals(preview.proposals, captureID: capture.id, env: fx.env)
        XCTAssertEqual(fx.s.reminders.count, 1)
        XCTAssertEqual(fx.s.reminders[0].fireAt, fx.ctx.date(2026, 12, 17, 15, 0))
        XCTAssertEqual(fx.s.ideas.count, 1)
        XCTAssertEqual(fx.s.timer(timer.id)?.state, .running)
    }

    func testAcceptance2UncertainRecognitionStaysEditable() throws {
        let fx = Fx(9, 12)
        guard case .saved(let c) = fx.s.commitCapture(text: "فكرني بكرة الساعة تمانية أكلم الاستشاري", source: .dictation, env: fx.env) else { return XCTFail() }
        let p = try XCTUnwrap(BrainDumpPlanner(snapshot: fx.s, env: fx.env).preview(captureID: c.id)).proposals[0]
        XCTAssertEqual(p.section, .needsClarification)
        XCTAssertFalse(p.isApplicable)
        let resolved = Snapshot.resolve(p, with: p.clarification!.options[1], ctx: fx.ctx, today: fx.today)
        XCTAssertEqual(resolved.time, LocalTime(hour: 20))
        XCTAssertTrue(resolved.isApplicable)
    }

    // 3. Rapid ideas survive relaunch, distinct IDs and timestamps, searchable, no deadlines; linked idea on next meeting.
    func testAcceptance3RapidIdeasSurviveRelaunch() throws {
        let fx = Fx(10, 0)
        let dir = fx.tempDir()
        let store = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        let texts = ["Pitch concept: calculator in every sample box", "Gym note: left shoulder warm-up longer",
                     "https://example.com/travel-guide", "Content idea: 30s calculator reel", "Technical question: primer on gypsum?"]
        for t in texts {
            fx.clock.advance(seconds: 1)
            store.transaction("Capture") { _ = $0.commitCapture(text: t, source: .typed, env: fx.env) }
        }
        let reopened = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids).snapshot
        XCTAssertEqual(reopened.captures.count, 5)
        XCTAssertEqual(Set(reopened.captures.map(\.id)).count, 5)
        XCTAssertEqual(Set(reopened.captures.map(\.createdAt)).count, 5)
        XCTAssertTrue(reopened.tasks.isEmpty && reopened.reminders.isEmpty, "no automatic deadlines")
        XCTAssertEqual(SearchIndex.search("primer", in: reopened).first?.ref.kind, .capture)

        var s = reopened
        let project = Project(id: fx.ids.next(), name: "Ceresit")
        s.projects.append(project)
        var idea = Idea(id: fx.ids.next(), title: "QR on samples", createdAt: fx.now, projectID: project.id, area: .work)
        idea.tags = ["Ceresit"]
        s.ideas.append(idea)
        s.meetings.append(Meeting(id: fx.ids.next(), title: "Ceresit review", start: fx.at(16), end: fx.at(17), projectID: project.id))
        let next = try XCTUnwrap(RelatedIdeas.nextMeeting(for: project.id, in: s, after: fx.now))
        XCTAssertEqual(RelatedIdeas.forMeeting(next, in: s).map(\.id), [idea.id])
    }

    // 4. Two deliberate deferrals → smaller step + next gap; Waiting removes from ready.
    func testAcceptance4DeferralAndWaiting() {
        let fx = Fx(9, 10)
        let t = fx.task("Prepare technical submission", estimate: 45, activity: .technicalSubmission)
        XCTAssertTrue(fx.s.deferTask(t.id, to: fx.at(15), reason: .deliberate, env: fx.env).isEmpty)
        XCTAssertTrue(fx.s.deferTask(t.id, to: fx.at(16), reason: .calendarConflict, env: fx.env).isEmpty, "schedule changes ignored")
        let offers = fx.s.deferTask(t.id, to: fx.at(17), reason: .deliberate, env: fx.env)
        XCTAssertEqual(offers, DeferralOffer.allCases)
        XCTAssertEqual(FirstStepTemplates.suggestion(for: fx.s.task(t.id)!), "List the missing test reports")
        fx.enable("A11")
        guard case .offered(.deferral(_, let step, let gap), _) = fx.run("A11", fields: ["taskID": t.id.uuidString]) else { return XCTFail() }
        XCTAssertEqual(step, "List the missing test reports")
        XCTAssertNotNil(gap)
        fx.s.moveToWaiting(t.id, on: "Test report from lab", review: LocalDate(year: 2026, month: 12, day: 18), env: fx.env)
        XCTAssertEqual(fx.s.task(t.id)?.waitingReviewDate, LocalDate(year: 2026, month: 12, day: 18))
        let fit = fx.planner.whatFitsNow()
        XCTAssertFalse((fit.fits + fit.doesNotFit).contains { $0.task.id == t.id })
    }

    // 5. Leave by 18:25; an 18:30 work block conflicts; training preserved until I choose.
    func testAcceptance5ScheduleChange() {
        let fx = Fx(17, 0)
        fx.block("Site visit", fx.at(14), fx.at(18, 10), category: .siteVisit)
        let training = fx.session("Gym", fx.at(19), buffers: BufferSpec(travelBefore: 25, change: 10))
        XCTAssertEqual(fx.ctx.hhmm(training.leaveAt!), "18:25")
        let before = fx.s
        let preview = SchedulePreviewer(planner: fx.planner).preview(ProposedCommitment(title: "Work block", start: fx.at(18, 30), end: fx.at(19)))
        XCTAssertFalse(preview.isClear)
        XCTAssertEqual(preview.headline, "You need to leave at 18:25")
        XCTAssertTrue(preview.impacts.contains { $0.ref == RecordRef(.plannedSession, training.id) })
        XCTAssertEqual(fx.s, before, "preview never changes the plan")
    }

    // 6. Capture during rest timer keeps the set; HealthKit duplicate links once; uncertain match reviewable; Muay Thai uses rounds.
    func testAcceptance6Training() {
        let fx = Fx(19, 0)
        let tmpl = fx.gymTemplate()
        let session = fx.session("Strength A", fx.at(19), templateID: tmpl.id)
        let log = fx.s.startWorkout(sessionID: session.id, env: fx.env)
        let firstWorking = log.sets.first { !$0.isWarmup }!
        fx.s.completeSet(logID: log.id, setID: firstWorking.id, kg: 80, reps: 5, env: fx.env)
        let nextSet = fx.s.log(log.id)!.sets.first { !$0.done && !$0.isWarmup }!
        guard case .saved(let c) = fx.s.commitCapture(text: "Try paused squats next week", source: .typed, env: fx.env,
                                                     context: CaptureContext(workoutLogID: log.id, setIndex: nextSet.index)) else { return XCTFail() }
        XCTAssertEqual(c.context.workoutLogID, log.id)
        XCTAssertEqual(fx.s.log(log.id)!.sets.first { !$0.done && !$0.isWarmup }!.id, nextSet.id, "returns to the correct set")
        fx.set(20, 0)
        fx.s.finishWorkout(logID: log.id, effort: 7, env: fx.env)

        var hk = WorkoutLog(id: fx.ids.next(), type: .gym, title: "Traditional Strength Training", startedAt: fx.at(19, 2), source: .healthKit)
        hk.endedAt = fx.at(19, 58)
        hk.external = ExternalSource(provider: .healthKit, externalID: "hk-1")
        let outcome = fx.s.importWorkouts([hk], env: fx.env)
        XCTAssertEqual(outcome.linked, 1)
        XCTAssertEqual(fx.s.displayedWorkouts.count, 1)
        XCTAssertEqual(fx.s.displayedWorkouts[0].sets.filter(\.done).count, 1, "manual sets intact")
        XCTAssertEqual(fx.s.importWorkouts([hk], env: fx.env).skippedDuplicates, 1)

        var other = WorkoutLog(id: fx.ids.next(), type: .cardio, title: "Walk", startedAt: fx.at(19, 30), source: .healthKit)
        other.endedAt = fx.at(20, 10)
        other.external = ExternalSource(provider: .healthKit, externalID: "hk-2")
        XCTAssertEqual(fx.s.importWorkouts([other], env: fx.env).needsReview, 1)
        XCTAssertEqual(fx.s.workoutLogs.first { $0.id == other.id }?.matchState, .needsReview)

        let muay = WorkoutTemplate(id: fx.ids.next(), name: "Muay Thai", type: .muayThai,
                                   rounds: [RoundTemplate(id: fx.ids.next(), kind: .pads, rounds: 3, roundSeconds: 180, restSeconds: 60)])
        fx.s.templates.append(muay)
        let mlog = fx.s.startWorkout(sessionID: nil, templateID: muay.id, env: fx.env)
        XCTAssertEqual(mlog.rounds.count, 3)
        XCTAssertTrue(mlog.sets.isEmpty)
    }

    // 7. Two expenses totalling AED 50, counted once; last week's visit never enters this week's report.
    func testAcceptance7DailyAccounting() throws {
        let fx = Fx(13, 0)
        guard case .saved(let c) = fx.s.commitCapture(text: "Lunch 38 AED and parking 12 AED", source: .typed, env: fx.env) else { return XCTFail() }
        let preview = try XCTUnwrap(BrainDumpPlanner(snapshot: fx.s, env: fx.env).preview(captureID: c.id))
        let expenses = preview.proposals.filter { $0.kind == .expense }
        XCTAssertEqual(expenses.count, 2)
        XCTAssertEqual(expenses.compactMap(\.amount).reduce(Money.zero(), +), Money(major: 50))
        fx.s.applyProposals(preview.proposals, captureID: c.id, env: fx.env)
        fx.s.applyProposals(preview.proposals, captureID: c.id, env: fx.env)
        XCTAssertEqual(Ledger.totals(fx.s, in: fx.ctx.dayInterval(fx.today))["AED"], Money(major: 50))
        XCTAssertEqual(Ledger.totals(fx.s, in: fx.ctx.monthInterval(containing: fx.now))["AED"], Money(major: 50))

        let account = Account(id: fx.ids.next(), name: "Atlas Consultants", classification: "Strategic")
        fx.s.accounts.append(account)
        let old = fx.s.logWorkEvent(kind: .siteVisit, summary: "Consultant visit", at: fx.at(10, day: -7), accountID: account.id, projectID: nil, env: fx.env)
        fx.set(18, 0, day: 1)
        fx.s.retagWorkEvent(old.id, projectID: nil, accountID: account.id)
        let report = WeeklyReportGenerator.generate(fx.s, now: fx.now)
        XCTAssertTrue(report.tables.flatMap(\.rows).isEmpty)
    }

    // 8. Reliability bundle.
    func testAcceptance8DeclinedPermissionsStillUseful() {
        let fx = Fx(9, 10)
        fx.enable("A01")
        let r = fx.run("A01", inputs: AutomationInputs(unavailable: [.notifications, .calendar, .health]))
        XCTAssertTrue(r.isOffered)
        XCTAssertFalse(r.alerts, "notification denial never blocks the in-app brief")
        guard case .saved = fx.s.commitCapture(text: "Works offline", source: .typed, env: fx.env) else { return XCTFail() }
    }

    func testAcceptance8RevokedCalendarKeepsLocalData() {
        let fx = Fx(9, 0)
        fx.s.enableSource(.calendar, status: .connected)
        let window = fx.ctx.dayInterval(fx.today)
        fx.s.applyProviderBatch(ProviderBatch(kind: .calendar, events: [ExternalEvent(externalID: "e1", title: "Review", start: fx.at(11), end: fx.at(12))], complete: true, window: window), env: fx.env)
        _ = fx.task("Local task")
        let report = fx.s.recordProviderFailure(.calendar, .revoked, env: fx.env)
        XCTAssertEqual(fx.s.connection(.calendar).status, .denied)
        XCTAssertEqual(fx.s.blocks.count, 1)
        XCTAssertEqual(fx.s.tasks.count, 1)
        XCTAssertNotNil(report.localOnlyNote)
    }

    func testAcceptance8IdenticalRecurringEventsStayDistinct() {
        let fx = Fx(9, 0)
        fx.s.enableSource(.calendar, status: .connected)
        let events = [ExternalEvent(externalID: "standup", title: "Stand-up", start: fx.at(9, 30), end: fx.at(9, 45), occurrenceStart: fx.at(9, 30)),
                      ExternalEvent(externalID: "standup", title: "Stand-up", start: fx.at(9, 30, day: 1), end: fx.at(9, 45, day: 1), occurrenceStart: fx.at(9, 30, day: 1))]
        fx.s.applyProviderBatch(ProviderBatch(kind: .calendar, events: events), env: fx.env)
        fx.s.applyProviderBatch(ProviderBatch(kind: .calendar, events: events), env: fx.env)
        XCTAssertEqual(fx.s.blocks.count, 2)
    }

    func testAcceptance8NewTimeZoneKeepsInstants() {
        let fx = Fx(9, 0)
        let call = fx.block("Call", fx.at(15), fx.at(16))
        let london = TimeContext(timeZoneID: "Europe/London")
        XCTAssertEqual(london.hhmm(call.start), "11:00")
        XCTAssertEqual(fx.s.block(call.id)?.start, fx.at(15), "fixed instant unchanged")
        let change = Rhythm.timeZoneChanged(fx.s, from: TimeContext.dubaiID, to: "Europe/London", now: fx.now)
        XCTAssertTrue(change.note.contains("Asia/Dubai"), "work report stays in home time")
    }

    func testAcceptance8StaleWidgetActionAndDoubleDone() {
        let fx = Fx(9, 0)
        var t = fx.task("Weekly bill check")
        t.recurrence = Recurrence(frequency: .weekly); t.dueDate = fx.today
        fx.s.upsert(\.tasks, t)
        fx.s.completeTask(t.id, env: fx.env)
        fx.s.completeTask(t.id, env: fx.env)
        XCTAssertEqual(fx.s.tasks.filter { $0.status == .done }.count, 1)
        XCTAssertEqual(fx.s.tasks.count, 2, "one next occurrence only")
        // Stale widget intake replayed: the idempotency key blocks the second application.
        let item = IntakeItem(id: fx.ids.next(), createdAt: fx.now, origin: "widget", payload: .action(.markTaskDone(taskID: t.id)))
        XCTAssertTrue(fx.s.claim(item.idempotencyKey, at: fx.now))
        XCTAssertFalse(fx.s.claim(item.idempotencyKey, at: fx.now))
    }

    func testAcceptance8MissedTimerAndMidnight() {
        let fx = Fx(23, 40)
        let timer = fx.s.startFocus(taskID: nil, minutes: 25, env: fx.env)
        fx.set(1, 30, day: 1)
        XCTAssertEqual(Int(fx.s.timer(timer.id)!.elapsedSeconds(at: fx.now)), 110 * 60, "elapsed spans midnight from timestamps")
        fx.s.markUnattendedTimers(env: fx.env)
        XCTAssertTrue(fx.s.timer(timer.id)!.unattended)
        XCTAssertEqual(fx.planner.today, LocalDate(year: 2026, month: 12, day: 17))
    }

    func testAcceptance8PrivateDisplayAndExportRestore() throws {
        let fx = Fx(9, 0)
        let t = fx.task("Client Alpha pricing")
        fx.s.pinTask(t.id, finishCriteria: nil, env: fx.env)
        XCTAssertTrue(fx.s.preferences.privateDisplay)
        let w = WidgetSnapshot.build(fx.s, ctx: fx.ctx, now: fx.now)
        XCTAssertEqual(w.nowTitle, "Pinned task")
        XCTAssertFalse(try String(decoding: JSONEncoder().encode(w), as: UTF8.self).contains("Alpha"))

        let data = try Backup.export(fx.s, options: ExportOptions(includeWork: true))
        let dir = fx.tempDir()
        let store = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        let preview = Backup.preview(data, into: store.snapshot)
        XCTAssertTrue(preview.allowed)
        _ = try Backup.restore(data, into: store)
        XCTAssertEqual(store.snapshot.tasks.map(\.id), [t.id])

        let demo = try SnapshotCodec.encode(DemoFixtures.make())
        XCTAssertFalse(Backup.preview(demo, into: store.snapshot).allowed)
        XCTAssertThrowsError(try Backup.restore(demo, into: store))
        XCTAssertEqual(store.snapshot.tasks.map(\.id), [t.id], "demo never merges into real")
    }
}
