import XCTest
@testable import AmrDailyCore

final class StoreTests: XCTestCase {

    func testMigrationFromV1KeepsBlocks() throws {
        let fx = Fx()
        fx.block("Call", fx.at(10), fx.at(11))
        var object = try JSONSerialization.jsonObject(with: SnapshotCodec.encode(fx.s)) as! [String: Any]
        object["timeBlocks"] = object.removeValue(forKey: "blocks")
        object.removeValue(forKey: "dayCloses")
        object["schemaVersion"] = 1
        let (s, migratedFrom) = try SnapshotCodec.decode(JSONSerialization.data(withJSONObject: object))
        XCTAssertEqual(migratedFrom, 1)
        XCTAssertEqual(s.blocks.count, 1)
        XCTAssertEqual(s.schemaVersion, Snapshot.currentSchemaVersion)
    }

    func testNewerSchemaRefusedNotReset() throws {
        let fx = Fx()
        var object = try JSONSerialization.jsonObject(with: SnapshotCodec.encode(fx.s)) as! [String: Any]
        object["schemaVersion"] = 99
        XCTAssertThrowsError(try SnapshotCodec.decode(JSONSerialization.data(withJSONObject: object)))
    }

    func testInterruptedWriteRecoversPreviousGenerationAndQuarantines() throws {
        let fx = Fx()
        let dir = fx.tempDir()
        let store = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        store.transaction("one") { _ = $0.addTask("First", env: fx.env) }
        store.transaction("two") { _ = $0.addTask("Second", env: fx.env) }
        try Data("{ truncated".utf8).write(to: dir.appendingPathComponent("store.json"))
        let reopened = try DataStore.open(directory: dir, clock: fx.clock, ids: fx.ids)
        XCTAssertEqual(reopened.loadReport.origin, .previousGeneration)
        XCTAssertNotNil(reopened.loadReport.quarantinedFile)
        XCTAssertEqual(reopened.snapshot.tasks.map(\.title), ["First"])
        XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent(reopened.loadReport.quarantinedFile!).path), "never deleted")
    }

    func testUndoConflictLeavesLaterEdits() throws {
        let fx = Fx()
        let store = DataStore(snapshot: fx.s, clock: fx.clock, ids: fx.ids)
        let (task, batch) = store.transaction("Add") { $0.addTask("Draft", env: fx.env) }
        store.transaction("Rename") { $0.update(\.tasks, id: task.id) { $0.title = "Draft v2" } }
        let result = try XCTUnwrap(store.undo(try XCTUnwrap(batch).id))
        XCTAssertEqual(result.conflicts.count, 1)
        XCTAssertEqual(store.snapshot.task(task.id)?.title, "Draft v2")
    }

    func testIntakeQueueOneFilePerItemAndUnreadableSkipped() throws {
        let fx = Fx()
        let dir = fx.tempDir().appendingPathComponent("intake")
        let q = IntakeQueue(directory: dir)
        let a = IntakeItem(id: fx.ids.next(), createdAt: fx.now, origin: "share", payload: .capture(text: "A", source: .share, attachments: [], projectHint: nil))
        let b = IntakeItem(id: fx.ids.next(), createdAt: fx.now.addingTimeInterval(1), origin: "widget", payload: .action(.startFocus(taskID: nil, minutes: 5)))
        try q.enqueue(a); try q.enqueue(b)
        try Data("garbage".utf8).write(to: dir.appendingPathComponent("zzz.json"))
        let pending = q.pending()
        XCTAssertEqual(pending.items.map(\.id), [a.id, b.id])
        XCTAssertEqual(pending.unreadable, ["zzz.json"])
        for item in pending.items { _ = fx.s.processIntake(item, env: fx.env); q.remove(item.id) }
        XCTAssertEqual(q.pending().items.count, 0)
        XCTAssertEqual(fx.s.captures.count, 1)
        XCTAssertEqual(fx.s.timers.count, 1)
    }

    func testExportExcludesWorkAndHealthByDefault() throws {
        let fx = Fx()
        _ = fx.task("Work task", area: .work)
        _ = fx.task("Personal task", area: .personal)
        fx.s.measurements.append(Measurement(id: fx.ids.next(), kind: .sleep, value: 7, unit: "h", at: fx.now, source: .healthKit))
        let (s, _) = try SnapshotCodec.decode(Backup.export(fx.s))
        XCTAssertEqual(s.tasks.map(\.title), ["Personal task"])
        XCTAssertTrue(s.measurements.isEmpty)
        let (full, _) = try SnapshotCodec.decode(Backup.export(fx.s, options: ExportOptions(includeWork: true, includeHealth: true)))
        XCTAssertEqual(full.tasks.count, 2); XCTAssertEqual(full.measurements.count, 1)
    }

    func testTextSaveNeverDependsOnVoice() {
        let fx = Fx()
        // No speech permission, no model: typed or edited text still commits immediately.
        guard case .saved(let c) = fx.s.commitCapture(text: "Typed while recognition is unavailable", source: .typed, env: fx.env) else { return XCTFail() }
        XCTAssertNil(c.audioFileName)
        XCTAssertEqual(fx.s.commitCapture(text: "   ", source: .dictation, env: fx.env), .empty)
    }

    func testProviderOutageDuringEditShowsWhatStaysLocal() {
        let fx = Fx(9, 0)
        fx.s.enableSource(.calendar, status: .connected)
        fx.s.applyProviderBatch(ProviderBatch(kind: .calendar, events: [ExternalEvent(externalID: "x", title: "Imported", start: fx.at(11), end: fx.at(12))]), env: fx.env)
        fx.s.update(\.blocks, id: fx.s.blocks[0].id) { $0.source?.syncState = .pendingWrite }
        let local = fx.task("Local edit continues")
        let report = fx.s.recordProviderFailure(.calendar, .revoked, env: fx.env)
        XCTAssertEqual(fx.s.blocks[0].source?.syncState, .writeFailed, "stale request is not resent")
        XCTAssertEqual(report.localOnlyNote, "1 imported item remain local and read-only; local tasks, notes and plans are unaffected")
        XCTAssertNotNil(fx.s.task(local.id))
    }

    func testSearchBilingualNormalization() {
        let fx = Fx()
        _ = fx.s.commitCapture(text: "اجتماع مع الإستشاري الساعة ٣", source: .typed, env: fx.env)
        XCTAssertEqual(SearchIndex.search("الاستشاري 3", in: fx.s).count, 1)
        XCTAssertTrue(SearchIndex.search("nothing here", in: fx.s).isEmpty)
    }

    func testDemoFixturesAreDemoOnly() {
        let demo = DemoFixtures.make()
        XCTAssertEqual(demo.profileKind, .demo)
        XCTAssertTrue(demo.tasks.allSatisfy(\.isDemo))
        XCTAssertFalse(demo.sessions.isEmpty)
        let planner = DayPlanner(snapshot: demo, ctx: DemoFixtures.ctx, now: DemoFixtures.referenceNow)
        XCTAssertEqual(planner.usableTime().minutes, 25)
    }

    func testShortcutExpenseAndTaskActionsReplayOnce() {
        let fx = Fx()
        func item(_ a: QuickAction) -> IntakeItem { IntakeItem(id: fx.ids.next(), createdAt: fx.now, origin: "shortcut", payload: .action(a)) }
        let e1 = item(.logExpense(minorUnits: 2500, currency: "AED", merchant: "Cafe", category: nil))
        _ = fx.s.processIntake(e1, env: fx.env)
        guard case .duplicate = fx.s.processIntake(e1, env: fx.env) else { return XCTFail("replayed") }
        XCTAssertEqual(fx.s.expenses.filter { $0.status == .posted }.count, 1)
        _ = fx.s.processIntake(item(.logExpense(minorUnits: 2500, currency: "AED", merchant: "Cafe", category: nil)), env: fx.env)
        XCTAssertEqual(fx.s.expenses.last?.status, .draft, "same amount, merchant and time is held as a draft")
        _ = fx.s.processIntake(item(.logExpense(minorUnits: nil, currency: "AED", merchant: "Taxi", category: nil)), env: fx.env)
        XCTAssertNil(fx.s.expenses.last?.amount)
        _ = fx.s.processIntake(item(.addTask(title: "Call the lab")), env: fx.env)
        guard case .ignored = fx.s.processIntake(item(.addTask(title: "  ")), env: fx.env) else { return XCTFail() }
        XCTAssertEqual(fx.s.tasks.last?.title, "Call the lab")
    }
}
