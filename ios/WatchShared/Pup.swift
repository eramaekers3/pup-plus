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
        let pup = Pup(name: json["pup"] as? String ?? "Pup", pee: date("pee"), poop: date("poop"), meal: date("meal"), walk: date("walk"))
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
    static var pup: Pup? {
        get { data("pup").flatMap { try? JSONDecoder().decode(Pup.self, from: $0) } }
        set { set("pup", newValue.flatMap { try? JSONEncoder().encode($0) }) }
    }
}
