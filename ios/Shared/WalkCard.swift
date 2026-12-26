import AppIntents
import SwiftUI

enum Look {
    static let tint = Color(red: 0.95, green: 0.72, blue: 0.5)
    static let onTint = Color(red: 0.08, green: 0.08, blue: 0.1)
    static let background = Color(red: 0.114, green: 0.114, blue: 0.106)
}

/// The walk you're on, with one-tap logging. On the Lock Screen and with the Dynamic Island held open.
struct WalkCard: View {
    let name: String
    let state: WalkAttributes.ContentState

    /// "2:31": no AM or PM, so both fit.
    private func clock(_ d: Date) -> String {
        let t = Calendar.current.dateComponents([.hour, .minute], from: d)
        let h = (t.hour ?? 0) % 12
        return String(format: "%d:%02d", h == 0 ? 12 : h, t.minute ?? 0)
    }

    var body: some View {
        VStack(spacing: 13) {
            HStack(spacing: 13) {
                Image(systemName: "pawprint.fill").font(.title2).foregroundStyle(Look.tint)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Walking \(name)").font(.headline).lineLimit(1)
                    Group {
                        if let note = state.note { Text(note) }
                        else if let pee = state.pee, let poop = state.poop { Text("Pee \(clock(pee)) · Poop \(clock(poop))") }
                        else if let pee = state.pee { Text("Pee at \(clock(pee))") }
                        else if let poop = state.poop { Text("Poop at \(clock(poop))") }
                        else { Text("Started \(clock(state.start))") }
                    }
                    .font(.subheadline).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.65)
                }
                Spacer(minLength: 6)
                WalkClock(start: state.start).font(.system(size: 34, weight: .bold, design: .rounded)).minimumScaleFactor(0.6).frame(maxWidth: 108, alignment: .trailing)
            }
            HStack(spacing: 8) {
                Button(intent: WalkTap("pee")) { Text("Pee") }.buttonStyle(CardButton())
                Button(intent: WalkTap("poop")) { Text("Poop") }.buttonStyle(CardButton())
                Button(intent: WalkTap("walk-end")) { Text("End walk") }.buttonStyle(CardButton(main: true))
            }
        }
    }
}

struct WalkClock: View {
    let start: Date
    var body: some View {
        Text(timerInterval: start...start.addingTimeInterval(12 * 3600), countsDown: false).monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1)
    }
}

struct CardButton: ButtonStyle {
    var main = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .lineLimit(1)
            .frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(main ? Look.onTint : .white)
            .background(main ? Look.tint : Color(white: 0.23), in: Capsule())
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

#if DEBUG
struct CardPreview: View {
    static let demo = WalkAttributes.ContentState(start: Date(timeIntervalSinceNow: -1086), pee: Date(timeIntervalSinceNow: -720))
    static let both = WalkAttributes.ContentState(start: Date(timeIntervalSinceNow: -1086), pee: Date(timeIntervalSinceNow: -720), poop: Date(timeIntervalSinceNow: -300))
    static let napping: Pup = { var p = PupEntry.sample; p.sleep = Date(timeIntervalSinceNow: -2500); p.crate = Date(timeIntervalSinceNow: -3000); return p }()
    var body: some View {
        VStack(spacing: 24) {
            WalkCard(name: "Remi", state: Self.demo).padding(16).background(Look.background, in: RoundedRectangle(cornerRadius: 26))
            WalkCard(name: "Remi", state: Self.both).padding(16).background(.black, in: RoundedRectangle(cornerRadius: 40))
            LogGrid(entry: PupEntry(date: .now, pup: PupEntry.sample), wide: true).frame(width: 364, height: 170).background(Look.background, in: RoundedRectangle(cornerRadius: 26))
            HStack(spacing: 24) {
                LogGrid(entry: PupEntry(date: .now, pup: Self.napping), wide: false).frame(width: 170, height: 170).background(Look.background, in: RoundedRectangle(cornerRadius: 26))
                LogGrid(entry: PupEntry(date: .now, pup: Self.napping), wide: false, flat: true).frame(width: 170, height: 170).background(Look.background, in: RoundedRectangle(cornerRadius: 26))
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(white: 0.35))
        .environment(\.colorScheme, .dark)
    }
}
#endif
