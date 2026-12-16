import XCTest
import Foundation
@testable import AmrDailyCore

/// Writes docs/AUTOMATIONS.md from the catalog when AMR_WRITE_DOCS points at the docs folder.
/// Keeps the README's automation reference identical to what the app shows.
final class DocsGenerator: XCTestCase {
    func testWriteAutomationReference() throws {
        guard let dir = ProcessInfo.processInfo.environment["AMR_WRITE_DOCS"], !dir.isEmpty else { return }
        var md = "# Automation reference (A01–A32)\n\nGenerated from `AutomationCatalog.swift`. Every rule only offers; nothing is sent, bought or changed outside the app without your tap.\n"
        for group in AutomationGroup.allCases {
            md += "\n## \(group.title)\n"
            for r in AutomationCatalog.rules where r.group == group {
                md += "\n### \(r.id) · \(r.title)\n\n"
                md += "- **Runs as:** \(r.execution.title)\n- **Trigger:** \(r.trigger)\n- **Behavior:** \(r.behavior)\n"
                if let t = r.defaultTime { md += "- **Default time:** \(t)\(r.defaultWeekday.map { " (weekday \($0))" } ?? "")\n" }
                if !r.requirements.isEmpty { md += "- **Needs:** \(r.requirements.map(\.rawValue).joined(separator: ", "))\n" }
                if let c = r.capability { md += "- **Capability:** \(c)\n" }
                md += "- **Manual path:** \(r.manualPath)\n- **Fallback:** \(r.fallback)\n"
                if let s = r.recipe {
                    md += "\n**Personal Shortcut — \(s.name)** (trigger: \(s.trigger))\n\n"
                    for (i, step) in s.steps.enumerated() { md += "\(i + 1). \(step)\n" }
                    md += "\nApp action: *\(s.appAction)*. \(s.runImmediately) To remove: \(s.removal)\n"
                }
            }
        }
        try md.write(to: URL(fileURLWithPath: dir).appendingPathComponent("AUTOMATIONS.md"), atomically: true, encoding: .utf8)
    }
}
