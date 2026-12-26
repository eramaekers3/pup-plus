import SwiftUI
import WidgetKit

/// The small ones: watch face complications, and the iPhone's Lock Screen.
struct PupEntry: TimelineEntry {
    var date: Date
    var pup: Pup?
    var note: String?

    static let sample = Pup(name: "Remi", pee: Date(timeIntervalSinceNow: -2880), poop: Date(timeIntervalSinceNow: -11000), meal: Date(timeIntervalSinceNow: -6000), woke: Date(timeIntervalSinceNow: -4000), due: Date(timeIntervalSinceNow: 1500))
}

struct PupProvider: TimelineProvider {
    func placeholder(in context: Context) -> PupEntry { PupEntry(date: .now, pup: PupEntry.sample) }
    func getSnapshot(in context: Context, completion: @escaping (PupEntry) -> Void) {
        completion(PupEntry(date: .now, pup: Vault.pup ?? (context.isPreview ? PupEntry.sample : nil), note: context.isPreview ? nil : Vault.note))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PupEntry>) -> Void) {
        Task {
            // Picks up what the other person logged. No signal: keep counting from what we have.
            let pup = (try? await PupAPI.send()) ?? Vault.pup
            let note = Vault.string("key") == nil ? "Open pup+ to connect" : Vault.note
            let start = Date()
            let entries = (0..<40).map { PupEntry(date: start.addingTimeInterval(Double($0) * 180), pup: pup, note: note) }
            completion(Timeline(entries: entries, policy: .after(start.addingTimeInterval(1200))))
        }
    }
}

/// One thing at a glance.
enum Glance: String, CaseIterable {
    case next, pee, poop, meal, sleep, crate

    var title: String {
        switch self {
        case .next: "Next potty"
        case .pee: "Last pee"
        case .poop: "Last poop"
        case .meal: "Last meal"
        case .sleep: "Asleep or awake"
        case .crate: "Crate"
        }
    }
    var about: String {
        switch self {
        case .next: "Fills up as he gets close to needing out."
        case .sleep: "How long he’s been asleep, or up."
        case .crate: "How long he’s been in the crate."
        default: "How long it’s been."
        }
    }
    var act: Act { self == .next ? .pee : Act(rawValue: rawValue) ?? .pee }

    func value(_ e: PupEntry) -> String {
        guard let pup = e.pup else { return "–" }
        if self == .next {
            guard let due = pup.due else { return pup.pee.map { PupAPI.ago($0, at: e.date) } ?? "–" }
            return due <= e.date ? "now" : PupAPI.ago(e.date, at: due.addingTimeInterval(59))
        }
        if self == .crate, pup.crate == nil { return "out" }
        return act.since(pup).map { PupAPI.ago($0, at: e.date) } ?? "–"
    }
    func line(_ e: PupEntry) -> String {
        let v = value(e), ago = v == "now" || v == "–" ? v : "\(v) ago"
        switch self {
        case .next: return e.pup?.due == nil ? "Pee \(ago)" : v == "now" ? "Potty time" : "Potty in \(v)"
        case .sleep: return "\(e.pup?.sleep == nil ? "Awake" : "Asleep") \(v)"
        case .crate: return v == "out" ? "Out of the crate" : "In crate \(v)"
        default: return "\(act.rawValue.capitalized) \(ago)"
        }
    }
    /// From the last pee to when he'll need to go again.
    func progress(_ e: PupEntry) -> Double? {
        guard self == .next, let pee = e.pup?.pee, let due = e.pup?.due, due > pee else { return nil }
        return min(1, max(0, e.date.timeIntervalSince(pee) / due.timeIntervalSince(pee)))
    }
}

struct GlanceFace: View {
    @Environment(\.paint) private var paint
    let what: Glance
    let entry: PupEntry
    let family: WidgetFamily

    var body: some View {
        let icon = Image(what.act.icon(entry.pup ?? Pup()))
        switch family {
        case .accessoryInline: Text(what.line(entry))
        #if os(watchOS)
        case .accessoryCorner:
            icon.resizable().scaledToFit().padding(3).foregroundStyle(what.act.color(paint).color).widgetAccentable().widgetLabel {
                if let p = what.progress(entry) { Gauge(value: p) { Text("Potty") } currentValueLabel: { Text(what.value(entry)) } minimumValueLabel: { Text("") } maximumValueLabel: { Text(what.value(entry)) }.tint(what.act.color(paint).color) }
                else { Text(what.line(entry)) }
            }
        #endif
        default:
            if let p = what.progress(entry) {
                Gauge(value: p) { icon.resizable().scaledToFit().frame(width: 13, height: 13) } currentValueLabel: { number }
                    .gaugeStyle(.accessoryCircular).tint(what.act.color(paint).color).widgetAccentable()
            } else {
                ZStack {
                    AccessoryWidgetBackground()
                    VStack(spacing: 0) {
                        icon.resizable().scaledToFit().frame(width: 17, height: 17).foregroundStyle(what.act.color(paint).color).widgetAccentable()
                        number
                    }
                    .padding(4)
                }
            }
        }
    }
    private var number: some View {
        Text(what.value(entry)).font(paint.body(14, strong: true)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1)
    }
}

/// Everything in one wide one.
struct OverviewFace: View {
    @Environment(\.paint) private var paint
    let entry: PupEntry

    var body: some View {
        let pup = entry.pup ?? Pup()
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Text(pup.name).font(paint.title(17)).lineLimit(1).widgetAccentable()
                Spacer(minLength: 2)
                Text(pup.crate != nil ? Glance.crate.line(entry) : pup.sleep != nil ? Glance.sleep.line(entry) : Glance.next.line(entry))
                    .font(paint.body(12)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
            }
            HStack(spacing: 6) {
                ForEach([Glance.pee, .poop, .meal], id: \.self) { g in
                    HStack(spacing: 2) {
                        Image(g.act.icon(pup)).resizable().scaledToFit().frame(width: 15, height: 15).foregroundStyle(g.act.color(paint).color)
                        Text(g.value(entry).replacingOccurrences(of: " ", with: "")).font(paint.body(14, strong: true)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - The widgets themselves

private struct FaceView: View {
    @Environment(\.widgetFamily) private var family
    let what: Glance
    let entry: PupEntry
    var body: some View { GlanceFace(what: what, entry: entry, family: family).themed(.saved, .dark).containerBackground(.clear, for: .widget) }
}

private func glance(_ what: Glance, kind: String? = nil) -> some WidgetConfiguration {
    #if os(watchOS)
    let families: [WidgetFamily] = [.accessoryCircular, .accessoryCorner, .accessoryInline]
    #else
    let families: [WidgetFamily] = [.accessoryCircular, .accessoryInline]
    #endif
    return StaticConfiguration(kind: kind ?? "pup.\(what.rawValue)", provider: PupProvider()) { FaceView(what: what, entry: $0) }
        .configurationDisplayName(what.title)
        .description(what.about)
        .supportedFamilies(families)
}

struct NextPotty: Widget { var body: some WidgetConfiguration { glance(.next, kind: "pup.next") } }
struct LastPee: Widget { var body: some WidgetConfiguration { glance(.pee, kind: "pup.last") } } // the name it's had since the first version
struct LastPoop: Widget { var body: some WidgetConfiguration { glance(.poop, kind: "pup.lastpoop") } }
struct LastMeal: Widget { var body: some WidgetConfiguration { glance(.meal, kind: "pup.lastmeal") } }
struct SleepFace: Widget { var body: some WidgetConfiguration { glance(.sleep) } }
struct CrateFace: Widget { var body: some WidgetConfiguration { glance(.crate) } }
struct Overview: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "pup.overview", provider: PupProvider()) { OverviewFace(entry: $0).themed(.saved, .dark).containerBackground(.clear, for: .widget) }
            .configurationDisplayName("All at once")
            .description("Pee, poop and meal times, and what’s next.")
            .supportedFamilies([.accessoryRectangular])
    }
}

#if DEBUG
/// For a picture of them in a build's log.
struct FacesPreview: View {
    var body: some View {
        let e = PupEntry(date: .now, pup: PupEntry.sample)
        ScrollView {
            VStack(spacing: 8) {
                OverviewFace(entry: e).padding(8).background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 8) {
                    ForEach(Glance.allCases, id: \.self) { GlanceFace(what: $0, entry: e, family: .accessoryCircular).frame(width: 48, height: 48).clipShape(Circle()) }
                }
            }
        }
    }
}
#endif
