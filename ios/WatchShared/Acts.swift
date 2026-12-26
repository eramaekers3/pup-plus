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
    /// The app's color for it (--k-… in src/looks.css). A meal takes your own color, like on the Today page.
    func color(_ paint: Paint) -> RGB {
        switch self {
        case .pee, .both: RGB(paint.dark ? 0xffd35c : 0xf5bd2e)
        case .poop: RGB(paint.dark ? 0xc98150 : 0x9c6238)
        case .meal: paint.accent
        case .sleep: Self.asleep
        case .crate: RGB(0xe8b98c)
        }
    }
    /// The same as a thin icon, which needs to be darker on a light page.
    func icon(_ paint: Paint) -> Color { Self.icon(color(paint), paint) }
    static func icon(_ c: RGB, _ paint: Paint) -> Color { paint.dark ? c.color : c.mix(0.78, RGB(0x4a3000)).color }

    static let asleep = RGB(0xa9b4ff), walk = RGB(0x7fdca0), bad = RGB(0xff8f7a)
    static let ink = RGB(0x1d1a14).color

    static func label(for what: String, _ paint: Paint) -> (name: String, icon: String, color: RGB) {
        switch what {
        case "sleep": ("Asleep", "moon", asleep)
        case "wake": ("Awake", "sun", asleep)
        case "crate-in": ("In the crate", "crate", Act.crate.color(paint))
        case "crate-out": ("Out of the crate", "crate", Act.crate.color(paint))
        case "both": ("Pee + poop", "both", Act.both.color(paint))
        case "meal": ("Meal", "bowl", Act.meal.color(paint))
        case "poop": ("Poop", "poop", Act.poop.color(paint))
        case "pee-in": ("Pee inside", "drop", Act.pee.color(paint))
        case "poop-in": ("Poop inside", "poop", Act.poop.color(paint))
        case "walk-start": ("Walk", "walk", walk)
        case "walk-end": ("Walk ended", "walk", walk)
        case "pee": ("Pee", "drop", Act.pee.color(paint))
        default: (what.capitalized, "alert", bad)
        }
    }
}

/// An icon in its own color. Pee + poop keeps both.
struct ActIcon: View {
    @Environment(\.paint) private var paint
    let name: String
    /// Nil inherits the color around it.
    let color: RGB?
    let size: CGFloat
    var body: some View {
        if name == "both", color != nil {
            ZStack {
                one("both-pee").foregroundStyle(Act.pee.icon(paint))
                one("both-poop").foregroundStyle(Act.poop.icon(paint))
            }
        } else if let color { one(name).foregroundStyle(Act.icon(color, paint)) } else { one(name) }
    }
    private func one(_ n: String) -> some View { Image(n).resizable().scaledToFit().frame(width: size, height: size) }
}

/// One button: its icon, and how long it's been. Filled in while he's asleep or in the crate.
struct ActTile: View {
    @Environment(\.paint) private var paint
    let act: Act
    let pup: Pup
    var now = Date()
    var icon: CGFloat = 27
    var text: CGFloat = 13
    var corner: CGFloat = 17
    /// Tinted widgets and watch faces lose their colors, so a filled tile would hide its icon.
    var flat = false

    var body: some View {
        let on = act.on(pup), fill = on && !flat, c = act.color(paint)
        VStack(spacing: 1) {
            ActIcon(name: act.icon(pup), color: fill || flat ? nil : c, size: icon)
            // Its name when there's nothing to count, so the icons stay level.
            Text(act.since(pup).map { PupAPI.ago($0, at: now) } ?? act.name(pup))
                .font(paint.body(text, strong: true))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
        }
        .padding(.horizontal, 3)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .foregroundStyle(fill ? Act.ink : paint.ink.color)
        .background(fill ? c.color : flat ? .white.opacity(on ? 0.4 : 0.16) : paint.button, in: RoundedRectangle(cornerRadius: paint.corner(corner), style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(act.name(pup))
        .accessibilityValue(act.since(pup).map { PupAPI.ago($0, at: now) } ?? "")
    }
}
