import ActivityKit
import SwiftUI
import WidgetKit

@main
struct Widgets: WidgetBundle {
    var body: some Widget {
        LogWidget()
        Faces().body
        WalkWidget()
        Controls().body
    }
}
/// The Lock Screen ones.
struct Faces: WidgetBundle {
    var body: some Widget {
        NextPotty()
        Overview()
        LastPee()
        LastPoop()
        LastMeal()
        SleepFace()
        CrateFace()
    }
}
struct Controls: WidgetBundle {
    var body: some Widget {
        PeeControl()
        PoopControl()
        MealControl()
        WalkControl()
    }
}

struct WalkWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WalkAttributes.self) { context in
            let theme = context.state.theme ?? Theme.saved
            WalkCard(name: context.attributes.name, state: context.state)
                .padding(16)
                .themed(theme)
                .liveBackground(theme)
        } dynamicIsland: { context in
            let theme = context.state.theme ?? Theme.saved
            let paint = Paint(theme, dark: true)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) { WalkCard(name: context.attributes.name, state: context.state).padding(.horizontal, 6).themed(theme, .dark) }
            } compactLeading: {
                Image(systemName: "pawprint.fill").foregroundStyle(paint.tint)
            } compactTrailing: {
                WalkClock(start: context.state.start).font(paint.clock(15)).minimumScaleFactor(0.7).frame(maxWidth: 58)
            } minimal: {
                Image(systemName: "pawprint.fill").foregroundStyle(paint.tint)
            }
            .keylineTint(paint.tint)
        }
    }
}
