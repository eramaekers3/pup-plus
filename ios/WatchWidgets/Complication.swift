import SwiftUI
import WidgetKit

/// Watch face complications, also in the Smart Stack. Drawn in WatchShared/Faces.swift, with the phone's Lock Screen ones.
@main
struct WatchWidgets: WidgetBundle {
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
