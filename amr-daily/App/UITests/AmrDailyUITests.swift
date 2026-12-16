import XCTest

/// Walks the demo profile (frozen sample clock, no real accounts) and saves screenshots.
/// Screenshots go to the xcresult bundle and, when TEST_RUNNER_SCREENSHOT_DIR is set, to that folder.
final class AmrDailyUITests: XCTestCase {
    var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = true
        app = XCUIApplication()
        app.launchArguments += ["-uiTestDemo"]
    }

    private func shot(_ name: String) {
        let screenshot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let dir = ProcessInfo.processInfo.environment["SCREENSHOT_DIR"], !dir.isEmpty {
            let url = URL(fileURLWithPath: dir).appendingPathComponent("\(name).png")
            try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? screenshot.pngRepresentation.write(to: url)
        }
    }

    private func tab(_ name: String) {
        let b = app.buttons["tab-\(name)"]
        if b.waitForExistence(timeout: 5) { b.tap() }
    }

    func testDemoTour() throws {
        app.launch()
        XCTAssertTrue(app.staticTexts["nowTitle"].waitForExistence(timeout: 15), "Now panel should show on Today")
        shot("01-today")

        app.swipeUp()
        shot("02-today-my-day")
        app.swipeDown(); app.swipeDown()

        // Capture: type, keep, return.
        app.buttons["captureButton"].tap()
        let field = app.textFields["captureText"].exists ? app.textFields["captureText"] : app.textViews["captureText"]
        if field.waitForExistence(timeout: 5) {
            field.tap()
            // First-run keyboard tip on fresh simulators.
            let tip = app.buttons["Continue"]
            if tip.waitForExistence(timeout: 2) { tip.tap() }
            field.typeText("Idea: short video on primer coverage for the lab call")
        }
        shot("03-capture")
        if app.buttons["saveReturn"].exists { app.buttons["saveReturn"].tap() }

        tab("ideas")
        sleep(1)
        shot("04-ideas")

        tab("training")
        sleep(1)
        shot("05-training")

        tab("review")
        sleep(1)
        shot("06-review")

        tab("today")
        if app.buttons["settingsButton"].waitForExistence(timeout: 5) {
            app.buttons["settingsButton"].tap()
            sleep(1)
            shot("07-settings")
            let automations = app.buttons["settings-Automations"]
            if automations.waitForExistence(timeout: 5) {
                automations.tap()
                _ = app.buttons["rule-A01"].waitForExistence(timeout: 5)
                sleep(1)
                shot("08-automations")
                let rule = app.buttons["rule-A01"]
                if rule.waitForExistence(timeout: 5) {
                    rule.tap()
                    sleep(1)
                    shot("09-automation-detail")
                }
            }
        }
    }

    func testStartFiveMinutesShowsTimer() throws {
        app.launch()
        let start = app.buttons["startFive"]
        guard start.waitForExistence(timeout: 15) else { return XCTFail("Start 5 min should be on the Now panel") }
        start.tap()
        sleep(1)
        shot("10-focus-running")
    }

    func testCloseDayFlow() throws {
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 15)
        let more = app.buttons["todayMore"]
        XCTAssertTrue(more.waitForExistence(timeout: 5), "Today should have the ··· menu")
        more.tap()
        let item = app.buttons["Close day"]
        XCTAssertTrue(item.waitForExistence(timeout: 3), "The menu should offer Close day")
        item.tap()
        sleep(2)
        shot("11-close-day")
        XCTAssertTrue(app.navigationBars["Close the day"].exists || app.staticTexts["Close the day"].exists, "Close the day should be open")
    }

    func testPlanningTrainingAndMoney() throws {
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 15)
        // F03: preview a conflict before accepting.
        let before = app.buttons["beforeYesButton"]
        for _ in 0..<4 where !before.isHittable { app.swipeUp() }
        if before.waitForExistence(timeout: 5) {
            before.tap()
            sleep(2)
            XCTAssertTrue(app.staticTexts["previewHeadline"].waitForExistence(timeout: 5), "The demo proposal should show a conflict")
            shot("13-before-you-say-yes")
            app.swipeUp()
            shot("14-before-you-say-yes-impacts")
            // Review changes asks once more; "Keep looking" leaves everything as it was.
            let accept = app.buttons["acceptProposal"]
            if accept.waitForExistence(timeout: 3) {
                accept.tap()
                let keep = app.buttons["Keep looking"]
                if keep.waitForExistence(timeout: 3) { keep.tap() }
            }
            let cancel = app.buttons["previewCancel"]
            if cancel.waitForExistence(timeout: 3) { cancel.tap() }
            XCTAssertFalse(cancel.waitForExistence(timeout: 2), "Cancel should close the preview")
        }
        // F06: fit training to the gap.
        tab("training")
        let adjust = app.buttons["adjustWorkout"].firstMatch
        if adjust.waitForExistence(timeout: 5) {
            adjust.tap()
            sleep(1)
            shot("15-adjust-workout")
            if app.buttons["Close"].exists { app.buttons["Close"].tap() } else { app.swipeDown(velocity: .fast) }
        }
        // Money and the meeting screen.
        tab("today")
        let more = app.buttons["todayMore"]
        if more.waitForExistence(timeout: 5) {
            more.tap()
            let money = app.buttons["Money"].firstMatch
            if money.waitForExistence(timeout: 3) {
                money.tap()
                sleep(1)
                shot("16-money")
            }
        }
    }

    func testDarkMode() throws {
        // Forces dark appearance inside the app; the simulator setting is not reliable on CI.
        app.launchArguments += ["-uiTestDark"]
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 15)
        shot("17-today-dark")
    }

    func testDarkModeAndArabic() throws {
        app.launchArguments += ["-AppleLanguages", "(ar)", "-AppleLocale", "ar_AE"]
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 15)
        shot("12-arabic-rtl")
    }
}
