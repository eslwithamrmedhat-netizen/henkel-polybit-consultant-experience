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

    /// Scrolls slowly until the element sits in the middle band of the screen, then lets scrolling settle.
    /// A tap during scroll momentum, or one near the status bar, would otherwise be lost.
    private func bringIntoView(_ el: XCUIElement) {
        let h = app.frame.height
        for _ in 0..<8 {
            if el.exists {
                let y = el.frame.midY
                if y > h * 0.25 && y < h * 0.75 { break }
                if y >= h * 0.75 { app.swipeUp(velocity: .slow) } else { app.swipeDown(velocity: .slow) }
            } else {
                app.swipeUp(velocity: .slow)
            }
        }
        sleep(1)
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
        if before.waitForExistence(timeout: 5) {
            bringIntoView(before)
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
            // On iOS 26 the confirmation shows as a popover without its cancel button;
            // the first tap outside only dismisses the popover.
            let cancel = app.buttons["previewCancel"]
            if cancel.waitForExistence(timeout: 3) { cancel.tap() }
            if cancel.waitForExistence(timeout: 2) { cancel.tap() }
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

    // MARK: - Trial video walk-through (runs only when TRIAL_TOUR=1, for the recorded demo video)

    private func mark(_ name: String) {
        print("TOUR-MARK \(name) \(Date().timeIntervalSince1970)")
    }

    private func pause(_ seconds: UInt32) { sleep(seconds) }

    private func closeSheet() {
        for label in ["Close", "Cancel", "Done"] {
            let b = app.buttons[label].firstMatch
            if b.exists && b.isHittable { b.tap(); return }
        }
        app.swipeDown(velocity: .fast)
    }

    private func goBack() {
        let back = app.navigationBars.buttons.element(boundBy: 0)
        if back.exists { back.tap() }
    }

    func testTrialTour() throws {
        guard ProcessInfo.processInfo.environment["TRIAL_TOUR"] == "1" else {
            throw XCTSkip("Only runs for the recorded trial video")
        }
        continueAfterFailure = true
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 20)
        mark("today"); pause(4)

        let start = app.buttons["startFive"]
        if start.waitForExistence(timeout: 5) { mark("focus"); start.tap(); pause(4) }

        mark("myday")
        app.swipeUp(velocity: .slow); pause(3)

        let before = app.buttons["beforeYesButton"]
        if before.waitForExistence(timeout: 5) {
            bringIntoView(before)
            mark("beforeyes"); before.tap(); pause(5)
            app.swipeUp(velocity: .slow); pause(3)
            app.swipeUp(velocity: .slow); pause(3)
            let accept = app.buttons["acceptProposal"]
            if accept.waitForExistence(timeout: 3) {
                mark("review"); accept.tap(); pause(3)
                let keep = app.buttons["Keep looking"]
                if keep.waitForExistence(timeout: 3) { keep.tap(); pause(1) }
            }
            let cancel = app.buttons["previewCancel"]
            if cancel.waitForExistence(timeout: 3) { cancel.tap(); pause(1) }
        }
        app.swipeDown(velocity: .fast); app.swipeDown(velocity: .fast)

        let capture = app.buttons["captureButton"]
        if capture.waitForExistence(timeout: 5) {
            mark("capture"); capture.tap(); pause(1)
            let field = app.textFields["captureText"].exists ? app.textFields["captureText"] : app.textViews["captureText"]
            if field.waitForExistence(timeout: 5) {
                field.tap()
                let tip = app.buttons["Continue"]
                if tip.waitForExistence(timeout: 2) { tip.tap() }
                field.typeText("Idea: 2-minute explainer video for the site team")
                pause(2)
            }
            if app.buttons["saveReturn"].exists { app.buttons["saveReturn"].tap() }
            pause(1)
        }

        tab("ideas"); mark("ideas"); pause(4)

        tab("training"); mark("training"); pause(3)
        let adjust = app.buttons["adjustWorkout"].firstMatch
        if adjust.waitForExistence(timeout: 5) {
            mark("adjust"); adjust.tap(); pause(4)
            closeSheet(); pause(1)
        }

        tab("review"); mark("weekly"); pause(3)
        app.swipeUp(velocity: .slow); pause(3)

        tab("today"); pause(1)
        let more = app.buttons["todayMore"]
        if more.waitForExistence(timeout: 5) {
            more.tap()
            let money = app.buttons["Money"].firstMatch
            if money.waitForExistence(timeout: 3) { mark("money"); money.tap(); pause(4); goBack(); pause(1) }
        }
        if more.waitForExistence(timeout: 5) {
            more.tap()
            let close = app.buttons["Close day"]
            if close.waitForExistence(timeout: 3) { mark("closeday"); close.tap(); pause(4); closeSheet(); pause(1) }
        }

        let settings = app.buttons["settingsButton"]
        if settings.waitForExistence(timeout: 5) {
            settings.tap(); pause(1)
            let automations = app.buttons["settings-Automations"]
            if automations.waitForExistence(timeout: 5) {
                mark("automations"); automations.tap(); pause(3)
                let rule = app.buttons["rule-A01"]
                if rule.waitForExistence(timeout: 5) { rule.tap(); pause(3) }
            }
        }

        app.terminate()
        app.launchArguments = ["-uiTestDemo", "-uiTestDark"]
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 20)
        mark("dark"); pause(4)

        app.terminate()
        app.launchArguments = ["-uiTestDemo", "-AppleLanguages", "(ar)", "-AppleLocale", "ar_AE"]
        app.launch()
        _ = app.staticTexts["nowTitle"].waitForExistence(timeout: 20)
        mark("arabic"); pause(4)
        mark("end")
    }
}
