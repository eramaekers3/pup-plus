import ActivityKit
import UIKit
import WidgetKit

/// The walk on the Lock Screen. Its buttons save straight to pup+'s server with this phone's own key
/// (the same kind the watch has), so they work with the phone locked and pup+ closed.
@MainActor
enum Walks {
    private static let queueKey = "walk.queue", endedKey = "walk.ended"
    /// Taps the server doesn't have yet, kept through restarts. Each has an id, so a retry counts once.
    private static var queue: [WatchLog] = (UserDefaults.standard.data(forKey: queueKey)).flatMap { try? JSONDecoder().decode([WatchLog].self, from: $0) } ?? [] {
        didSet { UserDefaults.standard.set(try? JSONEncoder().encode(queue), forKey: queueKey) }
    }
    private static var sending = false
    private static var last: (what: String, at: Date)?
    private static var activity: Activity<WalkAttributes>? { Activity<WalkAttributes>.activities.first { $0.activityState == .active || $0.activityState == .stale } }

    static func install(on web: Web) {
        web.on("walk.set") { args in
            guard let started = args["startedAt"] as? Double else { return nil }
            // Ended from the Lock Screen a moment ago; the page hasn't caught up.
            if UserDefaults.standard.double(forKey: endedKey) == started { return nil }
            func date(_ k: String) -> Date? { (args[k] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) } }
            var state = WalkAttributes.ContentState(start: Date(timeIntervalSince1970: started / 1000), pee: date("pee"), poop: date("poop"), theme: ThemeBridge.now)
            for log in queue { mark(log, in: &state) }
            if let activity { await activity.update(ActivityContent(state: state, staleDate: nil)) }
            else if ActivityAuthorizationInfo().areActivitiesEnabled {
                _ = try Activity.request(attributes: WalkAttributes(name: args["name"] as? String ?? "your pup"), content: ActivityContent(state: state, staleDate: nil))
            }
            return nil
        }
        web.on("walk.end") { _ in await close(); return nil }
        web.on("phone.needsKey") { _ in Vault.string("key") == nil }
        web.on("phone.key") { args in
            guard let key = args["key"] as? String else { return nil }
            Vault.set("key", Data(key.utf8))
            Vault.note = nil
            WidgetCenter.shared.reloadAllTimelines()
            await send()
            return nil
        }
        web.on("phone.clear") { _ in
            Vault.set("key", nil)
            Vault.pup = nil
            Vault.note = nil
            queue = []
            await close()
            WidgetCenter.shared.reloadAllTimelines()
            return nil
        }
        WalkButtons.tap = { what in await tap(what) }
    }

    private static func mark(_ log: WatchLog, in state: inout WalkAttributes.ContentState) {
        guard log.at >= state.start else { return }
        if log.what == "pee" { state.pee = log.at }
        if log.what == "poop" { state.poop = log.at }
    }

    private static func tap(_ what: String) async {
        // The same button twice in a row is a double tap.
        if let last, last.what == what, -last.at.timeIntervalSinceNow < 8 { return }
        let log = WatchLog(what: what)
        last = (what, log.at)
        queue.append(log)
        if what == "walk-end" {
            if let start = activity?.content.state.start { UserDefaults.standard.set((start.timeIntervalSince1970 * 1000).rounded(), forKey: endedKey) }
            await close()
        } else if let activity {
            var state = activity.content.state
            mark(log, in: &state)
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        await send()
    }

    /// Sends what's waiting, in order. Anything that fails stays for next time.
    static func send() async {
        guard !sending, !queue.isEmpty else { return }
        sending = true
        let more = UIApplication.shared.beginBackgroundTask()
        var note: String?
        while let next = queue.first {
            do { _ = try await PupAPI.send(next) }
            catch PupError.refused {}
            catch PupError.noKey {
                Vault.set("key", nil) // the page makes a new one when it opens
                note = "Open pup+ to finish saving"
                break
            } catch {
                note = "Saves when you have signal"
                break
            }
            queue.removeAll { $0 == next }
        }
        if let activity, activity.content.state.note != note {
            var state = activity.content.state
            state.note = note
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        sending = false
        UIApplication.shared.endBackgroundTask(more)
    }

    /// A new look: draws the card again.
    static func restyle(_ theme: Theme) async {
        guard let activity else { return }
        var state = activity.content.state
        state.theme = theme
        await activity.update(ActivityContent(state: state, staleDate: nil))
    }

    private static func close() async {
        for a in Activity<WalkAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }
}
