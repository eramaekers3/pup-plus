import AppIntents
import SwiftUI
import WidgetKit

/// A button on the Home Screen widget. Logs straight to pup+'s server with this phone's key, without opening the app.
struct TapLog: AppIntent {
    static let title: LocalizedStringResource = "Log from the widget"
    static let isDiscoverable = false
    @Parameter(title: "What") var what: String
    init() {}
    init(_ what: String) { self.what = what }

    func perform() async throws -> some IntentResult {
        // The same button twice in a row is a double tap.
        let last = Vault.string("tapped")?.split(separator: " ")
        if let last, last.count == 2, last[0] == what, let at = Double(last[1]), Date().timeIntervalSince1970 - at < 6 { return .result() }
        Vault.set("tapped", Data("\(what) \(Date().timeIntervalSince1970)".utf8))
        do {
            _ = try await PupAPI.send(WatchLog(what: what))
            Vault.note = nil
        } catch {
            Vault.set("tapped", nil)
            if case PupError.noKey = error { Vault.note = "Open pup+ to connect" } else { Vault.note = "Didn’t save. Tap again" }
        }
        return .result()
    }
}

struct LogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "pup.log", provider: PupProvider()) { LogWidgetView(entry: $0) }
            .configurationDisplayName("Log")
            .description("Log pee, poop, meals, sleep and crate time with a tap.")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}

struct LogWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    let entry: PupEntry
    var body: some View {
        LogGrid(entry: entry, wide: family != .systemSmall, flat: mode != .fullColor)
            .containerBackground(Look.background, for: .widget)
    }
}

struct LogGrid: View {
    let entry: PupEntry
    let wide: Bool
    var flat = false

    var body: some View {
        let pup = entry.pup ?? Pup()
        VStack(spacing: wide ? 8 : 6) {
            HStack(spacing: 5) {
                Text(pup.name).font(.system(size: wide ? 16 : 14, weight: .bold, design: .rounded)).lineLimit(1).layoutPriority(1)
                Spacer(minLength: 2)
                Text(entry.note ?? Glance.next.line(entry))
                    .font(.system(size: wide ? 13 : 12, weight: .medium, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7)
                    .foregroundStyle(entry.note == nil ? AnyShapeStyle(.white.opacity(0.7)) : AnyShapeStyle(Act.pee.color))
            }
            .padding(.horizontal, 5)
            ForEach([Array(Act.allCases.prefix(3)), Array(Act.allCases.suffix(3))], id: \.first) { row in
                HStack(spacing: wide ? 8 : 6) {
                    ForEach(row) { act in
                        Button(intent: TapLog(act.log(pup))) {
                            ActTile(act: act, pup: pup, now: entry.date, icon: wide ? 25 : 23, text: 12, corner: wide ? 16 : 13, flat: flat)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(wide ? 13 : 10)
        .foregroundStyle(.white)
        .environment(\.colorScheme, .dark)
    }
}
