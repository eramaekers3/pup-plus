import AppIntents
import SwiftUI
import WidgetKit

struct PeeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "pup.pee") {
            ControlWidgetButton(action: LogPee()) { Label("Pee", systemImage: "drop.fill") }
        }
        .displayName("Pee")
    }
}
struct PoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "pup.poop") {
            ControlWidgetButton(action: LogPoop()) { Label("Poop", systemImage: "leaf.fill") }
        }
        .displayName("Poop")
    }
}
struct MealControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "pup.meal") {
            ControlWidgetButton(action: LogMeal()) { Label("Meal", systemImage: "fork.knife") }
        }
        .displayName("Meal")
    }
}
struct WalkControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "pup.walk") {
            ControlWidgetButton(action: ToggleWalk()) { Label("Walk", systemImage: "figure.walk") }
        }
        .displayName("Walk")
    }
}
