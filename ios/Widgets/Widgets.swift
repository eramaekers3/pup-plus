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
            WalkCard(name: context.attributes.name, state: context.state)
                .padding(16)
                .foregroundStyle(.white)
                .activityBackgroundTint(Look.background)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) { WalkCard(name: context.attributes.name, state: context.state).padding(.horizontal, 6) }
            } compactLeading: {
                Image(systemName: "pawprint.fill").foregroundStyle(Look.tint)
            } compactTrailing: {
                WalkClock(start: context.state.start).frame(maxWidth: 56)
            } minimal: {
                Image(systemName: "pawprint.fill").foregroundStyle(Look.tint)
            }
        }
    }
}
