import XCTest
import SwiftUI
import AmrDailyCore
@testable import AmrDaily

@MainActor
final class AppModelTests: XCTestCase {
    override func setUp() async throws {
        AppModel.shared.switchProfile(.demo)
        AppModel.shared.resetDemo()
    }

    override func tearDown() async throws {
        AppModel.shared.sheet = nil
    }

    func testDemoProfileNeverReachesIntegrations() {
        let model = AppModel.shared
        XCTAssertTrue(model.isDemo)
        XCTAssertFalse(model.integrationsAllowed, "Demo may never write to Calendar, Reminders, Health, WHOOP, email or the real ledger")
    }

    func testWidgetSnapshotIsWrittenAfterChange() throws {
        let model = AppModel.shared
        model.afterChange()
        let snap = try XCTUnwrap(WidgetStore.read())
        XCTAssertFalse(snap.nowTitle.isEmpty)
        if model.privateDisplay {
            XCTAssertTrue(snap.privateDisplay)
        }
    }

    func testIntakeActionAppliesExactlyOnce() throws {
        let model = AppModel.shared
        let before = model.snapshot.tasks.count
        _ = try Intake.enqueue(.action(.addTask(title: "Send the revised submittal")), origin: "test")
        model.processIntake()
        XCTAssertEqual(model.snapshot.tasks.count, before + 1)
        model.processIntake()
        XCTAssertEqual(model.snapshot.tasks.count, before + 1, "A replayed queue must not add the task twice")
    }

    func testShortcutExpenseWithoutAmountBecomesDraft() throws {
        let model = AppModel.shared
        _ = try Intake.enqueue(.action(.logExpense(minorUnits: nil, currency: "AED", merchant: "Cafe", category: "Food")), origin: "test")
        model.processIntake()
        XCTAssertTrue(model.snapshot.expenses.contains { $0.merchant == "Cafe" && $0.status == .draft })
    }

    func testDeepLinksRoute() {
        let model = AppModel.shared
        model.handle(url: URL(string: "amrdaily://capture")!)
        if case .capture = model.sheet {} else { XCTFail("capture link should open the capture sheet") }
        model.sheet = nil
        model.handle(url: URL(string: "amrdaily://training")!)
        XCTAssertEqual(model.tab, .training)
        model.handle(url: URL(string: "amrdaily://closeday")!)
        if case .closeDay = model.sheet {} else { XCTFail("closeday link should open Close the day") }
    }

    func testUndoRestoresPreviousState() throws {
        let model = AppModel.shared
        let before = model.snapshot.tasks.count
        model.perform("Add", toast: "Added") { s, env in _ = s.addTask("Temporary", env: env, area: .personal) }
        let batch = try XCTUnwrap(model.toast?.undoBatchID)
        model.undo(batch)
        XCTAssertEqual(model.snapshot.tasks.count, before)
    }

    func testSimulatedRunIsNotReportedAsVerified() {
        let model = AppModel.shared
        model.perform("Enable") { s, _ in s.updateRule("A17") { $0.enabled = true } }
        _ = model.runAutomation("A17", origin: .simulated, occurrence: "test-sim", present: false)
        XCTAssertNotEqual(AutomationEngine.status(of: "A17", in: model.snapshot), .verifiedOnDevice)
    }

    func testEveryRuleHasAScreen() {
        XCTAssertEqual(AutomationCatalog.rules.count, 32)
        for rule in AutomationCatalog.rules {
            XCTAssertFalse(rule.manualPath.isEmpty, "\(rule.id) needs a manual path")
        }
    }
}
