import SwiftUI
import WidgetKit

@main
struct WatchWidgets: WidgetBundle {
    var body: some Widget { LastPee() }
}

/// How long it's been, on your watch face and in the Smart Stack.
struct LastPee: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "pup.last", provider: Provider()) { entry in
            Face(entry: entry).containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Last pee")
        .description("How long since the last pee, and the last meal.")
        .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryInline, .accessoryRectangular])
    }
}

struct Entry: TimelineEntry {
    var date: Date
    var pup: Pup?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, pup: Pup(name: "Pup", pee: Date(timeIntervalSinceNow: -4320), meal: Date(timeIntervalSinceNow: -7200))) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(context.isPreview ? placeholder(in: context) : Entry(date: .now, pup: Vault.pup)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            // Picks up what the other person logged. No signal: keep counting from what we have.
            let pup = (try? await PupAPI.send()) ?? Vault.pup
            let entries = (0..<24).map { Entry(date: Date(timeIntervalSinceNow: Double($0) * 300), pup: pup) }
            completion(Timeline(entries: entries, policy: .after(Date(timeIntervalSinceNow: 1800))))
        }
    }
}

struct Face: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry
    private func ago(_ d: Date?) -> String { d.map { PupAPI.ago($0, at: entry.date) } ?? "–" }

    var body: some View {
        switch family {
        case .accessoryInline: Text("Pee \(ago(entry.pup?.pee))")
        case .accessoryCorner:
            Image(systemName: "pawprint.fill").font(.title2).widgetLabel("Pee \(ago(entry.pup?.pee))")
        case .accessoryRectangular:
            VStack(alignment: .leading) {
                Text(entry.pup?.name ?? "pup+").font(.headline).widgetAccentable()
                Text("Pee \(ago(entry.pup?.pee))")
                Text("Meal \(ago(entry.pup?.meal))").foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(spacing: 0) {
                Image(systemName: "drop.fill").font(.caption2).widgetAccentable()
                Text(ago(entry.pup?.pee)).font(.system(.body, design: .rounded).weight(.semibold)).minimumScaleFactor(0.5).lineLimit(1)
            }
            .padding(2)
        }
    }
}
