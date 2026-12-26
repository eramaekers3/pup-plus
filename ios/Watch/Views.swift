import SwiftUI

enum Look {
    static let tint = Color(red: 0.95, green: 0.72, blue: 0.5)
    static let key = Color(white: 0.17)
}

/// A plain rounded key, filled with `color` when it's the main one or switched on.
struct Key: ButtonStyle {
    var color: Color?
    var height: CGFloat = 40
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.body, design: .rounded).weight(.semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.75)
            .frame(maxWidth: .infinity, minHeight: height)
            .foregroundStyle(color == nil ? .white : Act.ink)
            .background(color ?? Look.key, in: Capsule())
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

/// Sinks a little under your finger.
struct Press: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed ? 0.93 : 1).animation(.spring(duration: 0.2), value: configuration.isPressed)
    }
}

struct Home: View {
    @EnvironmentObject private var store: Store
    @State private var page = 0

    var body: some View {
        if !store.hasKey {
            VStack(spacing: 8) {
                Image(systemName: "iphone").font(.title2).foregroundStyle(Look.tint)
                Text("Open pup+ on your iPhone to connect this watch.").multilineTextAlignment(.center)
            }
            .padding()
        } else {
            NavigationStack {
                TabView(selection: $page) {
                    Buttons().tag(0)
                    More().tag(1)
                }
                .tabViewStyle(.verticalPage)
                .navigationTitle(store.pup.name)
                .navigationBarTitleDisplayMode(.inline)
            }
            .sheet(item: $store.detail) { DetailView(detail: $0) }
            #if DEBUG
            .onAppear { if ProcessInfo.processInfo.environment["PLUS_DEMO"] == "more" { page = 1 } }
            #endif
        }
    }
}

/// Pee, poop, both, meal, sleep, crate. Each shows how long it's been.
struct Buttons: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        TimelineView(.periodic(from: .now, by: 20)) { time in
            VStack(spacing: 6) {
                row(Act.allCases.prefix(3), time.date)
                row(Act.allCases.suffix(3), time.date)
                footer(time.date)
            }
            .padding(.bottom, 12)
            .ignoresSafeArea(.container, edges: .bottom)
        }
    }

    private func row(_ acts: ArraySlice<Act>, _ now: Date) -> some View {
        HStack(spacing: 6) {
            ForEach(Array(acts)) { act in
                Button { store.log(act.log(store.pup)) } label: { ActTile(act: act, pup: store.pup, now: now, icon: 30, text: 14, corner: 19) }.buttonStyle(Press())
            }
        }
    }

    @ViewBuilder private func footer(_ now: Date) -> some View {
        if let start = store.pup.walk {
            Button { store.log("walk-end") } label: {
                HStack(spacing: 5) {
                    Image("walk").resizable().scaledToFit().frame(width: 18, height: 18)
                    Text(timerInterval: start...start.addingTimeInterval(86400), countsDown: false).monospacedDigit().fixedSize()
                    Text("End")
                }
            }
            .buttonStyle(Key(color: Act.meal.color, height: 30))
            .accessibilityLabel("End walk")
        } else {
            Text(store.waiting > 1 ? "\(store.waiting) waiting for signal" : Glance.next.line(PupEntry(date: now, pup: store.pup)))
                .font(.system(.footnote, design: .rounded).weight(.medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

/// One turn of the crown down: the things you log less.
struct More: View {
    @EnvironmentObject private var store: Store
    @State private var bad = false

    var body: some View {
        VStack(spacing: 6) {
            if store.pup.walk == nil { wide("walk", "Start walk", Act.meal.color) { store.log("walk-start") } }
            else { wide("walk", "End walk", Act.meal.color) { store.log("walk-end") } }
            wide("alert", "Bad", Act.both.color) { bad = true }
        }
        .sheet(isPresented: $bad) { BadList() }
    }

    private func wide(_ icon: String, _ name: String, _ color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(icon).resizable().scaledToFit().frame(width: 26, height: 26).foregroundStyle(color)
                Text(name).font(.system(.title3, design: .rounded).weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(color.opacity(0.17), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(Press())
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
    @State private var undone = false

    private var at: Date { detail.log.at.addingTimeInterval(-back.rounded() * 60) }

    var body: some View {
        let look = detail.look
        VStack(spacing: 6) {
            HStack(spacing: 7) {
                Image(look.icon).resizable().scaledToFit().frame(width: 24, height: 24).foregroundStyle(look.color)
                Text(look.name).font(.system(.headline, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7)
            }
            HStack(spacing: 4) {
                step("minus", "5 minutes earlier") { back = min(720, back + 5) }
                VStack(spacing: 0) {
                    Text(at, style: .time).font(.system(.title3, design: .rounded).weight(.bold)).minimumScaleFactor(0.7).lineLimit(1)
                    Text(back < 0.5 ? "now" : "\(Int(back.rounded())) min ago").font(.caption2).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity)
                step("plus", "5 minutes later") { back = max(0, back - 5) }
            }
            .padding(5)
            .background(look.color.opacity(0.15), in: Capsule())
            .focusable()
            .digitalCrownRotation($back, from: 0, through: 720, by: 1, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                Button {
                    undone = true
                    store.undo(detail)
                    dismiss()
                } label: { Image(systemName: "arrow.uturn.backward") }
                    .buttonStyle(Key())
                    .frame(maxWidth: detail.canSignal ? 54 : .infinity)
                    .accessibilityLabel("Undo")
                if detail.canSignal {
                    Button { signaled.toggle() } label: { Label("Signaled", systemImage: signaled ? "bell.fill" : "bell").labelStyle(Tight()) }
                        .buttonStyle(Key(color: signaled ? look.color : nil))
                        .accessibilityAddTraits(signaled ? .isSelected : [])
                }
            }
        }
        // Closing it any way keeps what you changed.
        .onDisappear { if !undone, signaled || back >= 0.5 { store.edit(detail, at: at, signaled: signaled) } }
    }

    private func step(_ icon: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).font(.body.weight(.bold)).frame(width: 36, height: 36).background(.white.opacity(0.14), in: Circle()) }
            .buttonStyle(Press())
            .accessibilityLabel(name)
    }
}

private struct Tight: LabelStyle {
    func makeBody(configuration: Configuration) -> some View { HStack(spacing: 5) { configuration.icon; configuration.title } }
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
                    store.log(what)
                }
            } label: {
                Label { Text(name) } icon: { Image(icon).resizable().scaledToFit().frame(width: 22, height: 22).foregroundStyle(Act.label(for: what).color) }
            }
        }
    }
}
