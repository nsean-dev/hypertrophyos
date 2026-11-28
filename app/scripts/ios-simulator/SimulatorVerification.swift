import XCTest
import UIKit

final class SimulatorVerification: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.hypertrophyos.app")

    override func setUpWithError() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        XCTAssertTrue(app.staticTexts["Simulator verification"].waitForExistence(timeout: 20))
    }

    override func tearDownWithError() throws {
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.lifetime = .keepAlways
        add(screenshot)
        print(app.debugDescription)
        app.terminate()
    }

    func tap(_ label: String) {
        let button = app.buttons[label].firstMatch
        XCTAssertTrue(button.waitForExistence(timeout: 10), "Missing button: \(label)")
        if !button.isHittable { app.swipeUp() }
        button.tap()
    }

    func expectText(_ text: String, timeout: TimeInterval = 15) {
        let element = app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        XCTAssertTrue(element.waitForExistence(timeout: timeout), "Missing text: \(text)")
    }

    func dismissShare() {
        let close = app.buttons["Close"].firstMatch
        XCTAssertTrue(close.waitForExistence(timeout: 10), "Native share sheet did not open")
        close.tap()
    }

    func testExportBytesAndShareCancellation() {
        tap("JSON backup")
        dismissShare()
        expectText("PASS JSON backup")
        tap("CSV export")
        dismissShare()
        expectText("PASS CSV export")
    }

    func testReportPngThroughProductionComponent() {
        tap("report")
        // Closing the share sheet is a cancel: the app says so, and the file it wrote stays readable.
        tap("Export PNG")
        dismissShare()
        expectText("Export canceled")
        tap("Check PNG bytes")
        expectText("PASS PNG bytes")
        tap("Export card")
        dismissShare()
        expectText("Export canceled")
        tap("Check SVG bytes")
        expectText("PASS SVG bytes")
    }

    func testShellSafeAreasAfterRotation() {
        tap("layout")
        expectText("Layout verification")
        tap("Show safe-area alert")
        XCTAssertTrue(app.buttons["Retry"].waitForExistence(timeout: 10))
        defer { XCUIDevice.shared.orientation = .portrait }
        for orientation in [UIDeviceOrientation.portrait, .landscapeLeft, .landscapeRight, .portrait] {
            XCUIDevice.shared.orientation = orientation
            tap("Check safe areas")
            expectText("PASS safe areas: \(orientation.isLandscape ? "landscape" : "portrait")")
            XCTAssertTrue(app.buttons["Dismiss"].isHittable, "Error dismissal must remain reachable")
            let screenshot = XCTAttachment(screenshot: app.screenshot())
            screenshot.name = "Shell-safe-areas-\(orientation.rawValue)"
            screenshot.lifetime = .keepAlways
            add(screenshot)
        }
        tap("Dismiss")
        XCTAssertFalse(app.buttons["Retry"].exists)
    }

    func testRestAlertsAndRelaunch() {
        tap("rest")
        tap("Start long rest")
        let enable = app.buttons["Enable alerts"]
        if enable.waitForExistence(timeout: 3) {
            enable.tap()
            // The notification prompt belongs to SpringBoard on current iOS; older runtimes surfaced it
            // through the app. XCTest's default interruption handler may also have accepted it already.
            let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            for allow in [springboard.alerts.buttons["Allow"].firstMatch, app.alerts.buttons["Allow"].firstMatch] {
                if allow.waitForExistence(timeout: 3) {
                    allow.tap()
                    break
                }
            }
        }
        expectText("Alerts on")
        expectText("Pending alerts: 1")
        expectText("Live activities: 1")
        // Evidence for the Lock Screen / Dynamic Island countdown while the app is in the background.
        XCUIDevice.shared.press(.home)
        sleep(2)
        let springboardShot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        springboardShot.name = "Live-Activity-rest-countdown"
        springboardShot.lifetime = .keepAlways
        add(springboardShot)
        app.activate()
        tap("Add 15 seconds")
        // Time spent accepting permission can shorten the requested extension slightly.
        app.terminate()
        app.launch()
        tap("rest")
        expectText("Resting")
        expectText("Pending alerts: 1")
        // The Live Activity outlives the app process, like the OS alert.
        expectText("Live activities: 1")
        tap("Pause rest timer")
        expectText("Pending alerts: 0")
        expectText("Persisted: no")
        expectText("Live activities: 0")
        tap("Resume rest timer")
        expectText("Pending alerts: 1")
        expectText("Live activities: 1")
        tap("Skip")
        expectText("Pending alerts: 0")
        expectText("Live activities: 0")
        tap("Start long rest")
        expectText("Pending alerts: 1")
        expectText("Live activities: 1")
        tap("End workout rest")
        expectText("Pending alerts: 0")
        expectText("Persisted: no")
        expectText("Live activities: 0")
        tap("Skip")
        tap("Start rest without storage")
        expectText("Pending alerts: 1")
        expectText("Persisted: no")
        app.terminate()
        app.launch()
        tap("rest")
        expectText("Pending alerts: 1")
        expectText("Persisted: no")
        tap("End workout rest")
        expectText("Pending alerts: 0")
        tap("Start short rest")
        XCUIDevice.shared.press(.home)
        // XCTest polls for a delivery long enough for the app to be suspended at the deadline.
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let banner = springboard.staticTexts.containing(NSPredicate(format: "label CONTAINS 'Rest complete'")).firstMatch
        _ = banner.waitForExistence(timeout: 8)
        app.activate()
        expectText("Delivered alerts: 1")
    }

    func testSaveToFilesWhenDestinationAvailable() throws {
        tap("JSON backup")
        let saveToFiles = app.cells["Save to Files"].firstMatch
        if !saveToFiles.isHittable { app.swipeUp() }
        XCTAssertTrue(saveToFiles.waitForExistence(timeout: 10))
        saveToFiles.tap()
        let onPhone = app.staticTexts["On My iPhone"].firstMatch
        if onPhone.waitForExistence(timeout: 3) && onPhone.isHittable { onPhone.tap() }
        let save = app.buttons["Save"].firstMatch
        guard save.waitForExistence(timeout: 10), save.isEnabled else {
            throw XCTSkip("Simulator has no writable Files destination; complete Save to Files on a configured simulator/device.")
        }
        save.tap()
        let replace = app.buttons["Replace"].firstMatch
        if replace.waitForExistence(timeout: 2) { replace.tap() }
        expectText("PASS JSON backup")
    }
}
