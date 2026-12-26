import AppIntents
import UIKit

enum AppConfig {
    static let id = "pup"
    static let name = "pup+"
    static let url = URL(string: "https://pup-plus.vercel.app/")!
    static let background = UIColor(red: 0.114, green: 0.114, blue: 0.106, alpha: 1)
}

enum Features {
    @MainActor static func install(on web: Web) {
        WatchLink.shared.install(on: web)
        Walks.install(on: web)
        QuickLog.handler = { what in
            web.deliver(["type": "log", "what": what, "at": Date().timeIntervalSince1970 * 1000])
        }
    }
    @MainActor static func becameActive() { Task { await Walks.send() } }
}

struct Shortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: LogPee(), phrases: ["Log pee in \(.applicationName)", "\(.applicationName) pee"], shortTitle: "Pee", systemImageName: "drop.fill")
        AppShortcut(intent: LogPoop(), phrases: ["Log poop in \(.applicationName)", "\(.applicationName) poop"], shortTitle: "Poop", systemImageName: "leaf.fill")
        AppShortcut(intent: LogMeal(), phrases: ["Log a meal in \(.applicationName)", "\(.applicationName) meal"], shortTitle: "Meal", systemImageName: "fork.knife")
        AppShortcut(intent: ToggleWalk(), phrases: ["Start or end a walk in \(.applicationName)", "\(.applicationName) walk"], shortTitle: "Walk", systemImageName: "figure.walk")
    }
}
