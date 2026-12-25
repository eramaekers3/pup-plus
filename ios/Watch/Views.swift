import SwiftUI

enum Look {
    static let tint = Color(red: 0.95, green: 0.72, blue: 0.5)
    static let onTint = Color(red: 0.11, green: 0.08, blue: 0.03)
    static let key = Color(white: 0.18)
}

/// A button that's just an icon. VoiceOver still says its name.
struct IconKey: View {
    let icon: String
    let name: String
    var main = false
    var height: CGFloat = 54
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(icon).resizable().scaledToFit().frame(width: height * 0.6, height: height * 0.6)
        }
        .buttonStyle(Key(main: main, height: height))
        .accessibilityLabel(name)
    }
}

struct Key: ButtonStyle {
    var main = false
    var height: CGFloat = 44
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.body, design: .rounded).weight(.semibold))
            .lineLimit(1)
            .frame(maxWidth: .infinity, minHeight: height)
            .foregroundStyle(main ? Look.onTint : .white)
            .background(main ? Look.tint : Look.key, in: RoundedRectangle(cornerRadius: min(20, height / 2), style: .continuous))
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

struct Home: View {
    @EnvironmentObject private var store: Store
    @State private var bad = false

    var body: some View {
        if !store.hasKey {
            VStack(spacing: 8) {
                Image(systemName: "iphone").font(.title2).foregroundStyle(Look.tint)
                Text("Open pup+ on your iPhone to connect this watch.").multilineTextAlignment(.center)
            }
            .padding()
        } else {
            ScrollView {
                VStack(spacing: 6) {
                    if let start = store.pup.walk { walk(since: start) } else { quick }
                    if store.waiting > 1 { Text("\(store.waiting) waiting for signal").font(.footnote).foregroundStyle(.secondary) }
                }
            }
            .sheet(isPresented: $bad) { BadList() }
            .sheet(item: $store.detail) { DetailView(detail: $0) }
        }
    }

    private var quick: some View {
        Group {
            Ago(word: "Pee", date: store.pup.pee)
            HStack(spacing: 6) {
                IconKey(icon: "drop", name: "Pee", main: true) { store.log("pee", "Pee", icon: "drop") }
                IconKey(icon: "poop", name: "Poop", main: true) { store.log("poop", "Poop", icon: "poop") }
            }
            HStack(spacing: 6) {
                IconKey(icon: "bowl", name: "Meal") { store.log("meal", "Meal", icon: "bowl") }
                IconKey(icon: "walk", name: "Start walk") { store.log("walk-start", "Walk", icon: "walk") }
                IconKey(icon: "alert", name: "Bad") { bad = true }
            }
            Ago(word: "Poop", date: store.pup.poop).font(.footnote)
            Ago(word: "Meal", date: store.pup.meal).font(.footnote)
        }
    }

    private func walk(since start: Date) -> some View {
        Group {
            Text(timerInterval: start...start.addingTimeInterval(86400), countsDown: false)
                .font(.system(size: 44, weight: .bold, design: .rounded))
                .monospacedDigit()
                .minimumScaleFactor(0.6)
                .lineLimit(1)
                .multilineTextAlignment(.center)
                .foregroundStyle(Look.tint)
            HStack(spacing: 6) {
                IconKey(icon: "drop", name: "Pee") { store.log("pee", "Pee", icon: "drop") }
                IconKey(icon: "poop", name: "Poop") { store.log("poop", "Poop", icon: "poop") }
            }
            Button("End walk") { store.log("walk-end", "Walk", icon: "walk") }.buttonStyle(Key(main: true))
        }
    }
}

/// After a tap: it's already saved. Here you can say he signaled, change the time, or take it back.
struct DetailView: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    let detail: Detail
    @State private var signaled = false
    /// How many minutes ago it happened. The Digital Crown turns it.
    @State private var back = 0.0

    private var at: Date { detail.log.at.addingTimeInterval(-back.rounded() * 60) }

    var body: some View {
        ScrollView {
            VStack(spacing: 5) {
                HStack(spacing: 6) {
                    Image(detail.icon).resizable().scaledToFit().frame(width: 22, height: 22).foregroundStyle(Look.tint)
                    Text(detail.label).font(.headline)
                }
                HStack(spacing: 6) {
                    Button { back = min(720, back + 5) } label: { Image(systemName: "minus") }.buttonStyle(Key()).accessibilityLabel("5 minutes earlier").frame(width: 44)
                    VStack(spacing: 0) {
                        Text(at, style: .time).font(.system(.title3, design: .rounded).weight(.semibold)).minimumScaleFactor(0.7).lineLimit(1)
                        Text(back < 0.5 ? "now" : "\(Int(back.rounded())) min ago").font(.caption2).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                    Button { back = max(0, back - 5) } label: { Image(systemName: "plus") }.buttonStyle(Key()).accessibilityLabel("5 minutes later").frame(width: 44)
                }
                .focusable()
                .digitalCrownRotation($back, from: 0, through: 720, by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
                if detail.canSignal {
                    Button { signaled.toggle() } label: { Label("Signaled", systemImage: signaled ? "bell.fill" : "bell") }
                        .buttonStyle(Key(main: signaled, height: 38))
                        .accessibilityAddTraits(signaled ? .isSelected : [])
                }
                Button("Undo") {
                    signaled = false
                    back = 0
                    undone = true
                    store.undo(detail)
                    dismiss()
                }
                .buttonStyle(Key(height: 38))
            }
        }
        // Closing it any way keeps what you changed.
        .onDisappear { if !undone, signaled || back >= 0.5 { store.edit(detail, at: at, signaled: signaled) } }
    }
    @State private var undone = false
}

struct Ago: View {
    let word: String
    let date: Date?
    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { now in
            if let date {
                let text = PupAPI.ago(date, at: now.date)
                Text("\(word) ").foregroundStyle(.secondary) + Text(text).foregroundStyle(Look.tint).bold() + Text(text == "now" ? "" : " ago").foregroundStyle(.secondary)
            }
        }
    }
}

struct BadList: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    // The same choices as the phone's Bad button. Nine look-alike icons would be a guessing game, so these keep their names.
    private let options = [("pee-in", "Pee inside", "drop"), ("poop-in", "Poop inside", "poop"), ("barking", "Barking", "alert"), ("biting", "Biting", "alert"), ("chewing", "Chewing", "alert"), ("whining", "Whining", "alert"), ("jumping", "Jumping up", "alert"), ("pulling", "Leash pulling", "walk"), ("other", "Other", "alert")]

    var body: some View {
        List(options, id: \.0) { what, name, icon in
            Button {
                dismiss()
                // Let this sheet go before the details open.
                Task {
                    try? await Task.sleep(for: .milliseconds(450))
                    store.log(what, name, icon: icon)
                }
            } label: {
                Label { Text(name) } icon: { Image(icon).resizable().scaledToFit().frame(width: 22, height: 22).foregroundStyle(Look.tint) }
            }
        }
    }
}
