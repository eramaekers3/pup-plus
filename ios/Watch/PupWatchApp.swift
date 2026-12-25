import SwiftUI
import WatchConnectivity
import WatchKit
import WidgetKit

@main
struct PupWatchApp: App {
    @StateObject private var store = Store.shared
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup { Home().environmentObject(store) }
            .onChange(of: phase) { _, now in 
                if now == .active { Task { await store.sync() } }
                if now == .background { store.detail = nil } // next time, start on the buttons
            }
            .backgroundTask(.appRefresh("send")) { await Store.shared.sync() }
    }
}

struct Detail: Identifiable {
    var log: WatchLog
    var label: String
    var icon: String
    var id: UUID { log.id }
    /// Potty trips outside: did he ask to go?
    var canSignal: Bool { log.what == "pee" || log.what == "poop" }
}

@MainActor
final class Store: NSObject, ObservableObject {
    static let shared = Store()

    @Published private(set) var pup = Vault.pup ?? Pup()
    @Published private(set) var hasKey = Vault.string("key") != nil
    /// The log just made: opens the second screen, for its details.
    @Published var detail: Detail?
    /// Logs the server hasn't got yet (no signal). Kept through restarts.
    @Published private var queue: [WatchLog] = [] {
        didSet { UserDefaults.standard.set(try? JSONEncoder().encode(queue), forKey: "queue") }
    }
    private var sending = false
    private var demo = false

    override init() {
        super.init()
        #if DEBUG
        if ProcessInfo.processInfo.environment["PLUS_DEMO"] != nil {
            demo = true
            hasKey = true
            pup = Pup(name: "Remi", pee: Date(timeIntervalSinceNow: -4320), poop: Date(timeIntervalSinceNow: -11000), meal: Date(timeIntervalSinceNow: -6000))
            if ProcessInfo.processInfo.environment["PLUS_DEMO"] == "detail" { detail = Detail(log: WatchLog(what: "pee"), label: "Pee", icon: "drop") }
            return
        }
        #endif
        if let saved = UserDefaults.standard.data(forKey: "queue"), let logs = try? JSONDecoder().decode([WatchLog].self, from: saved) { queue = logs }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    var waiting: Int { queue.count }

    /// Saves it right away, then opens its details. Doing nothing there is fine.
    func log(_ what: String, _ label: String, icon: String) {
        let log = WatchLog(what: what)
        WKInterfaceDevice.current().play(.success)
        show(log)
        queue.append(log)
        // Ending a walk has nothing to add. Its times can be changed on the phone.
        if what != "walk-end" { detail = Detail(log: log, label: label, icon: icon) }
        Task { await sync() }
    }

    func edit(_ detail: Detail, at: Date, signaled: Bool) {
        var change = WatchLog(id: detail.log.id, what: "edit", at: at)
        if detail.canSignal { change.signaled = signaled }
        var moved = detail.log
        moved.at = at
        show(moved)
        // Only the newest change matters.
        queue.removeAll { $0.id == change.id && $0.what == "edit" && $0 != queue.first }
        queue.append(change)
        Task { await sync() }
    }

    func undo(_ detail: Detail) {
        WKInterfaceDevice.current().play(.click)
        // Sent even if the log hasn't been: it may be on its way right now. Order is kept.
        queue.append(WatchLog(id: detail.log.id, what: "undo"))
        Task { await sync() }
    }

    // Shows a log right away, before the server answers.
    private func show(_ log: WatchLog) {
        switch log.what {
        case "pee", "pee-in": pup.pee = log.at
        case "poop", "poop-in": pup.poop = log.at
        case "meal": pup.meal = log.at
        case "walk-start": pup.walk = log.at
        case "walk-end": pup.walk = nil
        default: break
        }
    }

    /// Sends what's waiting, in order, then gets the latest times.
    func sync() async {
        guard !demo, !sending, hasKey else { return }
        sending = true
        defer { sending = false }
        do {
            var latest: Pup?
            while let next = queue.first {
                do { latest = try await PupAPI.send(next) } catch PupError.refused {}
                queue.removeAll { $0 == next }
            }
            let fresh = if let latest { latest } else { try await PupAPI.send() }
            pup = fresh
            queue.filter { $0.what != "edit" }.forEach(show)
            WidgetCenter.shared.reloadAllTimelines()
        } catch PupError.noKey {
            forgetKey()
            WCSession.default.transferUserInfo(["needKey": true])
        } catch {
            if !queue.isEmpty { try? await WKApplication.shared().scheduleSend() }
        }
    }

    private func forgetKey() {
        Vault.set("key", nil)
        hasKey = false
    }

    fileprivate func gotKey(_ key: String) {
        if key.isEmpty {
            forgetKey()
            Vault.pup = nil
            pup = Pup()
            queue = []
            WidgetCenter.shared.reloadAllTimelines()
        } else if key != Vault.string("key") {
            Vault.set("key", Data(key.utf8))
            hasKey = true
            Task { await sync() }
        }
    }
}

private extension WKApplication {
    /// Tries again in a few minutes, even if you've put your wrist down.
    func scheduleSend() async throws {
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, Error>) in
            scheduleBackgroundRefresh(withPreferredDate: Date(timeIntervalSinceNow: 300), userInfo: "send" as NSString) { error in
                if let error { done.resume(throwing: error) } else { done.resume() }
            }
        }
    }
}

extension Store: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        take(session.receivedApplicationContext)
    }
    nonisolated func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) { take(context) }
    nonisolated private func take(_ context: [String: Any]) {
        guard let key = context["key"] as? String else { return }
        // The same key comes back at every launch. Once it's been refused, don't pick it up again.
        Task { @MainActor in
            guard key != UserDefaults.standard.string(forKey: "lastKey") else { return }
            UserDefaults.standard.set(key, forKey: "lastKey")
            gotKey(key)
        }
    }
}
