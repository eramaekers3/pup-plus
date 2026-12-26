import Foundation
import Security

/// The latest times, as the server knows them.
struct Pup: Codable, Equatable {
    var name = "Pup"
    var pee: Date?
    var poop: Date?
    var meal: Date?
    /// When the walk going on right now started.
    var walk: Date?
    /// Asleep or in the crate since then, if he is right now.
    var sleep: Date?
    var crate: Date?
    /// When he last woke up.
    var woke: Date?
    /// When he'll likely need to go out next.
    var due: Date?

    /// What a log changes, shown before the server answers.
    mutating func apply(_ what: String, at: Date) {
        switch what {
        case "pee", "pee-in": pee = at; due = nil
        case "poop", "poop-in": poop = at
        case "both": pee = at; poop = at; due = nil
        case "meal": meal = at
        case "walk-start": walk = at
        case "walk-end": walk = nil
        case "sleep": sleep = at
        case "wake": sleep = nil; woke = at
        case "crate-in": crate = at
        case "crate-out": crate = nil
        default: break
        }
    }
}

struct WatchLog: Codable, Identifiable, Equatable {
    var id = UUID()
    var what: String
    var at = Date()
    var signaled: Bool?
}

enum PupError: Error { case noKey, refused, offline }

/// Talks to pup+'s /api/watch with this watch's own key.
enum PupAPI {
    static let url = URL(string: "https://pup-plus.vercel.app/api/watch")!

    static func send(_ log: WatchLog? = nil) async throws -> Pup {
        guard let key = Vault.string("key") else { throw PupError.noKey }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = [:]
        if let log {
            var sent: [String: Any] = ["id": log.id.uuidString.lowercased(), "what": log.what, "at": log.at.timeIntervalSince1970 * 1000]
            if let signaled = log.signaled { sent["signaled"] = signaled }
            body["log"] = sent
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        guard let (data, response) = try? await URLSession.shared.data(for: request), let status = (response as? HTTPURLResponse)?.statusCode, status < 500 else { throw PupError.offline }
        if status == 401 { throw PupError.noKey }
        guard status == 200, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw PupError.refused }
        func date(_ k: String) -> Date? { (json[k] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) } }
        let pup = Pup(name: json["pup"] as? String ?? "Pup", pee: date("pee"), poop: date("poop"), meal: date("meal"), walk: date("walk"), sleep: date("sleep"), crate: date("crate"), woke: date("woke"), due: date("due"))
        Vault.pup = pup
        return pup
    }

    /// "1h 12m", "45m", "now"
    static func ago(_ date: Date, at now: Date = Date()) -> String {
        let m = max(0, Int(now.timeIntervalSince(date) / 60))
        if m < 1 { return "now" }
        if m < 60 { return "\(m)m" }
        return m >= 1440 ? "\(m / 1440)d" : m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h \(m % 60)m"
    }
}

/// The key and the latest times, in the Keychain so the watch face can read them too.
enum Vault {
    private static let group = Bundle.main.object(forInfoDictionaryKey: "KeychainGroup") as? String

    private static func query(_ name: String, shared: Bool) -> [CFString: Any] {
        var q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "pup-watch", kSecAttrAccount: name]
        if shared, let group { q[kSecAttrAccessGroup] = group }
        return q
    }
    static func data(_ name: String) -> Data? {
        for shared in [true, false] {
            var q = query(name, shared: shared)
            q[kSecReturnData] = true
            var out: CFTypeRef?
            if SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess { return out as? Data }
        }
        return nil
    }
    static func set(_ name: String, _ data: Data?) {
        for shared in [true, false] { SecItemDelete(query(name, shared: shared) as CFDictionary) }
        guard let data else { return }
        // Without a signature (a simulator) there's no shared space; use the app's own.
        for shared in [true, false] {
            var q = query(name, shared: shared)
            q[kSecValueData] = data
            q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            if SecItemAdd(q as CFDictionary, nil) == errSecSuccess { return }
        }
    }
    static func string(_ name: String) -> String? { data(name).flatMap { String(data: $0, encoding: .utf8) } }
    /// Something to tell you on the widgets, like a tap that didn't save.
    static var note: String? {
        get { string("note") }
        set { set("note", newValue.map { Data($0.utf8) }) }
    }
    /// A key saved before there were widgets is only the app's. Puts it where they can read it.
    static func share() {
        var q = query("key", shared: true)
        q[kSecReturnData] = true
        guard group != nil, SecItemCopyMatching(q as CFDictionary, nil) != errSecSuccess, let key = data("key") else { return }
        set("key", key)
    }
    static var pup: Pup? {
        get { data("pup").flatMap { try? JSONDecoder().decode(Pup.self, from: $0) } }
        set { set("pup", newValue.flatMap { try? JSONEncoder().encode($0) }) }
    }
}
