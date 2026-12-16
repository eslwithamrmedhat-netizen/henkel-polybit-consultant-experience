// swift-tools-version: 6.0
// AmrDailyCore holds every rule, calculation and store that must be testable
// without a signed device: it depends on Foundation only and builds on Linux.
import PackageDescription

let package = Package(
    name: "AmrDailyCore",
    defaultLocalization: "en",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "AmrDailyCore", targets: ["AmrDailyCore"])
    ],
    targets: [
        .target(name: "AmrDailyCore", path: "Sources/AmrDailyCore"),
        .testTarget(name: "AmrDailyCoreTests", dependencies: ["AmrDailyCore"], path: "Tests/AmrDailyCoreTests")
    ]
)
