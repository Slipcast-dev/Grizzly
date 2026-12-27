// swift-tools-version:5.8
import PackageDescription

// The shipped app is built by scripts/build-app.sh (swiftc), which also builds the QuickLook extension.
// SwiftPM собирает основное приложение. Для упаковки .app и Quick Look используется build-app.sh.
let package = Package(
    name: "Grizzly",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(
            name: "Grizzly",
            path: "Sources/Grizzly"
        )
    ]
)
