import AppIntents

/// One-tap logging from Siri, Control Center, the Lock Screen and the Action button. Each opens
/// pup+ and logs it there, so Undo and the ping to the other phone work as usual.
@MainActor
enum QuickLog {
    static var handler: ((String) -> Void)?
}

struct LogPee: AppIntent {
    static let title: LocalizedStringResource = "Log pee"
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult { QuickLog.handler?("pee"); return .result() }
}
struct LogPoop: AppIntent {
    static let title: LocalizedStringResource = "Log poop"
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult { QuickLog.handler?("poop"); return .result() }
}
struct LogMeal: AppIntent {
    static let title: LocalizedStringResource = "Log a meal"
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult { QuickLog.handler?("meal"); return .result() }
}
struct ToggleWalk: AppIntent {
    static let title: LocalizedStringResource = "Start or end a walk"
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult { QuickLog.handler?("walk"); return .result() }
}
