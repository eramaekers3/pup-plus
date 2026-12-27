import AppIntents
import SwiftUI

/// The walk you're on, with one-tap logging. On the Lock Screen and with the Dynamic Island held open.
struct WalkCard: View {
    @Environment(\.paint) private var paint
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
            HStack(spacing: 12) {
                Image(systemName: "pawprint.fill").font(.system(size: 18, weight: .semibold)).foregroundStyle(paint.onTint).frame(width: 40, height: 40).background(paint.tint, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text("Walking \(name)").font(paint.title(18)).lineLimit(1).minimumScaleFactor(0.8)
                    Group {
                        if let note = state.note { Text(note) }
                        else if let pee = state.pee, let poop = state.poop { Text("Pee \(clock(pee)) · Poop \(clock(poop))") }
                        else if let pee = state.pee { Text("Pee at \(clock(pee))") }
                        else if let poop = state.poop { Text("Poop at \(clock(poop))") }
                        else { Text("Started \(clock(state.start))") }
                    }
                    .font(paint.body(14)).foregroundStyle(paint.muted.color).lineLimit(1).minimumScaleFactor(0.65)
                }
                Spacer(minLength: 6)
                WalkClock(start: state.start).font(paint.clock(32)).minimumScaleFactor(0.55).frame(maxWidth: 108, alignment: .trailing)
            }
            HStack(spacing: 8) {
                log("pee", "Pee", .pee)
                log("poop", "Poop", .poop)
                Button(intent: WalkTap("walk-end")) { Text("End walk") }.buttonStyle(PillButton(main: true))
            }
        }
    }

    private func log(_ what: String, _ title: String, _ act: Act) -> some View {
        Button(intent: WalkTap(what)) {
            HStack(spacing: 5) {
                Image(act.icon(Pup())).resizable().scaledToFit().frame(width: 19, height: 19).foregroundStyle(act.icon(paint))
                Text(title)
            }
        }
        .buttonStyle(PillButton())
    }
}

struct WalkClock: View {
    let start: Date
    var body: some View {
        Text(timerInterval: start...start.addingTimeInterval(12 * 3600), countsDown: false).monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1)
    }
}

#if DEBUG
struct CardPreview: View {
    static let demo = WalkAttributes.ContentState(start: Date(timeIntervalSinceNow: -1086), pee: Date(timeIntervalSinceNow: -720))
    static let both = WalkAttributes.ContentState(start: Date(timeIntervalSinceNow: -1086), pee: Date(timeIntervalSinceNow: -720), poop: Date(timeIntervalSinceNow: -300))
    static let napping: Pup = { var p = PupEntry.sample; p.sleep = Date(timeIntervalSinceNow: -2500); p.crate = Date(timeIntervalSinceNow: -3000); return p }()
    static let mine: Theme = { var t = Theme(); t.mode = "dark"; t.font = "bricolage"; return t }()
    static let light: Theme = { var t = mine; t.mode = "light"; return t }()
    private func card(_ t: Theme) -> some View {
        WalkCard(name: "Remi", state: Self.demo).padding(16).themed(t).background { Backdrop(theme: t) }.clipShape(RoundedRectangle(cornerRadius: 26))
    }
    private func grid(_ t: Theme, _ pup: Pup, wide: Bool) -> some View {
        LogGrid(entry: PupEntry(date: .now, pup: pup), wide: wide).frame(width: wide ? 338 : 158, height: 158).themed(t).background { Backdrop(theme: t) }.clipShape(RoundedRectangle(cornerRadius: 24))
    }
    var body: some View {
        VStack(spacing: 10) {
            card(Self.mine)
            card(Self.light)
            WalkCard(name: "Remi", state: Self.both).padding(16).themed(Self.mine, .dark).background(.black, in: RoundedRectangle(cornerRadius: 40))
            grid(Self.mine, PupEntry.sample, wide: true)
            HStack(spacing: 22) { grid(Self.mine, Self.napping, wide: false); grid(Self.light, Self.napping, wide: false) }
        }
        .frame(width: 362)
        .fixedSize()
        .scaleEffect(0.7) // so it all fits on a small phone
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(white: 0.35))
    }
}
#endif
