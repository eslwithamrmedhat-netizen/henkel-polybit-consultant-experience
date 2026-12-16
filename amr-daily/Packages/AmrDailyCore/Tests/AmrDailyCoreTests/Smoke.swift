import XCTest
@testable import AmrDailyCore
final class SmokeTests: XCTestCase { func testCatalogHas32Rules() { XCTAssertEqual(AutomationCatalog.rules.count, 32) } }
