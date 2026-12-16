import Foundation

/// Synthetic, invented sample data for the isolated Demo profile, previews, UI tests and screenshots.
/// It contains no real people, companies, records or health history and never ships into a real profile.
public enum DemoFixtures {
    /// Frozen acceptance clock: Wednesday 16 December 2026, Asia/Dubai.
    public static let ctx = TimeContext.dubai
    public static var referenceNow: Date { ctx.date(2026, 12, 16, 9, 10) }

    public static func make(now: Date = referenceNow, ctx: TimeContext = DemoFixtures.ctx, ids: IDGenerator = SequentialIDGenerator(start: 0xD000)) -> Snapshot {
        var s = Snapshot(profileID: ids.next(), kind: .demo, createdAt: now)
        let env = ActionEnv(now: now, ctx: ctx, ids: ids)
        let today = ctx.localDate(of: now)
        func at(_ h: Int, _ m: Int = 0, day: Int = 0) -> Date { ctx.instant(on: ctx.adding(days: day, to: today), at: LocalTime(hour: h, minute: m)) }

        // Accounts and projects (invented).
        let names = ["Atlas Consultants", "Brightline Engineering", "Cedar Design Group", "Delta Partners", "Eastgate Studio"]
        let accounts = names.enumerated().map { i, n in
            var a = Account(id: ids.next(), name: n, classification: i == 3 ? nil : (i % 2 == 0 ? "Strategic" : "Developing"))
            a.isDemo = true
            return a
        }
        s.accounts = accounts
        var ceresit = Project(id: ids.next(), name: "Ceresit", area: .work, accountID: accounts[0].id, tags: ["tiles"], aliases: ["سيريسيت"])
        ceresit.milestone = "Calculator pilot"; ceresit.isDemo = true
        var thermo = Project(id: ids.next(), name: "Thermo facade", area: .work, accountID: accounts[1].id)
        thermo.isDemo = true
        var cpmai = Project(id: ids.next(), name: "CPMAI certification", area: .personal, tags: ["study"])
        cpmai.isDemo = true
        s.projects = [ceresit, thermo, cpmai]

        // Today's fixed commitments.
        var call = TimeBlock(id: ids.next(), title: "Consultant call", kind: .fixed, category: .call, start: at(9, 45), end: at(10, 15),
                             timeZoneID: ctx.timeZoneID, buffers: BufferSpec(prep: 10), area: .work)
        var meeting = Meeting(id: ids.next(), title: "Consultant call", start: call.start, end: call.end, blockID: call.id,
                              accountID: accounts[0].id, projectID: ceresit.id)
        meeting.agenda = ["Calculator access from samples", "Test report status"]
        meeting.promisedDocuments = ["Updated test reports"]
        meeting.isDemo = true
        call.meetingID = meeting.id; call.isDemo = true
        var visit = TimeBlock(id: ids.next(), title: "Site visit", kind: .fixed, category: .siteVisit, start: at(14), end: at(17, 30),
                              timeZoneID: ctx.timeZoneID, buffers: BufferSpec(travelBefore: 20, travelAfter: 20), area: .work)
        visit.location = "Project site"; visit.isDemo = true
        s.blocks = [call, visit]
        s.meetings = [meeting]

        // Training templates with full, short and minimum versions.
        let ex = [ExerciseTemplate(id: ids.next(), name: "Squat", warmupSets: 1, workingSets: 3, targetReps: 5, targetKg: 80, restSeconds: 150),
                  ExerciseTemplate(id: ids.next(), name: "Bench press", warmupSets: 1, workingSets: 3, targetReps: 6, targetKg: 60, restSeconds: 120),
                  ExerciseTemplate(id: ids.next(), name: "Row", warmupSets: 0, workingSets: 3, targetReps: 8, targetKg: 50, restSeconds: 90),
                  ExerciseTemplate(id: ids.next(), name: "Plank", warmupSets: 0, workingSets: 2, targetReps: 1, restSeconds: 60)]
        var gym = WorkoutTemplate(id: ids.next(), name: "Strength A", type: .gym, exercises: ex,
                                  versions: [RoutineVersion(id: ids.next(), label: "Full", durationMinutes: 60, exerciseIDs: ex.map(\.id)),
                                             RoutineVersion(id: ids.next(), label: "Short", durationMinutes: 45, exerciseIDs: ex.prefix(3).map(\.id)),
                                             RoutineVersion(id: ids.next(), label: "Minimum", durationMinutes: 30, exerciseIDs: ex.prefix(2).map(\.id))])
        gym.isDemo = true
        let rounds = [RoundTemplate(id: ids.next(), kind: .warmup, rounds: 1, roundSeconds: 300, restSeconds: 60),
                      RoundTemplate(id: ids.next(), kind: .footwork, rounds: 2, roundSeconds: 180, restSeconds: 60),
                      RoundTemplate(id: ids.next(), kind: .pads, rounds: 3, roundSeconds: 180, restSeconds: 60),
                      RoundTemplate(id: ids.next(), kind: .bag, rounds: 3, roundSeconds: 180, restSeconds: 60)]
        var muay = WorkoutTemplate(id: ids.next(), name: "Muay Thai class", type: .muayThai, rounds: rounds,
                                   versions: [RoutineVersion(id: ids.next(), label: "Class", durationMinutes: 60, roundIDs: rounds.map(\.id))])
        muay.isDemo = true
        s.templates = [gym, muay]
        let trainingBuffers = BufferSpec(travelBefore: 25, change: 10, shower: 15)
        s.weeklyPlan = [
            WeeklyPlanEntry(id: ids.next(), weekday: 4, type: .gym, title: "Strength A", templateID: gym.id, time: LocalTime(hour: 19), durationMinutes: 60, location: "Gym", buffers: trainingBuffers),
            WeeklyPlanEntry(id: ids.next(), weekday: 5, type: .muayThai, title: "Muay Thai", templateID: muay.id, time: LocalTime(hour: 19, minute: 30), durationMinutes: 60, location: "Club", buffers: trainingBuffers, isFixedClass: true),
            WeeklyPlanEntry(id: ids.next(), weekday: 7, type: .football, title: "Football", time: LocalTime(hour: 18), durationMinutes: 90, location: "Pitch", buffers: BufferSpec(travelBefore: 20, change: 10))
        ]
        s.materializeWeeklyPlan(from: today, days: 7, env: env)

        // Tasks.
        var draft = s.addTask("Open the Ceresit draft and write the decision needed", env: env, area: .work, activity: .technicalSubmission, estimate: 15)
        draft.projectID = ceresit.id; draft.pinned = true; draft.finishCriteria = "Decision written in the draft"; draft.priority = 1
        s.upsert(\.tasks, draft)
        var submission = s.addTask("Prepare technical submission", env: env, area: .work, activity: .technicalSubmission, estimate: 45)
        submission.projectID = thermo.id; submission.priority = 2
        s.upsert(\.tasks, submission)
        var reports = s.addTask("Send test reports", env: env, area: .work, activity: .admin, estimate: 10)
        reports.commitment = .iOwe; reports.accountID = accounts[0].id; reports.dueDate = ctx.adding(days: 1, to: today)
        s.upsert(\.tasks, reports)
        var waiting = s.addTask("Approval letter from consultant", env: env, area: .work, activity: .businessDevelopment)
        waiting.status = .waiting; waiting.commitment = .waitingFor; waiting.person = "Consultant"; waiting.waitingReviewDate = ctx.adding(days: 2, to: today)
        s.upsert(\.tasks, waiting)
        var study = s.addTask("CPMAI module 3", env: env, area: .personal, activity: .study, estimate: 30)
        study.projectID = cpmai.id
        s.upsert(\.tasks, study)

        // Ideas.
        let ideaTexts: [(String, String, UUID?, [String])] = [
            ("QR label on the sample", "A QR on each sample opens the right calculator", ceresit.id, ["calculator"]),
            ("Tile calculator", "Calculator suggests adhesive quantity per tile size", ceresit.id, ["calculator"]),
            ("Consultant demo", "Show consultants the calculator during the visit", ceresit.id, ["calculator", "consultant"]),
            ("Short video for the calculator", "30 second walkthrough", nil, ["content"])
        ]
        for (title, body, project, tags) in ideaTexts {
            var i = Idea(id: ids.next(), title: title, body: body, createdAt: now.addingTimeInterval(-86400 * 3), tags: tags, projectID: project, area: project == nil ? .personal : .work)
            s.ideas.append(i)
        }
        s.ideas[1].starred = true

        // Work history: this week and last week (the earlier visit must not appear in this week's report).
        s.logWorkEvent(kind: .submission, summary: "Submitted adhesive data sheet", at: at(11, day: -2), accountID: accounts[0].id, projectID: ceresit.id,
                       nextAction: "Confirm approval", evidence: [EvidenceRef(label: "Transmittal 014")], env: env)
        s.logWorkEvent(kind: .meetingHeld, summary: "Facade detail review", at: at(15, day: -1), accountID: accounts[1].id, projectID: thermo.id, env: env)
        s.logWorkEvent(kind: .siteVisit, summary: "Site visit", at: at(10, day: -8), accountID: accounts[2].id, projectID: nil, nextAction: "Send photos", env: env)
        var opp = Opportunity(id: ids.next(), title: "Calculator pilot rollout", createdAt: now, accountID: accounts[0].id, projectID: ceresit.id, stage: .submission)
        opp.isDemo = true
        s.opportunities = [opp]

        // Money.
        _ = s.postExpense(amount: Money(major: 38), category: "Food", merchant: "Lunch", at: at(13, day: -1), env: env)
        _ = s.postExpense(amount: Money(major: 12), category: "Transport", merchant: "Parking", at: at(8, 40), env: env)
        var food = Budget(id: ids.next(), category: "Food", limit: Money(major: 1200))
        food.isDemo = true
        s.budgets = [food]
        var bill = Bill(id: ids.next(), name: "Phone plan", kind: .subscription, amount: Money(major: 150), nextDue: ctx.adding(days: 2, to: today), recurrence: Recurrence(frequency: .monthly))
        bill.isDemo = true
        s.bills = [bill]

        // Life.
        var water = LifeItem(id: ids.next(), kind: .counter, title: "Water", unit: "glasses")
        water.targetValue = 8; water.isDemo = true
        water.entries = [LifeEntry(id: ids.next(), at: at(8), value: 2)]
        var course = LifeItem(id: ids.next(), kind: .course, title: "CPMAI certification", unit: "%")
        course.entries = [LifeEntry(id: ids.next(), at: at(8, day: -3), value: 40)]
        course.isDemo = true
        s.lifeItems = [water, course]

        // Demo previews: every rule enabled so the Automation Center can be explored safely.
        for def in AutomationCatalog.rules { s.updateRule(def.id) { $0.enabled = true } }
        return s
    }
}
