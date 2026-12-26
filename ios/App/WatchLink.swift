import Foundation
import WatchConnectivity

/// Gives the watch its own pup+ key, so it can log without the phone. The page makes the key once
/// you're signed in and the watch app is installed (src/lib/watch.js).
final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()
    private let sentKey = "watch.keySent"

    @MainActor func install(on web: Web) {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        session.delegate = self
        session.activate()

        web.on("watch.needsKey") { _ in
            for _ in 0..<20 where session.activationState != .activated { try? await Task.sleep(for: .milliseconds(150)) }
            return session.activationState == .activated && session.isWatchAppInstalled && !UserDefaults.standard.bool(forKey: self.sentKey)
        }
        web.on("watch.key") { args in
            guard let key = args["key"] as? String else { return nil }
            try self.tell(["key": key])
            UserDefaults.standard.set(true, forKey: self.sentKey)
            return nil
        }
        web.on("watch.clear") { _ in
            UserDefaults.standard.removeObject(forKey: self.sentKey)
            if session.activationState == .activated { try? self.tell(["key": ""]) }
            return nil
        }
    }

    /// The watch only keeps the newest message, so each one carries what the last one said too.
    private func tell(_ news: [String: Any]) throws {
        let session = WCSession.default
        var all = session.applicationContext.merging(news) { $1 }
        all["theme"] = Theme.saved.data
        try session.updateApplicationContext(all)
    }
    /// Sends your look over, if the watch doesn't have it yet.
    func tellLook() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isWatchAppInstalled,
              (session.applicationContext["theme"] as? Data).flatMap({ Theme($0) }) != Theme.saved else { return }
        try? tell([:])
    }

    // The watch's key stopped working: the page makes a new one next time it opens.
    func session(_ session: WCSession, didReceiveUserInfo info: [String: Any]) {
        if info["needKey"] as? Bool == true { UserDefaults.standard.removeObject(forKey: sentKey) }
    }
    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) { tellLook() }
    func sessionWatchStateDidChange(_ session: WCSession) { tellLook() }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) {
        // A different watch: it needs a key of its own.
        UserDefaults.standard.removeObject(forKey: sentKey)
        session.activate()
    }
}
