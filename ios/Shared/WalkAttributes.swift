import ActivityKit
import AppIntents
import Foundation

struct WalkAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var start: Date
        /// The last ones on this walk.
        var pee: Date?
        var poop: Date?
        /// Something to know, like a log still waiting for signal.
        var note: String?
        /// The app's look when it was last updated.
        var theme: Theme?
    }
    var name: String
}

@MainActor
enum WalkButtons {
    static var tap: ((String) async -> Void)?
}

/// Logs from the Lock Screen without opening pup+.
struct WalkTap: LiveActivityIntent {
    static let title: LocalizedStringResource = "Log on a walk"
    static let isDiscoverable = false
    /// pee, poop or walk-end
    @Parameter(title: "What") var what: String
    init() {}
    init(_ what: String) { self.what = what }
    @MainActor func perform() async throws -> some IntentResult { await WalkButtons.tap?(what); return .result() }
}
