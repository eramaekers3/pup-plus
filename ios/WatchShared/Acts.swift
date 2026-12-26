import SwiftUI

/// The six things you log, in the order they're shown everywhere: on the watch, its face and the phone's widgets.
enum Act: String, CaseIterable, Identifiable {
    case pee, poop, both, meal, sleep, crate
    var id: String { rawValue }

    /// Asleep, or in the crate.
    func on(_ pup: Pup) -> Bool { self == .sleep ? pup.sleep != nil : self == .crate ? pup.crate != nil : false }

    /// What a tap logs. Sleep and crate switch back and forth.
    func log(_ pup: Pup) -> String {
        switch self {
        case .sleep: on(pup) ? "wake" : "sleep"
        case .crate: on(pup) ? "crate-out" : "crate-in"
        default: rawValue
        }
    }
    /// The button's name for VoiceOver, and under the icon where there's room.
    func name(_ pup: Pup) -> String {
        switch self {
        case .sleep: on(pup) ? "Asleep" : "Awake"
        case .crate: "Crate"
        case .both: "Both"
        default: rawValue.capitalized
        }
    }
    func icon(_ pup: Pup) -> String {
        switch self {
        case .pee: "drop"
        case .poop, .both, .crate: rawValue
        case .meal: "bowl"
        case .sleep: on(pup) ? "moon" : "sun"
        }
    }
    /// The time the button counts from: the last one, or how long he's been that way.
    func since(_ pup: Pup) -> Date? {
        switch self {
        case .pee: pup.pee
        case .poop: pup.poop
        case .both: nil
        case .meal: pup.meal
        case .sleep: pup.sleep ?? pup.woke
        case .crate: pup.crate
        }
    }
    var color: Color {
        switch self {
        case .pee: Color(red: 1, green: 0.84, blue: 0.42)
        case .poop: Color(red: 0.90, green: 0.66, blue: 0.47)
        case .both: Color(red: 1, green: 0.62, blue: 0.52)
        case .meal: Color(red: 0.56, green: 0.86, blue: 0.62)
        case .sleep: Color(red: 0.68, green: 0.72, blue: 1)
        case .crate: Color(red: 0.49, green: 0.85, blue: 0.83)
        }
    }
    static let ink = Color(red: 0.09, green: 0.08, blue: 0.07)

    static func label(for what: String) -> (name: String, icon: String, color: Color) {
        switch what {
        case "sleep": ("Asleep", "moon", Act.sleep.color)
        case "wake": ("Awake", "sun", Act.sleep.color)
        case "crate-in": ("In the crate", "crate", Act.crate.color)
        case "crate-out": ("Out of the crate", "crate", Act.crate.color)
        case "both": ("Pee + poop", "both", Act.both.color)
        case "meal": ("Meal", "bowl", Act.meal.color)
        case "poop": ("Poop", "poop", Act.poop.color)
        case "pee-in": ("Pee inside", "drop", Act.pee.color)
        case "poop-in": ("Poop inside", "poop", Act.poop.color)
        case "walk-start": ("Walk", "walk", Act.meal.color)
        case "walk-end": ("Walk ended", "walk", Act.meal.color)
        case "pee": ("Pee", "drop", Act.pee.color)
        default: (what.capitalized, "alert", Act.both.color)
        }
    }
}

/// One button: its icon, and how long it's been. Filled in while he's asleep or in the crate.
struct ActTile: View {
    let act: Act
    let pup: Pup
    var now = Date()
    var icon: CGFloat = 27
    var text: CGFloat = 13
    var corner: CGFloat = 17
    /// Shows the name too, where there's room.
    var named = false
    /// Tinted widgets and watch faces lose their colors, so a filled tile would hide its icon.
    var flat = false

    var body: some View {
        let on = act.on(pup), fill = on && !flat
        VStack(spacing: named ? 2 : 1) {
            Image(act.icon(pup)).resizable().scaledToFit().frame(width: icon, height: icon)
            if named { Text(act.name(pup)).font(.system(size: text, weight: .semibold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7) }
            // Its name when there's nothing to count, so the icons stay level.
            Text(act.since(pup).map { PupAPI.ago($0, at: now) } ?? (named ? " " : act.name(pup)))
                .font(.system(size: named ? text - 1 : text, weight: named ? .medium : .semibold, design: .rounded))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
                .opacity(fill ? 0.85 : 0.9)
                .foregroundStyle(fill ? Act.ink : .white)
        }
        .padding(.horizontal, 3)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(fill ? Act.ink : flat ? .white : act.color)
        .background(act.color.opacity(fill ? 1 : on ? 0.42 : 0.17), in: RoundedRectangle(cornerRadius: corner, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(act.name(pup))
        .accessibilityValue(act.since(pup).map { PupAPI.ago($0, at: now) } ?? "")
    }
}
